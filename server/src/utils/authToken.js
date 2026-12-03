
import jwt from "jsonwebtoken";

const getJWTSecret = () => {
    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {
        throw new Error(
            "JWT_SECRET must be configured with at least 32 characters"
        );
    }

    return secret;
};

export const createAuthToken = (userId) => {
    return jwt.sign(
        {
            sub: userId.toString(),
        },
        getJWTSecret(),
        {
            expiresIn: process.env.JWT_EXPIRES_IN || "1d",
            issuer: "documind-api",
            audience: "documind-client",
        }
    );
};

export const verifyAuthToken = (token) => {
    return jwt.verify(token, getJWTSecret(), {
        issuer: "documind-api",
        audience: "documind-client",
    });
};
