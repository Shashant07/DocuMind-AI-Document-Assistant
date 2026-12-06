
import mongoose from "mongoose";

const chunkSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        documentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Document",
            required: true,
        },

        chunkIndex: {
            type: Number,
            required: true,
            min: 0,
        },

        content: {
            type: String,
            required: true,
            trim: true,
            minlength: 1,
        },

        // PDF page reference (when available).
        pageNumber: {
            type: Number,
            default: null,
            min: 1,
        },

        sectionIndex: {
            type: Number,
            default: null,
            min: 1,
        },

        // Original character positions.
        charStart: {
            type: Number,
            default: null,
            min: 0,
        },

        charEnd: {
            type: Number,
            default: null,
            min: 0,
        },

        // Gemini embedding vector.
        // It is added when embedding generation is completed.
        embedding: {
            type: [Number],
            default: undefined,
            validate: {
                validator: function (vector) {
                    if (vector == null) return true;

                    const expectedDimensions = Number(
                        process.env.EMBEDDING_DIMENSIONS || 768
                    );

                    return (
                        vector.length === expectedDimensions &&
                        vector.every((value) => Number.isFinite(value))
                    );
                },
                message: "Embedding has invalid dimensions or values",
            },
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Prevent duplicate chunks within the same document.
chunkSchema.index(
    {
        documentId: 1,
        chunkIndex: 1,
    },
    {
        unique: true,
    }
);

// Useful for retrieving a user's chunks by document.
chunkSchema.index({
    userId: 1,
    documentId: 1,
});

const Chunk = mongoose.model(
    "Chunk",
    chunkSchema,
    "chunks"
);

export default Chunk;
