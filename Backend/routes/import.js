import { Router } from "express";
import multer from "multer";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import { previewImport, confirmImport } from "../controllers/import.controller.js";
import { validate } from "../middlewares/validate.js";
import { confirmImportSchema } from "../validators/schemas.js";
import { ApiError } from "../utils/ApiError.js";

const ALLOWED_MIMES = new Set([
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
]);

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const isCsvExt = file.originalname?.toLowerCase().endsWith(".csv");
        const isAllowedMime = ALLOWED_MIMES.has(file.mimetype);
        if (!isCsvExt || !isAllowedMime) {
            return cb(new ApiError(400, "Only .csv files up to 2 MB are allowed"));
        }
        cb(null, true);
    },
});

const router = Router();

router.route("/preview").post(verifyJWT, upload.single("file"), previewImport);
router.route("/confirm").post(verifyJWT, validate(confirmImportSchema), confirmImport);

export default router;
