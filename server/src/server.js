
import "dotenv/config";

import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";

import connectDB from "./config/db.js";
import authRoutes from "./routes/auth.routes.js";

import documentRoutes from "./routes/document.routes.js";

import {
    User,
    Document,
    Chunk,
    Conversation,
    Message,
} from "./models/index.js";

const app = express();

const PORT = process.env.PORT || 5000;

// Allowed frontend origins.
// Add multiple comma-separated URLs in production.
const allowedOrigins = (
    process.env.CLIENT_URLS ||
    process.env.CLIENT_URL ||
    "http://localhost:5173"
)
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

// Validate browser origins before processing requests.
app.use((req, res, next) => {
    const origin = req.get("origin");

    // Requests without Origin (e.g. Postman) are allowed.
    if (origin && !allowedOrigins.includes(origin)) {
        return res.status(403).json({
            success: false,
            message: "Origin not allowed",
        });
    }

    next();
});

// Security headers
app.use(helmet());

// CORS with credentials for authentication cookies.
app.use(
    cors({
        origin: allowedOrigins,
        credentials: true,
        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS",
        ],
        allowedHeaders: [
            "Content-Type",
            "Authorization",
        ],
    })
);

// Request logging
app.use(morgan("dev"));

// Parse JSON requests
app.use(express.json({ limit: "1mb" }));

// Parse browser cookies
app.use(cookieParser());

// Health check
app.get("/api/health", (req, res) => {
    const databaseConnected =
        mongoose.connection.readyState === 1;

    return res.status(databaseConnected ? 200 : 503).json({
        success: databaseConnected,
        message: "DocuMind API status",
        server: "running",
        database: databaseConnected ? "connected" : "disconnected",
        databaseName: mongoose.connection.name || null,
    });
});

// Authentication routes
app.use("/api/auth", authRoutes);

app.use("/api/documents", documentRoutes);

// Invalid routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
});

// Global error handler
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || err.status || 500;

    if (statusCode >= 500) {
        console.error("Server Error:", err);
    }

    return res.status(statusCode).json({
        success: false,
        message:
            statusCode < 500
                ? err.message
                : "Internal server error",
    });
});

// Start application
const startServer = async () => {
    try {
        if (
            !process.env.JWT_SECRET ||
            process.env.JWT_SECRET.length < 32
        ) {
            throw new Error(
                "Configure JWT_SECRET with at least 32 random characters"
            );
        }

        await connectDB();

        // Initialize database collections and indexes.
        await Promise.all([
            User.init(),
            Document.init(),
            Chunk.init(),
            Conversation.init(),
            Message.init(),
        ]);

        app.listen(PORT, () => {
            console.log(`DocuMind API running on port ${PORT}`);
            console.log(`Allowed frontend origins: ${allowedOrigins.join(", ")}`);
        });
    } catch (error) {
        console.error("Application startup failed:", error.message);
        process.exit(1);
    }
};

startServer();
