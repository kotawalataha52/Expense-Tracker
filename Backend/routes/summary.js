import { Router } from "express";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import { getTransactionSummary, getCategorySummary } from "../controllers/transaction.controller.js";
import { validate } from "../middlewares/validate.js";
import { summaryQuerySchema } from "../validators/schemas.js";

const router = Router();

router.route("/").get(verifyJWT, validate(summaryQuerySchema), getTransactionSummary);
router.route("/categories").get(verifyJWT, validate(summaryQuerySchema), getCategorySummary);

export default router;
