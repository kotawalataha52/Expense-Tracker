import { z } from "zod";

export const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID format");
export const monthString = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Invalid month format. Use YYYY-MM");

export const idParamSchema = {
    params: z.object({ id: objectId }),
};

// Auth
export const registerSchema = {
    body: z.object({
        name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
        email: z.string().trim().email("Invalid email address"),
        password: z.string().min(6, "Password must be at least 6 characters").max(128),
    }),
};

export const loginSchema = {
    body: z.object({
        email: z.string().trim().email("Invalid email address"),
        password: z.string().min(1, "Password is required"),
    }),
};

// Categories
export const createCategorySchema = {
    body: z.object({
        name: z.string().trim().min(1, "Name is required").max(60),
        type: z.enum(["income", "expense"], { message: "Category type must be income or expense" }),
    }),
};

export const updateCategorySchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        name: z.string().trim().min(1, "Name must not be empty").max(60).optional(),
        type: z.enum(["income", "expense"], { message: "Category type must be income or expense" }).optional(),
    }).refine((b) => b.name !== undefined || b.type !== undefined, {
        message: "At least one field (name or type) is required for update",
    }),
};

// Transactions
export const createTransactionSchema = {
    body: z.object({
        amount: z.coerce.number().positive("Amount must be greater than 0"),
        type: z.enum(["income", "expense"], { message: "Invalid transaction type" }),
        category: objectId,
        note: z.string().trim().max(250).optional(),
        date: z.coerce.date().optional(),
    }),
};

export const updateTransactionSchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        amount: z.coerce.number().positive("Amount must be greater than 0").optional(),
        type: z.enum(["income", "expense"], { message: "Invalid transaction type" }).optional(),
        category: objectId.optional(),
        note: z.string().trim().max(250).optional(),
        date: z.coerce.date().optional(),
    }).refine(
        (b) => b.amount !== undefined || b.type !== undefined || b.category !== undefined || b.note !== undefined || b.date !== undefined,
        { message: "At least one field is required for update" }
    ),
};

export const listTransactionsSchema = {
    query: z.object({
        page: z.coerce.number().int().min(1).default(1),
        limit: z.coerce.number().int().min(1).max(100).default(20),
        sortBy: z.enum(["date", "amount", "createdAt", "type"]).default("date"),
        order: z.enum(["asc", "desc"]).default("desc"),
        q: z.string().trim().max(100).optional(),
        category: objectId.optional(),
        month: monthString.optional(),
        from: z.coerce.date().optional(),
        to: z.coerce.date().optional(),
    }),
};

export const summaryQuerySchema = {
    query: z.object({
        month: monthString.optional(),
    }),
};

// Budgets (Phase 2)
export const createBudgetSchema = {
    body: z.object({
        category: objectId,
        month: monthString,
        limitAmount: z.coerce.number().positive("Limit amount must be greater than 0"),
    }),
};

export const updateBudgetSchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        category: objectId.optional(),
        month: monthString.optional(),
        limitAmount: z.coerce.number().positive("Limit amount must be greater than 0").optional(),
    }).refine((b) => b.category !== undefined || b.month !== undefined || b.limitAmount !== undefined, {
        message: "At least one field is required for update",
    }),
};

export const budgetSummaryQuerySchema = {
    query: z.object({
        month: monthString.optional(),
    }),
};

// Import (Phase 3)
export const confirmImportSchema = {
    body: z.object({
        rows: z.array(
            z.object({
                date: z.string().min(1, "Date is required"),
                description: z.string().trim().min(1, "Description is required").max(300),
                amount: z.coerce.number().positive("Amount must be positive"),
                type: z.enum(["income", "expense"]),
                category: z.string().trim().min(1, "Category is required").max(60),
                suggestedCategory: z.string().trim().max(60).optional(),
                merchantKey: z.string().trim().max(200).optional(),
            })
        ).min(1, "At least one row is required to import"),
    }),
};

// Groups (Phase 4)
export const createGroupSchema = {
    body: z.object({
        name: z.string().trim().min(1, "Group name is required").max(100),
        memberEmails: z.array(z.string().trim().email()).optional(),
    }),
};

export const addMemberSchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        email: z.string().trim().email("Valid email is required"),
    }),
};

export const joinGroupSchema = {
    body: z.object({
        inviteCode: z.string().trim().min(4, "Invite code is required").max(20),
    }),
};

export const createGroupExpenseSchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        paidBy: objectId.optional(),
        amount: z.coerce.number().int("Amount must be an integer in paise").positive("Amount must be positive"),
        description: z.string().trim().min(1, "Description is required").max(200),
        splitType: z.enum(["equal", "exact", "percentage"]),
        splits: z.array(
            z.object({
                user: objectId,
                amount: z.coerce.number().nonnegative().optional(),
                percentage: z.coerce.number().nonnegative().optional(),
            })
        ).optional(),
        date: z.coerce.date().optional(),
    }),
};

export const updateGroupExpenseSchema = {
    params: z.object({ id: objectId, expenseId: objectId }),
    body: z.object({
        paidBy: objectId.optional(),
        amount: z.coerce.number().int("Amount must be an integer in paise").positive().optional(),
        description: z.string().trim().min(1).max(200).optional(),
        splitType: z.enum(["equal", "exact", "percentage"]).optional(),
        splits: z.array(
            z.object({
                user: objectId,
                amount: z.coerce.number().nonnegative().optional(),
                percentage: z.coerce.number().nonnegative().optional(),
            })
        ).optional(),
        date: z.coerce.date().optional(),
    }).refine(
        (b) => b.paidBy !== undefined || b.amount !== undefined || b.description !== undefined || b.splitType !== undefined || b.splits !== undefined || b.date !== undefined,
        { message: "At least one field is required for update" }
    ),
};

export const groupExpenseParamSchema = {
    params: z.object({ id: objectId, expenseId: objectId }),
};

export const settleDebtSchema = {
    params: z.object({ id: objectId }),
    body: z.object({
        from: objectId,
        to: objectId,
        amount: z.coerce.number().int("Amount must be an integer in paise").positive("Settlement amount must be positive"),
        description: z.string().trim().max(200).optional(),
    }).refine((b) => b.from !== b.to, { message: "Payer and receiver cannot be the same user" }),
};
