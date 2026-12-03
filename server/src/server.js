
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import dotenv from "dotenv";

dotenv.config();

const app = express();

const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet());

// Cross-origin requests
app.use(
    cors({
        origin: process.env.CLIENT_URL || "http://localhost:5173",
    })
);

// Request logging
app.use(morgan("dev"));

// JSON request handling
app.use(express.json({ limit: "1mb" }));

// Health check API
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "DocuMind API is running successfully!",
        timestamp: new Date().toISOString(),
    });
});

// Invalid routes
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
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

// Start server
app.listen(PORT, () => {
    console.log(`DocuMind server running on port ${PORT}`);
});
