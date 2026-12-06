
import express from "express";
import rateLimit from "express-rate-limit";

import {
    uploadDocument,
    getDocuments,
    getDocumentById,
    deleteDocument,
    retryDocumentProcessing,
} from "../controllers/document.controller.js";

import {
    requireAuth,
} from "../middleware/auth.middleware.js";

import {
    uploadSingleDocument,
} from "../middleware/upload.middleware.js";

const router = express.Router();

const uploadLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Upload limit reached. Please try again later.",
    },
});

const processingLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Processing retry limit reached.",
    },
});

// Get all user documents.
router.get(
    "/",
    requireAuth,
    getDocuments
);

// Upload and automatically process.
router.post(
    "/",
    requireAuth,
    uploadLimiter,
    uploadSingleDocument,
    uploadDocument
);

// Retry extraction.
router.post(
    "/:id/process",
    requireAuth,
    processingLimiter,
    retryDocumentProcessing
);

// Get a single document's processing information.
router.get(
    "/:id",
    requireAuth,
    getDocumentById
);

// Delete document.
router.delete(
    "/:id",
    requireAuth,
    deleteDocument
);

export default router;
