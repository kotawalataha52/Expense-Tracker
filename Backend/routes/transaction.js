import { Router } from "express";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import {
    createTransaction,
    getTransactions,
    updateTransactions,
    deleteTransaction,
} from "../controllers/transaction.controller.js";
import { validate } from "../middlewares/validate.js";
import {
    createTransactionSchema,
    updateTransactionSchema,
    listTransactionsSchema,
    idParamSchema,
} from "../validators/schemas.js";

const router = Router();

router.route("/").post(verifyJWT, validate(createTransactionSchema), createTransaction);
router.route("/").get(verifyJWT, validate(listTransactionsSchema), getTransactions);
router.route("/:id").delete(verifyJWT, validate(idParamSchema), deleteTransaction);
router.route("/:id").put(verifyJWT, validate(updateTransactionSchema), updateTransactions);

export default router;
