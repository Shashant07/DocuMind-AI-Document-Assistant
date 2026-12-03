
import express from "express";
import rateLimit from "express-rate-limit";

import {
    register,
    login,
    getCurrentUser,
    logout,
} from "../controllers/auth.controller.js";

import { requireAuth } from "../middleware/auth.middleware.js";
import { validateBody } from "../middleware/validate.middleware.js";

import {
    registerSchema,
    loginSchema,
} from "../schemas/auth.schema.js";

const router = express.Router();

// Limit repeated registration/login attempts.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: "Too many attempts. Please try again later.",
    },
});

// Register
router.post(
    "/register",
    authLimiter,
    validateBody(registerSchema),
    register
);

// Login
router.post(
    "/login",
    authLimiter,
    validateBody(loginSchema),
    login
);

// Get logged-in user
router.get(
    "/me",
    requireAuth,
    getCurrentUser
);

// Logout
router.post(
    "/logout",
    logout
);

export default router;
