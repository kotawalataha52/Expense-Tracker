import { Router } from "express";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import {
    createBudget,
    getBudgets,
    updateBudget,
    deleteBudget,
    getBudgetSummary,
} from "../controllers/budget.controller.js";
import { validate } from "../middlewares/validate.js";
import {
    createBudgetSchema,
    updateBudgetSchema,
    budgetSummaryQuerySchema,
    idParamSchema,
} from "../validators/schemas.js";

const router = Router();

router.route("/summary").get(verifyJWT, validate(budgetSummaryQuerySchema), getBudgetSummary);
router.route("/").post(verifyJWT, validate(createBudgetSchema), createBudget);
router.route("/").get(verifyJWT, validate(budgetSummaryQuerySchema), getBudgets);
router.route("/:id").put(verifyJWT, validate(updateBudgetSchema), updateBudget);
router.route("/:id").delete(verifyJWT, validate(idParamSchema), deleteBudget);

export default router;
