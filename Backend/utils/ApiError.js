class ApiError extends Error {
    constructor(
        statusCode = 500,
        message = "Something went wrong",
        errors = [],
        stack = ""
    ) {
        if (typeof statusCode === "string" && typeof message === "number") {
            const tmp = statusCode;
            statusCode = message;
            message = tmp;
        }
        super(message);
        this.statusCode = Number.isInteger(statusCode) ? statusCode : 500;
        this.message = message;
        this.success = false;
        this.data = null;
        this.errors = errors;
        if (stack) {
            this.stack = stack;
        } else {
            Error.captureStackTrace(this, this.constructor);
        }
    }
}

export { ApiError };
