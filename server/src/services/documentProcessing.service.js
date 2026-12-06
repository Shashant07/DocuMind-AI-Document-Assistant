
import path from "node:path";

import {
    mkdir,
    readFile,
    writeFile,
    rename,
    rm,
} from "node:fs/promises";

import {
    randomUUID,
} from "node:crypto";

import {
    fileURLToPath,
} from "node:url";

import JSZip from "jszip";
import mammoth from "mammoth";

import {
    getDocument,
} from "pdfjs-dist/legacy/build/pdf.mjs";

import Document from "../models/Document.js";

// --------------------------------------------------
// STORAGE CONFIGURATION
// --------------------------------------------------

const DOCUMENT_DIRECTORY = fileURLToPath(
    new URL("../../storage/documents/", import.meta.url)
);

const EXTRACTED_DIRECTORY = fileURLToPath(
    new URL("../../storage/extracted/", import.meta.url)
);

// --------------------------------------------------
// PROCESSING LIMITS
// --------------------------------------------------

const MAX_EXTRACTED_CHARS =
    Number(process.env.MAX_EXTRACTED_CHARS) || 2_000_000;

const MAX_PDF_PAGES =
    Number(process.env.MAX_PDF_PAGES) || 250;

const MAX_SECTIONS =
    Number(process.env.MAX_DOCUMENT_SECTIONS) || 10000;

const MAX_DOCX_ENTRIES = 5000;

const MAX_DOCX_UNCOMPRESSED_BYTES =
    50 * 1024 * 1024;

// --------------------------------------------------
// SAFE PATH HELPERS
// --------------------------------------------------

const getOriginalFilePath = (storageKey) => {
    if (
        !/^[0-9a-f-]{36}\.(pdf|docx|txt)$/i.test(
            storageKey || ""
        )
    ) {
        throw new Error("Invalid document storage key.");
    }

    return path.join(
        DOCUMENT_DIRECTORY,
        storageKey
    );
};

const getExtractedFilePath = (storageKey) => {
    if (
        !/^[0-9a-f-]{36}\.json$/i.test(
            storageKey || ""
        )
    ) {
        throw new Error("Invalid extracted storage key.");
    }

    return path.join(
        EXTRACTED_DIRECTORY,
        storageKey
    );
};

// --------------------------------------------------
// TEXT NORMALIZATION
// --------------------------------------------------

