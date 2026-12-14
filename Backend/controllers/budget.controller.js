import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Budget } from "../models/Budget.model.js";
import { Category } from "../models/Category.model.js";

function currentMonthString() {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

function getMonthBoundsAndTiming(monthStr) {
    const [yearStr, monStr] = monthStr.split("-");
    const year = Number(yearStr);
    const mon = Number(monStr); // 1..12
    const startDate = new Date(Date.UTC(year, mon - 1, 1));
    const endDate = new Date(Date.UTC(year, mon, 1));
    const daysInMonth = new Date(Date.UTC(year, mon, 0)).getUTCDate();

    const now = new Date();
    const nowYear = now.getUTCFullYear();
    const nowMon = now.getUTCMonth() + 1;
    const nowDay = now.getUTCDate();

    const isPastMonth = year < nowYear || (year === nowYear && mon < nowMon);
    const isFutureMonth = year > nowYear || (year === nowYear && mon > nowMon);

    let daysElapsed;
    if (isPastMonth) {
        daysElapsed = daysInMonth;
    } else if (isFutureMonth) {
        daysElapsed = 0;
    } else {
        daysElapsed = Math.max(1, nowDay);
    }

    return { startDate, endDate, daysInMonth, daysElapsed, isPastMonth, isFutureMonth };
}

function computeProjected(spent, daysElapsed, daysInMonth, isPastMonth, isFutureMonth) {
    if (isPastMonth || isFutureMonth || daysElapsed <= 0) {
        return Math.round(spent * 100) / 100;
    }
    return Math.round(((spent / daysElapsed) * daysInMonth) * 100) / 100;
}

const createBudget = asyncHandler(async (req, res) => {
    const { category, month, limitAmount } = req.body;

    const foundCategory = await Category.findOne({ _id: category, user: req.user._id });
    if (!foundCategory) {
        throw new ApiError(404, "Category not found");
    }

    const existing = await Budget.findOne({ user: req.user._id, category, month });
    if (existing) {
        throw new ApiError(409, "Budget already exists for this category and month");
    }

    const budget = await Budget.create({
        user: req.user._id,
        category,
        month,
        limitAmount,
    });

    const populated = await budget.populate("category", "name type");
    return res.status(201).json(
        new ApiResponse(201, populated, "Budget created successfully")
    );
});

const getBudgets = asyncHandler(async (req, res) => {
    const { month } = req.validated?.query || req.query;
    const filter = { user: req.user._id };
    if (month) filter.month = month;

    const budgets = await Budget.find(filter)
        .populate("category", "name type")
        .sort({ month: -1, createdAt: -1 });

    return res.status(200).json(
        new ApiResponse(200, budgets, "Budgets fetched successfully")
    );
});

const updateBudget = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { category, month, limitAmount } = req.body;

    const budget = await Budget.findOne({ _id: id, user: req.user._id });
    if (!budget) {
        throw new ApiError(404, "Budget not found");
    }

    if (category) {
        const foundCategory = await Category.findOne({ _id: category, user: req.user._id });
        if (!foundCategory) {
            throw new ApiError(404, "Category not found");
        }
        budget.category = category;
    }
    if (month !== undefined) budget.month = month;
    if (limitAmount !== undefined) budget.limitAmount = limitAmount;

    try {
        const updated = await budget.save();
        await updated.populate("category", "name type");
        return res.status(200).json(
            new ApiResponse(200, updated, "Budget updated successfully")
        );
    } catch (err) {
        if (err?.code === 11000) {
            throw new ApiError(409, "Budget already exists for this category and month");
        }
        throw err;
    }
});

const deleteBudget = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const deleted = await Budget.findOneAndDelete({ _id: id, user: req.user._id });
    if (!deleted) {
        throw new ApiError(404, "Budget not found");
    }
    return res.status(200).json(
        new ApiResponse(200, deleted, "Budget deleted successfully")
    );
});

