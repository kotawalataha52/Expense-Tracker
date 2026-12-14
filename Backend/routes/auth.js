import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {
    userRegister,
    userLogin,
    refreshAccessToken,
    userLogout,
} from "../controllers/auth.controller.js";
import { validate } from "../middlewares/validate.js";
import { registerSchema, loginSchema } from "../validators/schemas.js";

const authRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        statusCode: 429,
        message: "Too many authentication attempts, please try again later.",
    },
    skip: () => process.env.NODE_ENV === "test",
});

const router = Router();

router.route("/register").post(authRateLimiter, validate(registerSchema), userRegister);
router.route("/login").post(authRateLimiter, validate(loginSchema), userLogin);
router.route("/refresh").post(authRateLimiter, refreshAccessToken);
router.route("/logout").post(userLogout);

export default router;
