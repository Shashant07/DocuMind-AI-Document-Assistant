
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import mongoose from "mongoose";

import connectDB from "./config/db.js";

import {
    User,
    Document,
    Chunk,
    Conversation,
    Message,
} from "./models/index.js";

const app = express();

const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet());

// CORS configuration
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173",
    })
);

// Logging
app.use(morgan("dev"));

// Parse JSON requests
app.use(express.json({ limit: "1mb" }));

// Health check
app.get("/api/health", (req, res) => {
    const databaseConnected = mongoose.connection.readyState === 1;

    res.status(databaseConnected ? 200 : 503).json({
        success: databaseConnected,
        message: "DocuMind API status",
        server: "running",
        database: databaseConnected ? "connected" : "disconnected",
        databaseName: mongoose.connection.name || null,
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.originalUrl}`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
    console.error("Server Error:", err);

    res.status(err.statusCode || 500).json({
        success: false,
        message:
            err.statusCode && err.statusCode < 500
                ? err.message
                : "Internal server error",
    });
});

// Start the application
const startServer = async () => {
    try {
        // Connect to MongoDB
        await connectDB();

        // Initialize model collections and regular indexes
        await Promise.all([
            User.init(),
            Document.init(),
            Chunk.init(),
            Conversation.init(),
            Message.init(),
        ]);

        // Start Express
        app.listen(PORT, () => {
            console.log(`DocuMind API running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Application startup failed:", error.message);
        process.exit(1);
    }
};

startServer();
