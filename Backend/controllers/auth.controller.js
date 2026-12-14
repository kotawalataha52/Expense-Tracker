import crypto from "crypto";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { User } from "../models/User.model.js";

function hashToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}

export function getRefreshCookieOptions(req) {
    const isTest = process.env.NODE_ENV === "test";
    const isHttps = !isTest && (
        process.env.NODE_ENV === "production" ||
        process.env.RENDER === "true" ||
        process.env.COOKIE_SECURE === "true" ||
        req?.secure ||
        req?.headers?.["x-forwarded-proto"] === "https"
    );
    return {
        httpOnly: true,
        secure: isHttps,
        sameSite: isHttps ? "none" : "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
        path: "/",
    };
}

const userRegister = asyncHandler(async (req, res) => {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
        throw new ApiError(409, "User with this email already exists");
    }

    const user = await User.create({
        name,
        email: normalizedEmail,
        password,
    });

    const createdUser = await User.findById(user._id).select("-password -refreshToken");
    if (!createdUser) {
        throw new ApiError(500, "Something went wrong while creating user");
    }

    return res.status(201).json(
        new ApiResponse(201, createdUser, "User registered successfully")
    );
});

const userLogin = asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
        throw new ApiError(401, "Invalid email or password");
    }

    const isPasswordValid = await user.isPasswordCorrect(password);
    if (!isPasswordValid) {
        throw new ApiError(401, "Invalid email or password");
    }

    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    user.refreshToken = hashToken(refreshToken);
    await user.save({ validateBeforeSave: false });

    const userLoggedIn = await User.findById(user._id).select("-password -refreshToken");

    return res
        .status(200)
        .cookie("refreshToken", refreshToken, getRefreshCookieOptions(req))
        .json(
            new ApiResponse(
                200,
                { user: userLoggedIn, accessToken },
                "User logged in successfully"
            )
        );
});

const refreshAccessToken = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies?.refreshToken;
    if (!incomingRefreshToken) {
        throw new ApiError(401, "Refresh token missing");
    }

    const refreshSecret = process.env.REFRESH_TOKEN_SECRET || `${process.env.ACCESS_TOKEN_SECRET}_refresh`;
    let decoded;
    try {
        decoded = jwt.verify(incomingRefreshToken, refreshSecret);
    } catch {
        throw new ApiError(401, "Invalid or expired refresh token");
    }

    const user = await User.findById(decoded._id).select("+refreshToken -password");
    if (!user || !user.refreshToken || user.refreshToken !== hashToken(incomingRefreshToken)) {
        throw new ApiError(401, "Refresh token revoked or invalid");
    }

    const newAccessToken = user.generateAccessToken();
    const newRefreshToken = user.generateRefreshToken();

    user.refreshToken = hashToken(newRefreshToken);
    await user.save({ validateBeforeSave: false });

    const safeUser = await User.findById(user._id).select("-password -refreshToken");

    return res
        .status(200)
        .cookie("refreshToken", newRefreshToken, getRefreshCookieOptions(req))
        .json(
            new ApiResponse(
                200,
                { user: safeUser, accessToken: newAccessToken },
                "Access token refreshed"
            )
        );
});

const userLogout = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies?.refreshToken;

    if (incomingRefreshToken) {
        const refreshSecret = process.env.REFRESH_TOKEN_SECRET || `${process.env.ACCESS_TOKEN_SECRET}_refresh`;
        try {
            const decoded = jwt.verify(incomingRefreshToken, refreshSecret);
            await User.findByIdAndUpdate(decoded._id, { $unset: { refreshToken: 1 } });
        } catch {
            // Even if token expired/invalid, clear cookie cleanly
        }
    } else if (req.user?._id) {
        await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });
    }

    const cookieOpts = getRefreshCookieOptions(req);
    delete cookieOpts.maxAge;

    return res
        .status(200)
        .clearCookie("refreshToken", cookieOpts)
        .json(new ApiResponse(200, null, "User logged out successfully"));
});

export { userRegister, userLogin, refreshAccessToken, userLogout };
