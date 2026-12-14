import { Router } from "express";
import { verifyJWT } from "../middlewares/authMiddleware.js";
import {
    createGroup,
    listGroups,
    getGroupDetail,
    addMember,
    joinGroupByInvite,
    addGroupExpense,
    updateGroupExpense,
    deleteGroupExpense,
    getGroupBalances,
    settleGroupDebt,
} from "../controllers/group.controller.js";
import { validate } from "../middlewares/validate.js";
import {
    createGroupSchema,
    addMemberSchema,
    joinGroupSchema,
    createGroupExpenseSchema,
    updateGroupExpenseSchema,
    groupExpenseParamSchema,
    settleDebtSchema,
    idParamSchema,
} from "../validators/schemas.js";

const router = Router();

router.route("/join").post(verifyJWT, validate(joinGroupSchema), joinGroupByInvite);
router.route("/").post(verifyJWT, validate(createGroupSchema), createGroup);
router.route("/").get(verifyJWT, listGroups);
router.route("/:id").get(verifyJWT, validate(idParamSchema), getGroupDetail);
router.route("/:id/members").post(verifyJWT, validate(addMemberSchema), addMember);
router.route("/:id/expenses").post(verifyJWT, validate(createGroupExpenseSchema), addGroupExpense);
router.route("/:id/expenses/:expenseId").put(verifyJWT, validate(updateGroupExpenseSchema), updateGroupExpense);
router.route("/:id/expenses/:expenseId").delete(verifyJWT, validate(groupExpenseParamSchema), deleteGroupExpense);
router.route("/:id/balances").get(verifyJWT, validate(idParamSchema), getGroupBalances);
router.route("/:id/settle").post(verifyJWT, validate(settleDebtSchema), settleGroupDebt);

export default router;
