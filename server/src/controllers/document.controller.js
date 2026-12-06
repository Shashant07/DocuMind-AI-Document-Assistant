
import mongoose from "mongoose";
import JSZip from "jszip";

import path from "node:path";

import {
    mkdir,
    writeFile,
    rm,
} from "node:fs/promises";

import {
    randomUUID,
    createHash,
} from "node:crypto";

import {
    fileURLToPath,
} from "node:url";

import Document from "../models/Document.js";
import Chunk from "../models/Chunk.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";

import asyncHandler from "../utils/asyncHandler.js";

import {
    processDocumentById,
} from "../services/documentProcessing.service.js";

// directory constant:
const EXTRACTED_DIRECTORY = fileURLToPath(
    new URL("../../storage/extracted/", import.meta.url)
);

// Private local document storage.
const STORAGE_DIRECTORY = fileURLToPath(
    new URL("../../storage/documents/", import.meta.url)
);

// Allowed file extensions and MIME types.
const MIME_TYPES = {
    ".pdf": "application/pdf",

    ".docx":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

    ".txt": "text/plain",
};

// path helper
const getSafeExtractedPath = (storageKey) => {
    if (
        !/^[0-9a-f-]{36}\.json$/i.test(storageKey || "")
    ) {
        throw new Error("Invalid extracted storage key.");
    }

    return path.join(EXTRACTED_DIRECTORY, storageKey);
};


// Build a consistent API response object.
const formatDocument = (document) => ({
    id: document._id.toString(),

    originalName: document.originalName,

    mimeType: document.mimeType,

    fileSizeBytes: document.fileSizeBytes,

    status: document.status,

    pageCount: document.pageCount || 0,

    chunkCount: document.chunkCount || 0,

    sectionCount: document.sectionCount || 0,

    extractedCharCount: document.extractedCharCount || 0,

    processedAt: document.processedAt || null,

    processingError: document.processingError || null,

    createdAt: document.createdAt,

    updatedAt: document.updatedAt,
});

// Create HTTP-friendly validation errors.
const createValidationError = (message) => {
    const error = new Error(message);
    error.statusCode = 415;
    return error;
};

// Validate file contents, not just extension.
const validateFileContent = async (file, extension) => {
    const buffer = file.buffer;

    // PDF validation.
    if (extension === ".pdf") {
        const header = buffer
            .subarray(0, 5)
            .toString("ascii");

        if (header !== "%PDF-") {
            throw createValidationError(
                "The uploaded file is not a valid PDF."
            );
        }

        return MIME_TYPES[extension];
    }

    // TXT validation.
    if (extension === ".txt") {
        if (buffer.includes(0)) {
            throw createValidationError(
                "The text file contains invalid content."
            );
        }

        try {
            const decoder = new TextDecoder("utf-8", {
                fatal: true,
            });

            const text = decoder.decode(buffer);

            if (!text.trim()) {
                throw createValidationError(
                    "The text file is empty."
                );
            }
        } catch (error) {
            if (error.statusCode === 415) {
                throw error;
            }

            throw createValidationError(
                "The text file must contain valid UTF-8 content."
            );
        }

        return MIME_TYPES[extension];
    }

    // DOCX validation.
    if (extension === ".docx") {
        const zipHeader = buffer
            .subarray(0, 4)
            .toString("binary");

        if (zipHeader !== "PK\u0003\u0004") {
            throw createValidationError(
                "The uploaded DOCX file has an invalid ZIP header."
            );
        }

        let zip;

        try {
            zip = await JSZip.loadAsync(buffer, {
                checkCRC32: false,
                createFolders: false,
            });
        } catch {
            throw createValidationError(
                "The DOCX document is corrupted or invalid."
            );
        }

        const entries = Object.keys(zip.files);

        // Avoid unusually large package directory structures.
        if (entries.length > 5000) {
            throw createValidationError(
                "The DOCX document contains too many internal files."
            );
        }

        const hasContentTypes = Boolean(
            zip.file("[Content_Types].xml")
        );

        const hasDocumentXML = Boolean(
            zip.file("word/document.xml")
        );

        if (!hasContentTypes || !hasDocumentXML) {
            throw createValidationError(
                "The uploaded ZIP file is not a valid DOCX document."
            );
        }

        // Reject macro-enabled content in this DOCX-only workflow.
        if (zip.file("word/vbaProject.bin")) {
            throw createValidationError(
                "Macro-enabled documents are not supported."
            );
        }

        return MIME_TYPES[extension];
    }

    throw createValidationError(
        "Unsupported document format."
    );
};

