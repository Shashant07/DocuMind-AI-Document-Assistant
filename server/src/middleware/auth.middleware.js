
import mongoose from "mongoose";

import User from "../models/User.js";

import asyncHandler from "../utils/asyncHandler.js";
import { verifyAuthToken } from "../utils/authToken.js";
import { AUTH_COOKIE_NAME } from "../utils/authCookie.js";

export const requireAuth = asyncHandler(
    async (req, res, next) => {
        // Read JWT from cookie.
        const token = req.cookies?.[AUTH_COOKIE_NAME];

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Please login.",
            });
        }

        let decoded;

        try {
            decoded = verifyAuthToken(token);
        } catch (error) {
            return res.status(401).json({
                success: false,
                message:
                    error.name === "TokenExpiredError"
                        ? "Session expired. Please login again."
                        : "Invalid authentication token.",
            });
        }

        // Validate MongoDB user ID.
        if (
            !decoded ||
            typeof decoded === "string" ||
            !decoded.sub ||
            !mongoose.Types.ObjectId.isValid(decoded.sub)
        ) {
            return res.status(401).json({
                success: false,
                message: "Invalid authentication token.",
            });
        }

        // Load the current user from the database.
        const user = await User.findById(decoded.sub)
            .select("_id name email isActive createdAt");

        if (!user || !user.isActive) {
            return res.status(401).json({
                success: false,
                message: "User account is unavailable.",
            });
        }

        // Attach authenticated user to the request.
        req.user = {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            createdAt: user.createdAt,
        };

        next();
    }
);
