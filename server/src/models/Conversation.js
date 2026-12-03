
import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        title: {
            type: String,
            trim: true,
            default: "New chat",
            maxlength: 150,
        },

        documentIds: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Document",
            },
        ],

        lastMessageAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

conversationSchema.index({
    userId: 1,
    updatedAt: -1,
});

const Conversation = mongoose.model(
    "Conversation",
    conversationSchema,
    "conversations"
);

export default Conversation;
