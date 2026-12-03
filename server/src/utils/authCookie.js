
export const AUTH_COOKIE_NAME =
    process.env.AUTH_COOKIE_NAME || "documind_session";

export const getAuthCookieOptions = () => {
    const isProduction =
        process.env.NODE_ENV === "production";

    const sameSite =
        process.env.AUTH_COOKIE_SAME_SITE ||
        (isProduction ? "none" : "lax");

    return {
        httpOnly: true,
        secure: isProduction,
        sameSite,
        path: "/",
    };
};

export const setAuthCookie = (res, token) => {
    const maxAge = Number(
        process.env.AUTH_COOKIE_MAX_AGE_MS || 86400000
    );

    res.cookie(AUTH_COOKIE_NAME, token, {
        ...getAuthCookieOptions(),
        maxAge,
    });
};

export const clearAuthCookie = (res) => {
    res.clearCookie(
        AUTH_COOKIE_NAME,
        getAuthCookieOptions()
    );
};
