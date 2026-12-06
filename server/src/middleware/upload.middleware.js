
import multer from "multer";
import path from "node:path";

const allowedExtensions = new Set([
    ".pdf",
    ".docx",
    ".txt",
]);

const configuredSize = Number(
    process.env.MAX_FILE_SIZE_MB
) || 10;

// Keep the maximum at 25 MB for this initial version.
const MAX_FILE_SIZE_MB = Math.min(
    Math.max(configuredSize, 1),
    25
);

export const MAX_FILE_SIZE_BYTES =
    MAX_FILE_SIZE_MB * 1024 * 1024;

const upload = multer({
    // Keep file in memory until its contents are verified.
    storage: multer.memoryStorage(),

    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: 1,
        fields: 0,
        parts: 1,
        fieldNameSize: 50,
    },

    fileFilter: (req, file, callback) => {
        const extension = path
            .extname(file.originalname)
            .toLowerCase();

        if (!allowedExtensions.has(extension)) {
            const error = new Error(
                "Only PDF, DOCX and TXT files are supported."
            );

            error.statusCode = 415;

            return callback(error);
        }

        callback(null, true);
    },
});

// Convert Multer errors into useful API responses.
export const uploadSingleDocument = (req, res, next) => {
    upload.single("file")(req, res, (error) => {
        if (!error) {
            return next();
        }

        if (error instanceof multer.MulterError) {
            const statusCode =
                error.code === "LIMIT_FILE_SIZE" ? 413 : 400;

            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? `File exceeds the ${MAX_FILE_SIZE_MB} MB upload limit.`
                    : "Invalid file upload request.";

            return res.status(statusCode).json({
                success: false,
                message,
            });
        }

        return next(error);
    });
};
