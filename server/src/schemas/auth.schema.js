
import { z } from "zod";

const passwordSchema = z
    .string()
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password must not exceed 72 characters")
    .refine(
        (password) => Buffer.byteLength(password, "utf8") <= 72,
        "Password must not exceed 72 UTF-8 bytes"
    );

export const registerSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, "Name must contain at least 2 characters")
        .max(80, "Name is too long"),

    email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .max(254)
        .transform((email) => email.toLowerCase()),

    password: passwordSchema,
});

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .email("Enter a valid email address")
        .max(254)
        .transform((email) => email.toLowerCase()),

    password: z
        .string()
        .min(1, "Password is required")
        .max(72)
        .refine(
            (password) => Buffer.byteLength(password, "utf8") <= 72,
            "Invalid password"
        ),
});
