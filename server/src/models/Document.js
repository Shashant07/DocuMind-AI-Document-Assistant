
import mongoose from "mongoose";

const documentSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        originalName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 255,
        },

        storageKey: {
            type: String,
            default: null,
            select: false,
        },

        storageProvider: {
            type: String,
            enum: ["local", "remote"],
            default: "local",
        },

        mimeType: {
            type: String,
            required: true,
            enum: [
                "application/pdf",
                "text/plain",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ],
        },

        fileSizeBytes: {
            type: Number,
            required: true,
            min: 1,
        },

        status: {
            type: String,
            enum: [
                "uploaded",
                "processing",
                "ready",
                "failed",
            ],
            default: "uploaded",
        },

        pageCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        chunkCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        processingError: {
            type: String,
            default: null,
        },


        // Private extracted-text sidecar filename.
        extractedStorageKey: {
            type: String,
            default: null,
            select: false,
        },

        // Total extracted text characters.
        extractedCharCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        // Number of extracted content sections.
        sectionCount: {
            type: Number,
            default: 0,
            min: 0,
        },

        // Actual processing completion date.
        processedAt: {
            type: Date,
            default: null,
        },

        // Extraction pipeline version.
        processingVersion: {
            type: Number,
            default: null,
        },


        checksum: {
            type: String,
            default: null,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Retrieve a user's documents in latest-first order.
documentSchema.index({
    userId: 1,
    createdAt: -1,
});

// Filter documents by processing status.
documentSchema.index({
    userId: 1,
    status: 1,
});

const Document = mongoose.model(
    "Document",
    documentSchema,
    "documents"
);

export default Document;