// Sanitize the user-provided display name.
const getSafeOriginalName = (filename) => {
    const normalized = filename.replaceAll("\\", "/");

    return path
        .basename(normalized)
        .replace(/[\u0000-\u001F\u007F]/g, "")
        .trim()
        .slice(0, 255);
};

// Ensure that our stored filename cannot escape
// the private document storage directory.
const getSafeStoragePath = (storageKey) => {
    const validKey =
        /^[0-9a-f-]{36}\.(pdf|docx|txt)$/i.test(storageKey);

    if (!validKey) {
        throw new Error("Invalid internal storage key.");
    }

    return path.join(STORAGE_DIRECTORY, storageKey);
};

// Calculate a SHA-256 checksum.
const calculateChecksum = (buffer) => {
    return createHash("sha256")
        .update(buffer)
        .digest("hex");
};

// --------------------------------------------------
// 1. UPLOAD DOCUMENT
// --------------------------------------------------

export const uploadDocument = asyncHandler(
    async (req, res) => {
        const file = req.file;

        if (!file) {
            return res.status(400).json({
                success: false,
                message: "Please select a document to upload.",
            });
        }

        const originalName = getSafeOriginalName(
            file.originalname
        );

        if (!originalName) {
            return res.status(400).json({
                success: false,
                message: "Invalid document filename.",
            });
        }

        const extension = path
            .extname(originalName)
            .toLowerCase();

        // Verify actual file content.
        const mimeType = await validateFileContent(
            file,
            extension
        );

        // Never use the original filename as a disk path.
        const storageKey = `${randomUUID()}${extension}`;

        const storagePath = getSafeStoragePath(storageKey);

        const checksum = calculateChecksum(file.buffer);

        await mkdir(STORAGE_DIRECTORY, {
            recursive: true,
        });

        // Save verified file contents.
        await writeFile(storagePath, file.buffer, {
            flag: "wx",
            mode: 0o600,
        });


        let document;

        try {
            document = await Document.create({
                userId: req.user.id,

                originalName,

                storageKey,

                storageProvider: "local",

                mimeType,

                fileSizeBytes: file.size,

                checksum,

                status: "uploaded",

                pageCount: 0,

                chunkCount: 0,

                sectionCount: 0,

                extractedCharCount: 0,
            });
        } catch (error) {
            // Remove original file if metadata creation fails.
            await rm(storagePath, {
                force: true,
            }).catch(() => { });

            throw error;
        }

        // Automatically process the uploaded file.
        const processing = await processDocumentById(
            document._id,
            req.user.id
        );

        // Fetch the updated document metadata.
        const updatedDocument = await Document.findOne({
            _id: document._id,
            userId: req.user.id,
        }).lean();

        return res.status(201).json({
            success: true,

            message: processing.success
                ? "Document uploaded and processed successfully."
                : "Document uploaded, but text extraction failed.",

            document: formatDocument(updatedDocument),

            processing: {
                success: processing.success,
                message: processing.message,
            },
        });

    }
);

// --------------------------------------------------
// 2. GET USER DOCUMENTS
// --------------------------------------------------

export const getDocuments = asyncHandler(
    async (req, res) => {
        const parsedPage = Number.parseInt(
            req.query.page,
            10
        );

        const parsedLimit = Number.parseInt(
            req.query.limit,
            10
        );

        const page =
            Number.isSafeInteger(parsedPage) && parsedPage > 0
                ? parsedPage
                : 1;

        const limit =
            Number.isSafeInteger(parsedLimit) &&
                parsedLimit > 0
                ? Math.min(parsedLimit, 50)
                : 20;

        const skip = (page - 1) * limit;

        const filter = {
            userId: req.user.id,
        };

        const [documents, total] = await Promise.all([
            Document.find(filter)
                .select(
                    "originalName mimeType fileSizeBytes status pageCount chunkCount sectionCount extractedCharCount processedAt processingError createdAt updatedAt"
                )
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),

            Document.countDocuments(filter),
        ]);

        return res.status(200).json({
            success: true,

            documents: documents.map(formatDocument),

            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
            },
        });
    }
);

