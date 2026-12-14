import { z } from "zod";
import { ApiError } from "../utils/ApiError.js";

/**
 * Reusable Zod request validation middleware.
 * Accepts either a Zod schema covering { body, query, params } or an object
 * with optional body/query/params Zod schemas.
 */
export const validate = (schema) => (req, res, next) => {
    const zodSchema = schema instanceof z.ZodType
        ? schema
        : z.object({
            body: schema.body ?? z.any(),
            query: schema.query ?? z.any(),
            params: schema.params ?? z.any(),
        });

    const result = zodSchema.safeParse({
        body: req.body ?? {},
        query: req.query ?? {},
        params: req.params ?? {},
    });

    if (!result.success) {
        const errors = result.error.issues.map((issue) => ({
            field: issue.path.filter((p) => !["body", "query", "params"].includes(p)).join(".") || issue.path.join("."),
            message: issue.message,
        }));
        const message = errors.map((e) => e.message).join(", ") || "Validation failed";
        return next(new ApiError(400, message, errors));
    }

    req.validated = result.data;
    if (result.data.body !== undefined) {
        req.body = result.data.body;
    }
    next();
};
