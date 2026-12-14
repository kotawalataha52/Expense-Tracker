import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { rateLimit } from "express-rate-limit";
import multer from "multer";

import authRouter from "./routes/auth.js";
import categoryRouter from "./routes/category.js";
import transactionRouter from "./routes/transaction.js";
import summaryRouter from "./routes/summary.js";
import budgetRouter from "./routes/budget.js";
import importRouter from "./routes/import.js";
import groupRouter from "./routes/group.js";
import { ApiError } from "./utils/ApiError.js";

const app = express();

app.set("trust proxy", 1);
app.use(helmet());

function getAllowedOrigins() {
    if (process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== "*") {
        return process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean);
    }
    return ["http://localhost:5173", "http://127.0.0.1:5173"];
}

app.use(
    cors({
        origin: (origin, callback) => {
            const allowedOrigins = getAllowedOrigins();
            if (!origin || allowedOrigins.includes(origin)) {
                return callback(null, true);
            }
            return callback(new ApiError(403, "Not allowed by CORS"));
        },
        credentials: true,
    })
);

app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        statusCode: 429,
        message: "Too many requests, please try again later.",
    },
    skip: () => process.env.NODE_ENV === "test",
});

app.use("/api/v1", apiLimiter);

// Routes
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", authRouter);
app.use("/api/v1/categories", categoryRouter);
app.use("/api/v1/transactions", transactionRouter);
app.use("/api/v1/summary", summaryRouter);
app.use("/api/v1/budgets", budgetRouter);
app.use("/api/v1/import", importRouter);
app.use("/api/v1/groups", groupRouter);

// Global error handler
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        const message = err.code === "LIMIT_FILE_SIZE"
            ? "File size exceeds 2 MB limit"
            : err.message;
        return res.status(400).json({
            success: false,
            statusCode: 400,
            message,
            errors: [],
        });
    }

    if (err?.name === "CastError") {
        return res.status(400).json({
            success: false,
            statusCode: 400,
            message: "Invalid ID format",
            errors: [],
        });
    }

    if (err?.code === 11000) {
        return res.status(409).json({
            success: false,
            statusCode: 409,
            message: "Duplicate record exists",
            errors: [],
        });
    }

    const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
    const message = err?.message || "Internal Server Error";
    const errors = Array.isArray(err?.errors) ? err.errors : [];

    return res.status(statusCode).json({
        success: false,
        statusCode,
        message,
        errors,
    });
});

export default app;