// --------------------------------------------------
// 3. DELETE DOCUMENT
// --------------------------------------------------

export const deleteDocument = asyncHandler(
    async (req, res) => {
        const { id } = req.params;

        if (!mongoose.isObjectIdOrHexString(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid document ID.",
            });
        }

        // Find only a document belonging to this user.
        // storageKey is normally hidden by the model.
        const document = await Document.findOne({
            _id: id,
            userId: req.user.id,
        }).select("+storageKey +extractedStorageKey");

        // Remove extracted text sidecar.
        if (document.extractedStorageKey) {
            try {
                await rm(
                    getSafeExtractedPath(document.extractedStorageKey),
                    {
                        force: true,
                    }
                );
            } catch (error) {
                console.error(
                    "Extracted content cleanup failed:",
                    error.message
                );
            }
        }

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found.",
            });
        }

        // Remove all associated RAG chunks.
        await Chunk.deleteMany({
            documentId: document._id,
            userId: req.user.id,
        });

        // Remove references from chat history.
        await Message.updateMany(
            {
                userId: req.user.id,
                "sources.documentId": document._id,
            },
            {
                $pull: {
                    sources: {
                        documentId: document._id,
                    },
                },
            }
        );

        // Remove this document from linked conversations.
        await Conversation.updateMany(
            {
                userId: req.user.id,
                documentIds: document._id,
            },
            {
                $pull: {
                    documentIds: document._id,
                },
            }
        );

        // Remove document metadata.
        await Document.deleteOne({
            _id: document._id,
            userId: req.user.id,
        });

        // Remove the actual file.
        if (
            document.storageProvider === "local" &&
            document.storageKey
        ) {
            try {
                const storagePath = getSafeStoragePath(
                    document.storageKey
                );

                await rm(storagePath, {
                    force: true,
                });
            } catch (error) {
                // The database record is already removed.
                // Log a storage cleanup issue for later recovery.
                console.error(
                    "Document storage cleanup failed:",
                    error.message
                );
            }
        }

        return res.status(200).json({
            success: true,
            message: "Document deleted successfully.",
        });
    }
);



const getValidDocumentId = (id) => {
    if (!mongoose.isObjectIdOrHexString(id)) {
        return false;
    }

    return true;
};

// ------------------------------------
// GET SINGLE DOCUMENT INFORMATION
// ------------------------------------

export const getDocumentById = asyncHandler(
    async (req, res) => {
        const { id } = req.params;

        if (!getValidDocumentId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid document ID.",
            });
        }

        const document = await Document.findOne({
            _id: id,
            userId: req.user.id,
        })
            .select(
                "originalName mimeType fileSizeBytes status pageCount chunkCount sectionCount extractedCharCount processedAt processingError createdAt updatedAt"
            )
            .lean();

        if (!document) {
            return res.status(404).json({
                success: false,
                message: "Document not found.",
            });
        }

        return res.status(200).json({
            success: true,
            document: formatDocument(document),
        });
    }
);

// ------------------------------------
// RETRY DOCUMENT PROCESSING
// ------------------------------------

export const retryDocumentProcessing = asyncHandler(
    async (req, res) => {
        const { id } = req.params;

        if (!getValidDocumentId(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid document ID.",
            });
        }

        const exists = await Document.exists({
            _id: id,
            userId: req.user.id,
        });

        if (!exists) {
            return res.status(404).json({
                success: false,
                message: "Document not found.",
            });
        }

        const result = await processDocumentById(
            id,
            req.user.id
        );

        const document = await Document.findOne({
            _id: id,
            userId: req.user.id,
        }).lean();

        return res.status(result.success ? 200 : 422).json({
            success: result.success,

            message: result.message,

            document: formatDocument(document),
        });
    }
);

