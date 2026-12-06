
import { useEffect, useRef, useState } from "react";

import {
    UploadCloud,
    FileText,
    File,
    Trash2,
    RefreshCw,
    CheckCircle2,
    AlertCircle,
    FilePlus2,
    LogOut,
} from "lucide-react";

import api from "../services/api";

import "./DocumentsPage.css";

const MAX_FILE_SIZE =
    (Number(import.meta.env.VITE_MAX_FILE_SIZE_MB) || 10) *
    1024 *
    1024;

const ALLOWED_EXTENSIONS = [
    ".pdf",
    ".docx",
    ".txt",
];

const formatBytes = (bytes) => {
    if (!bytes) return "0 Bytes";

    const units = ["Bytes", "KB", "MB", "GB"];

    const index = Math.floor(
        Math.log(bytes) / Math.log(1024)
    );

    const value = bytes / Math.pow(1024, index);

    return `${value.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
};

const formatDate = (date) => {
    return new Date(date).toLocaleDateString(undefined, {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

const getErrorMessage = (error) => {
    return (
        error.response?.data?.message ||
        "Something went wrong. Please try again."
    );
};

const DocumentIcon = ({ mimeType }) => {
    if (mimeType === "application/pdf") {
        return <FileText size={22} />;
    }

    return <File size={22} />;
};

function DocumentsPage({ user, onLogout }) {
    const inputRef = useRef(null);

    const [documents, setDocuments] = useState([]);

    const [selectedFile, setSelectedFile] = useState(null);

    const [loading, setLoading] = useState(true);

    const [uploading, setUploading] = useState(false);

    const [dragging, setDragging] = useState(false);

    const [deletingId, setDeletingId] = useState(null);

    const [error, setError] = useState("");

    const [success, setSuccess] = useState("");

    const [processingId, setProcessingId] = useState(null);

    const loadDocuments = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await api.get("/documents", {
                params: {
                    page: 1,
                    limit: 50,
                },
            });

            setDocuments(response.data.documents || []);
        } catch (error) {
            setError(getErrorMessage(error));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadDocuments();
    }, []);

    const validateFile = (file) => {
        if (!file) return false;

        const extension = `.${file.name
            .split(".")
            .pop()
            .toLowerCase()}`;

        if (!ALLOWED_EXTENSIONS.includes(extension)) {
            setError("Only PDF, DOCX and TXT files are supported.");
            return false;
        }

        if (file.size === 0) {
            setError("The selected file is empty.");
            return false;
        }

        if (file.size > MAX_FILE_SIZE) {
            setError(
                `Please select a file smaller than ${formatBytes(MAX_FILE_SIZE)}.`
            );
            return false;
        }

        setError("");
        setSuccess("");
        setSelectedFile(file);

        return true;
    };

    const handleFileChange = (event) => {
        const file = event.target.files?.[0];

        validateFile(file);
    };

    const handleDrop = (event) => {
        event.preventDefault();

        setDragging(false);

        const file = event.dataTransfer.files?.[0];

        validateFile(file);
    };

    const handleUpload = async (event) => {
        event.preventDefault();

        if (!selectedFile || uploading) return;

        try {
            setUploading(true);
            setError("");
            setSuccess("");

            const formData = new FormData();

            formData.append("file", selectedFile);


            const response = await api.post(
                "/documents",
                formData
            );

            setSelectedFile(null);

            if (inputRef.current) {
                inputRef.current.value = "";
            }

            await loadDocuments();

            if (response.data.document.status === "ready") {
                setSuccess(response.data.message);
            } else {
                setError(
                    response.data.processing?.message ||
                    response.data.document.processingError ||
                    "Document uploaded, but text extraction failed."
                );
            }
        } catch (error) {
            setError(getErrorMessage(error));
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (document) => {
        const confirmed = window.confirm(
            `Delete "${document.originalName}"? This action cannot be undone.`
        );

        if (!confirmed) return;

        try {
            setDeletingId(document.id);
            setError("");
            setSuccess("");

            const response = await api.delete(
                `/documents/${document.id}`
            );

            setDocuments((previous) =>
                previous.filter((item) => item.id !== document.id)
            );

            setSuccess(response.data.message);
        } catch (error) {
            setError(getErrorMessage(error));
        } finally {
            setDeletingId(null);
        }
    };

    const clearSelectedFile = () => {
        setSelectedFile(null);

        if (inputRef.current) {
            inputRef.current.value = "";
        }
    };

    const handleLogout = async () => {
        try {
            await api.post("/auth/logout");
        } finally {
            onLogout();
        }
    };

    const handleRetryProcessing = async (document) => {
        if (processingId) return;

        try {
            setProcessingId(document.id);

            setError("");
            setSuccess("");

            const response = await api.post(
                `/documents/${document.id}/process`
            );

            setSuccess(response.data.message);
        } catch (error) {
            setError(getErrorMessage(error));
        } finally {
            // Refresh without clearing the error message.
            try {
                const response = await api.get("/documents");

                setDocuments(response.data.documents || []);
            } catch (refreshError) {
                console.error(
                    "Document refresh failed:",
                    refreshError
                );
            }

            setProcessingId(null);
        }
    };

    return (
        <div className="document-app">

            {/* TOP NAVIGATION */}
            <header className="doc-header">

                <div className="doc-brand">
                    <div className="doc-brand-icon">D</div>

                    <span>DocuMind</span>
                </div>

                <div className="doc-user-section">
                    <div className="doc-user-info">
                        <strong>{user.name}</strong>
                        <small>{user.email}</small>
                    </div>

                    <button
                        className="doc-logout-btn"
                        onClick={handleLogout}
                        type="button"
                        title="Logout"
                    >
                        <LogOut size={17} />
                    </button>
                </div>

            </header>

            {/* MAIN CONTENT */}
            <main className="doc-main">

                <div className="doc-page-heading">

                    <div>
                        <h1>My Documents</h1>

                        <p>
                            Upload and manage your documents in one place.
                        </p>
                    </div>

                    <div className="doc-count">
                        {documents.length} Documents
                    </div>

                </div>

                {/* ALERT MESSAGES */}
                {error && (
                    <div className="doc-alert doc-error">
                        <AlertCircle size={18} />
                        {error}
                    </div>
                )}

                {success && (
                    <div className="doc-alert doc-success">
                        <CheckCircle2 size={18} />
                        {success}
                    </div>
                )}

                {/* UPLOAD SECTION */}
                <section className="doc-upload-section">

                    <div className="doc-section-heading">
                        <div>
                            <h2>Upload Documents</h2>

                            <p>
                                Add your files to start building your
                                personal document library.
                            </p>
                        </div>
                    </div>

                    <form onSubmit={handleUpload}>

                        <div
                            className={`doc-dropzone ${dragging ? "dragging" : ""
                                }`}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setDragging(true);
                            }}
                            onDragLeave={() => setDragging(false)}
                            onDrop={handleDrop}
                        >

                            <input
                                ref={inputRef}
                                type="file"
                                accept=".pdf,.docx,.txt"
                                hidden
                                onChange={handleFileChange}
                            />

                            <div className="doc-upload-icon">
                                <UploadCloud size={34} />
                            </div>

                            <h3>Drag and drop your documents here</h3>

                            <p>or select a file from your computer</p>

                            <button
                                type="button"
                                className="doc-browse-btn"
                                onClick={() => inputRef.current?.click()}
                            >
                                Browse Files
                            </button>

                            <small>
                                Supported formats: PDF, DOCX, TXT
                                <br />
                                Maximum file size: {formatBytes(MAX_FILE_SIZE)}
                            </small>

                        </div>

                        {/* SELECTED FILE */}
                        {selectedFile && (
                            <div className="doc-selected-file">

                                <div className="doc-file-details">
                                    <FileText size={22} />

                                    <div>
                                        <strong>{selectedFile.name}</strong>
                                        <small>
                                            {formatBytes(selectedFile.size)}
                                        </small>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={clearSelectedFile}
                                    className="doc-remove-selected"
                                >
                                    Remove
                                </button>

                            </div>
                        )}

                        <div className="doc-upload-actions">

                            <button
                                type="submit"
                                className="doc-upload-btn"
                                disabled={!selectedFile || uploading}
                            >
                                {uploading ? (
                                    <>
                                        <RefreshCw
                                            size={17}
                                            className="doc-spinner"
                                        />
                                        Uploading...
                                    </>
                                ) : (
                                    <>
                                        <FilePlus2 size={17} />
                                        Upload Document
                                    </>
                                )}
                            </button>

                        </div>

                    </form>

                </section>

                {/* DOCUMENT LIST */}
                <section className="doc-list-section">

                    <div className="doc-list-heading">

                        <div>
                            <h2>Your Library</h2>

                            <p>
                                Manage your uploaded documents.
                            </p>
                        </div>

                        <button
                            className="doc-refresh-btn"
                            type="button"
                            onClick={loadDocuments}
                            disabled={loading}
                        >
                            <RefreshCw
                                size={16}
                                className={loading ? "doc-spinner" : ""}
                            />
                            Refresh
                        </button>

                    </div>

                    {loading ? (
                        <div className="doc-loading">
                            <RefreshCw className="doc-spinner" />
                            Loading documents...
                        </div>
                    ) : documents.length === 0 ? (
                        <div className="doc-empty">

                            <FileText size={38} />

                            <h3>No documents uploaded yet</h3>

                            <p>
                                Upload your first document to get started.
                            </p>

                        </div>
                    ) : (

                        <div className="doc-table-wrapper">

                            <table className="doc-table">

                                <thead>
                                    <tr>
                                        <th>Document</th>
                                        <th>Type</th>
                                        <th>Size</th>
                                        <th>Status</th>
                                        <th>Extracted Text</th>
                                        <th>Uploaded</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>

                                <tbody>

                                    {documents.map((document) => (

                                        <tr key={document.id}>

                                            <td>
                                                <div className="doc-table-file">
                                                    <DocumentIcon mimeType={document.mimeType} />

                                                    <div className="doc-file-name">
                                                        <span>{document.originalName}</span>

                                                        {document.processingError && (
                                                            <small className="doc-processing-error">
                                                                {document.processingError}
                                                            </small>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            <td>
                                                {document.mimeType === "application/pdf"
                                                    ? "PDF"
                                                    : document.mimeType === "text/plain"
                                                        ? "TXT"
                                                        : "DOCX"}
                                            </td>

                                            <td>
                                                {formatBytes(document.fileSizeBytes)}
                                            </td>

                                            <td>
                                                <span
                                                    className={`doc-status status-${document.status}`}
                                                >
                                                    {document.status}
                                                </span>
                                            </td>

                                            <td>
                                                {document.extractedCharCount
                                                    ? `${document.extractedCharCount.toLocaleString()} chars`
                                                    : "—"}
                                            </td>

                                            <td>
                                                {formatDate(document.createdAt)}
                                            </td>

                                            <td>
                                                <td>
                                                    <div className="doc-action-buttons">

                                                        {document.status === "failed" && (
                                                            <button
                                                                type="button"
                                                                className="doc-retry-btn"
                                                                title="Retry document processing"
                                                                disabled={processingId === document.id}
                                                                onClick={() => handleRetryProcessing(document)}
                                                            >
                                                                <RefreshCw
                                                                    size={17}
                                                                    className={
                                                                        processingId === document.id
                                                                            ? "doc-spinner"
                                                                            : ""
                                                                    }
                                                                />
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            className="doc-delete-btn"
                                                            title="Delete document"
                                                            disabled={deletingId === document.id}
                                                            onClick={() => handleDelete(document)}
                                                        >
                                                            {deletingId === document.id ? (
                                                                <RefreshCw size={17} />
                                                            ) : (
                                                                <Trash2 size={17} />
                                                            )}
                                                        </button>

                                                    </div>
                                                </td>
                                            </td>

                                        </tr>

                                    ))}

                                </tbody>

                            </table>

                        </div>

                    )}

                </section>

            </main>

            <footer className="doc-footer">
                DocuMind · AI Document Assistant
            </footer>

        </div>
    );
}

export default DocumentsPage;
