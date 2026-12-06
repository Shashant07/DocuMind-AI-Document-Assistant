
import mongoose from "mongoose";

const sourceSchema = new mongoose.Schema(
    {
        documentId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Document",
            required: true,
        },

        chunkId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Chunk",
            required: true,
        },

        documentName: {
            type: String,
            required: true,
        },

        pageNumber: {
            type: Number,
            default: null,
        },

        chunkIndex: {
            type: Number,
            required: true,
        },

        snippet: {
            type: String,
            maxlength: 1000,
        },

        score: {
            type: Number,
            default: null,
        },

        sectionIndex: {
            type: Number,
            default: null,
        },
    },
    {
        _id: false,
    }
);

const messageSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        conversationId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Conversation",
            required: true,
        },

        role: {
            type: String,
            enum: ["user", "assistant"],
            required: true,
        },

        content: {
            type: String,
            required: true,
            trim: true,
        },

        // Used for assistant answers.
        sources: {
            type: [sourceSchema],
            default: [],
        },

        model: {
            type: String,
            default: null,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

messageSchema.index({
    conversationId: 1,
    createdAt: 1,
});

messageSchema.index({
    userId: 1,
    createdAt: -1,
});

const Message = mongoose.model(
    "Message",
    messageSchema,
    "messages"
);

export default Message;