export const normalizeText = (value) => {
    return String(value || "")
        .replace(/\u0000/g, "")
        .replace(/\r\n?/g, "\n")
        .replace(/[ \t\f\v]+/g, " ")
        .replace(/ *\n */g, "\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
};

// --------------------------------------------------
// PROCESSING ERROR HELPER
// --------------------------------------------------

const processingError = (message) => {
    const error = new Error(message);

    error.isProcessingError = true;

    return error;
};

// --------------------------------------------------
// EXTRACT PDF TEXT
// --------------------------------------------------

const extractPDF = async (buffer) => {
    let loadingTask;

    try {
        loadingTask = getDocument({
            data: Uint8Array.from(buffer),

            // Disable PDF JavaScript evaluation.
            isEvalSupported: false,

            // Allow common system fonts where needed.
            useSystemFonts: true,
        });

        const pdf = await loadingTask.promise;

        if (pdf.numPages > MAX_PDF_PAGES) {
            throw processingError(
                `PDF exceeds the ${MAX_PDF_PAGES} page processing limit.`
            );
        }

        const sections = [];

        let extractedCharacters = 0;

        for (
            let pageNumber = 1;
            pageNumber <= pdf.numPages;
            pageNumber++
        ) {
            const page = await pdf.getPage(pageNumber);

            try {
                const content = await page.getTextContent();

                const rawText = content.items
                    .filter((item) => typeof item.str === "string")
                    .map((item) => {
                        return `${item.str}${item.hasEOL ? "\n" : " "}`;
                    })
                    .join("");

                const text = normalizeText(rawText);

                if (text) {
                    extractedCharacters += text.length;

                    if (
                        extractedCharacters > MAX_EXTRACTED_CHARS
                    ) {
                        throw processingError(
                            "Document contains more text than the configured processing limit."
                        );
                    }

                    sections.push({
                        pageNumber,
                        sectionIndex: null,
                        text,
                    });
                }
            } finally {
                page.cleanup();
            }
        }

        if (sections.length === 0) {
            throw processingError(
                "No selectable text was found. This PDF may be scanned or image-only. OCR is not supported yet."
            );
        }

        return {
            pageCount: pdf.numPages,
            sections,
        };
    } catch (error) {
        if (error.isProcessingError) {
            throw error;
        }

        console.error("PDF extraction failed:", error.message);

        throw processingError(
            "Unable to read this PDF. It may be corrupted, encrypted, or unsupported."
        );
    } finally {
        if (loadingTask) {
            await loadingTask.destroy().catch(() => { });
        }
    }
};

// --------------------------------------------------
// VALIDATE DOCX PACKAGE
// --------------------------------------------------

const validateDocxPackage = async (buffer) => {
    let zip;

    try {
        zip = await JSZip.loadAsync(buffer, {
            checkCRC32: false,
            createFolders: false,
        });
    } catch {
        throw processingError(
            "The DOCX file is corrupted or invalid."
        );
    }

    const entries = Object.values(zip.files).filter(
        (entry) => !entry.dir
    );

    if (entries.length > MAX_DOCX_ENTRIES) {
        throw processingError(
            "DOCX contains too many internal files."
        );
    }

    let totalUncompressedBytes = 0;

    for (const entry of entries) {
        // Inspect declared ZIP entry sizes before
        // passing the archive to the extraction library.
        const uncompressedSize =
            Number(entry._data?.uncompressedSize) || 0;

        totalUncompressedBytes += uncompressedSize;

        if (
            uncompressedSize > MAX_DOCX_UNCOMPRESSED_BYTES ||
            totalUncompressedBytes > MAX_DOCX_UNCOMPRESSED_BYTES
        ) {
            throw processingError(
                "DOCX exceeds the allowed extracted archive size."
            );
        }
    }

    if (
        !zip.file("[Content_Types].xml") ||
        !zip.file("word/document.xml")
    ) {
        throw processingError(
            "The uploaded file is not a valid DOCX document."
        );
    }
};

// --------------------------------------------------
// EXTRACT DOCX TEXT
// --------------------------------------------------

const extractDOCX = async (buffer) => {
    try {
        await validateDocxPackage(buffer);

        const result = await mammoth.extractRawText(
            {
                buffer,
            },
            {
                externalFileAccess: false,
            }
        );

        // Mammoth separates paragraphs with blank lines.
        const paragraphs = result.value
            .split(/\n\s*\n/)
            .map(normalizeText)
            .filter(Boolean);

        if (paragraphs.length === 0) {
            throw processingError(
                "No readable text was found in the DOCX document."
            );
        }

        if (paragraphs.length > MAX_SECTIONS) {
            throw processingError(
                "DOCX contains too many text sections."
            );
        }

        const extractedCharacters = paragraphs.reduce(
            (total, text) => total + text.length,
            0
        );

        if (
            extractedCharacters > MAX_EXTRACTED_CHARS
        ) {
            throw processingError(
                "Document contains more text than the configured processing limit."
            );
        }

        return {
            pageCount: 0,
            sections: paragraphs.map((text, index) => ({
                pageNumber: null,
                sectionIndex: index + 1,
                text,
            })),
        };
    } catch (error) {
        if (error.isProcessingError) {
            throw error;
        }

        console.error(
            "DOCX extraction failed:",
            error.message
        );

        throw processingError(
            "Unable to extract text from this DOCX document."
        );
    }
};

// --------------------------------------------------
// EXTRACT TXT TEXT
// --------------------------------------------------

const extractTXT = (buffer) => {
    let rawText;

    try {
        const decoder = new TextDecoder("utf-8", {
            fatal: true,
        });

        rawText = decoder.decode(buffer);
    } catch {
        throw processingError(
            "TXT file must contain valid UTF-8 text."
        );
    }

    const normalizedText = normalizeText(rawText);

    if (!normalizedText) {
        throw processingError(
            "The TXT document does not contain readable text."
        );
    }

    const paragraphs = normalizedText
        .split(/\n\s*\n/)
        .map(normalizeText)
        .filter(Boolean);

    if (paragraphs.length > MAX_SECTIONS) {
        throw processingError(
            "TXT contains too many text sections."
        );
    }

    const extractedCharacters = paragraphs.reduce(
        (total, text) => total + text.length,
        0
    );

    if (
        extractedCharacters > MAX_EXTRACTED_CHARS
    ) {
        throw processingError(
            "Document contains more text than the configured processing limit."
        );
    }

    return {
        pageCount: 0,
        sections: paragraphs.map((text, index) => ({
            pageNumber: null,
            sectionIndex: index + 1,
            text,
        })),
    };
};

// --------------------------------------------------
// MAIN EXTRACTION FUNCTION
// --------------------------------------------------

const extractDocument = async (buffer, mimeType) => {
    let extracted;

    switch (mimeType) {
        case "application/pdf":
            extracted = await extractPDF(buffer);
            break;

        case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
            extracted = await extractDOCX(buffer);
            break;

        case "text/plain":
            extracted = extractTXT(buffer);
            break;

        default:
            throw processingError(
                "Unsupported document type."
            );
    }

    if (extracted.sections.length > MAX_SECTIONS) {
        throw processingError(
            "Document contains too many sections."
        );
    }

    const characterCount = extracted.sections.reduce(
        (total, section) => total + section.text.length,
        0
    );

    if (characterCount === 0) {
        throw processingError(
            "No readable text was extracted."
        );
    }

    return {
        ...extracted,
        characterCount,
    };
};

// --------------------------------------------------
// PERSIST EXTRACTED CONTENT
// --------------------------------------------------

const saveExtractedContent = async (
    documentId,
    documentName,
    mimeType,
    extracted
) => {
    await mkdir(EXTRACTED_DIRECTORY, {
        recursive: true,
    });

    const storageKey = `${randomUUID()}.json`;

    const finalPath = getExtractedFilePath(storageKey);

    const tempPath = path.join(
        EXTRACTED_DIRECTORY,
        `${randomUUID()}.tmp`
    );

    const payload = {
        version: 1,

        documentId: documentId.toString(),

        documentName,

        mimeType,

        extractedAt: new Date().toISOString(),

        pageCount: extracted.pageCount,

        sectionCount: extracted.sections.length,

        characterCount: extracted.characterCount,

        sections: extracted.sections,
    };

    try {
        await writeFile(
            tempPath,
            JSON.stringify(payload),
            {
                flag: "wx",
                mode: 0o600,
            }
        );

        // Rename makes the completed JSON available
        // only after the entire write succeeds.
        await rename(tempPath, finalPath);

        return storageKey;
    } catch (error) {
        await rm(tempPath, {
            force: true,
        }).catch(() => { });

        throw error;
    }
};

// --------------------------------------------------
// PROCESS DOCUMENT BY ID
// --------------------------------------------------

export const processDocumentById = async (
    documentId,
    userId
) => {
    const document = await Document.findOne({
        _id: documentId,
        userId,
    }).select(
        "+storageKey +extractedStorageKey"
    );

    if (!document) {
        const error = new Error("Document not found.");

        error.statusCode = 404;

        throw error;
    }

    if (document.storageProvider !== "local") {
        throw new Error(
            "This storage provider is not supported by the local processor."
        );
    }

    document.status = "processing";
    document.processingError = null;

    await document.save();

    let newExtractedStorageKey = null;

    try {
        const originalPath = getOriginalFilePath(
            document.storageKey
        );

        const buffer = await readFile(originalPath);

        if (buffer.length !== document.fileSizeBytes) {
            throw processingError(
                "The stored file size does not match the uploaded document."
            );
        }

        const extracted = await extractDocument(
            buffer,
            document.mimeType
        );

        newExtractedStorageKey = await saveExtractedContent(
            document._id,
            document.originalName,
            document.mimeType,
            extracted
        );

        const oldExtractedStorageKey =
            document.extractedStorageKey;

        // Update MongoDB metadata.
        document.extractedStorageKey =
            newExtractedStorageKey;

        document.extractedCharCount =
            extracted.characterCount;

        document.sectionCount =
            extracted.sections.length;

        document.pageCount =
            extracted.pageCount;

        document.processingVersion = 1;

        document.processedAt = new Date();

        document.processingError = null;

        document.status = "ready";

        await document.save();

        // Remove the previous sidecar after successful
        // replacement.
        if (
            oldExtractedStorageKey &&
            oldExtractedStorageKey !== newExtractedStorageKey
        ) {
            await rm(
                getExtractedFilePath(oldExtractedStorageKey),
                {
                    force: true,
                }
            ).catch((error) => {
                console.error(
                    "Old extracted content cleanup failed:",
                    error.message
                );
            });
        }

        return {
            success: true,
            message: "Document processed successfully.",
            document,
        };
    } catch (error) {
        console.error(
            "Document processing error:",
            error.message
        );

        if (newExtractedStorageKey) {
            await rm(
                getExtractedFilePath(newExtractedStorageKey),
                {
                    force: true,
                }
            ).catch(() => { });
        }

        const errorMessage = error.isProcessingError
            ? error.message
            : "Document processing failed. Please verify the file and try again.";

        document.status = "failed";
        document.processingError = errorMessage;

        await document.save();

        return {
            success: false,
            message: errorMessage,
            document,
        };
    }
};

// --------------------------------------------------
// READ EXTRACTED CONTENT
// Used in Stage 6 for text chunking.
// --------------------------------------------------

export const readExtractedContent = async (
    document
) => {
    const fullDocument = document.extractedStorageKey
        ? document
        : await Document.findOne({
            _id: document._id,
            userId: document.userId,
        }).select("+extractedStorageKey");

    if (
        !fullDocument ||
        !fullDocument.extractedStorageKey
    ) {
        throw new Error(
            "Extracted content is not available."
        );
    }

    const extractedPath = getExtractedFilePath(
        fullDocument.extractedStorageKey
    );

    const content = await readFile(
        extractedPath,
        "utf8"
    );

    return JSON.parse(content);
};