const getBudgetSummary = asyncHandler(async (req, res) => {
    const query = req.validated?.query || req.query;
    const month = query.month || currentMonthString();
    const { startDate, endDate, daysInMonth, daysElapsed, isPastMonth, isFutureMonth } =
        getMonthBoundsAndTiming(month);

    const pipelineResults = await Budget.aggregate([
        {
            $match: {
                user: req.user._id,
                month,
            },
        },
        {
            $lookup: {
                from: "categories",
                localField: "category",
                foreignField: "_id",
                as: "categoryDoc",
            },
        },
        { $unwind: "$categoryDoc" },
        {
            $lookup: {
                from: "transactions",
                let: { catId: "$category", userId: "$user" },
                pipeline: [
                    {
                        $match: {
                            $expr: {
                                $and: [
                                    { $eq: ["$user", "$$userId"] },
                                    { $eq: ["$category", "$$catId"] },
                                    { $eq: ["$type", "expense"] },
                                    { $gte: ["$date", startDate] },
                                    { $lt: ["$date", endDate] },
                                ],
                            },
                        },
                    },
                    {
                        $group: {
                            _id: null,
                            totalSpent: { $sum: "$amount" },
                        },
                    },
                ],
                as: "spending",
            },
        },
        {
            $addFields: {
                limit: "$limitAmount",
                spent: { $ifNull: [{ $arrayElemAt: ["$spending.totalSpent", 0] }, 0] },
            },
        },
        {
            $addFields: {
                remaining: { $subtract: ["$limit", "$spent"] },
                percentUsed: {
                    $cond: [
                        { $gt: ["$limit", 0] },
                        { $round: [{ $multiply: [{ $divide: ["$spent", "$limit"] }, 100] }, 1] },
                        0,
                    ],
                },
            },
        },
        {
            $addFields: {
                status: {
                    $switch: {
                        branches: [
                            { case: { $gte: ["$percentUsed", 100] }, then: "exceeded" },
                            { case: { $gte: ["$percentUsed", 80] }, then: "warning" },
                        ],
                        default: "ok",
                    },
                },
            },
        },
        {
            $project: {
                _id: 1,
                month: 1,
                categoryId: "$category",
                categoryName: "$categoryDoc.name",
                limit: 1,
                spent: 1,
                remaining: 1,
                percentUsed: 1,
                status: 1,
            },
        },
        { $sort: { percentUsed: -1, categoryName: 1 } },
    ]);

    const categories = pipelineResults.map((item) => {
        const projectedMonthEnd = computeProjected(
            item.spent,
            daysElapsed,
            daysInMonth,
            isPastMonth,
            isFutureMonth
        );
        return {
            ...item,
            projectedMonthEnd,
            projectedToOverspend: !isPastMonth && projectedMonthEnd > item.limit,
        };
    });

    const totalLimit = categories.reduce((acc, c) => acc + c.limit, 0);
    const totalSpent = categories.reduce((acc, c) => acc + c.spent, 0);
    const totalRemaining = totalLimit - totalSpent;
    const overallPercentUsed = totalLimit > 0
        ? Math.round((totalSpent / totalLimit) * 1000) / 10
        : 0;
    const overallStatus = overallPercentUsed >= 100
        ? "exceeded"
        : overallPercentUsed >= 80
            ? "warning"
            : "ok";
    const overallProjectedMonthEnd = computeProjected(
        totalSpent,
        daysElapsed,
        daysInMonth,
        isPastMonth,
        isFutureMonth
    );

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                month,
                daysInMonth,
                daysElapsed,
                isPastMonth,
                isFutureMonth,
                categories,
                overall: {
                    limit: totalLimit,
                    spent: totalSpent,
                    remaining: totalRemaining,
                    percentUsed: overallPercentUsed,
                    status: overallStatus,
                    projectedMonthEnd: overallProjectedMonthEnd,
                    projectedToOverspend: !isPastMonth && totalLimit > 0 && overallProjectedMonthEnd > totalLimit,
                },
            },
            "Budget summary fetched successfully"
        )
    );
});

export { createBudget, getBudgets, updateBudget, deleteBudget, getBudgetSummary };
