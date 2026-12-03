
import bcrypt from "bcryptjs";

import User from "../models/User.js";

import asyncHandler from "../utils/asyncHandler.js";
import { createAuthToken } from "../utils/authToken.js";
import {
    setAuthCookie,
    clearAuthCookie,
} from "../utils/authCookie.js";

// Remove sensitive fields before sending user data.
const formatUser = (user) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
});

// REGISTER
export const register = asyncHandler(async (req, res) => {
    const { name, email, password } = req.validatedBody;

    // Check whether the account already exists.
    const existingUser = await User.findOne({ email });

    if (existingUser) {
        return res.status(409).json({
            success: false,
            message: "An account with this email already exists",
        });
    }

    // Hash password before saving.
    const passwordHash = await bcrypt.hash(password, 12);

    // Create account.
    const user = await User.create({
        name,
        email,
        passwordHash,
    });

    // Create JWT.
    const token = createAuthToken(user._id);

    // Store JWT in HTTP-only cookie.
    setAuthCookie(res, token);

    return res.status(201).json({
        success: true,
        message: "Account created successfully",
        user: formatUser(user),
    });
});

// LOGIN
export const login = asyncHandler(async (req, res) => {
    const { email, password } = req.validatedBody;

    // Explicitly include passwordHash because
    // the User schema sets select: false.
    const user = await User.findOne({ email })
        .select("+passwordHash");

    // Use the same message for unknown email
    // and incorrect password.
    if (!user) {
        return res.status(401).json({
            success: false,
            message: "Invalid email or password",
        });
    }

    if (!user.isActive) {
        return res.status(403).json({
            success: false,
            message: "This account is currently disabled",
        });
    }

    // Compare submitted password with stored hash.
    const passwordMatches = await bcrypt.compare(
        password,
        user.passwordHash
    );

    if (!passwordMatches) {
        return res.status(401).json({
            success: false,
            message: "Invalid email or password",
        });
    }

    // Create JWT.
    const token = createAuthToken(user._id);

    // Set cookie.
    setAuthCookie(res, token);

    return res.status(200).json({
        success: true,
        message: "Login successful",
        user: formatUser(user),
    });
});

// GET CURRENT USER
export const getCurrentUser = asyncHandler(
    async (req, res) => {
        return res.status(200).json({
            success: true,
            user: req.user,
        });
    }
);

// LOGOUT
export const logout = asyncHandler(async (req, res) => {
    clearAuthCookie(res);

    return res.status(200).json({
        success: true,
        message: "Logged out successfully",
    });
});
