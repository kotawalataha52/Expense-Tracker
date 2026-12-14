import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Transaction } from "../models/Transaction.model.js";
import { Category } from "../models/Category.model.js";
import { Budget } from "../models/Budget.model.js";

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function monthRange(month) {
    const [yearStr, monStr] = month.split("-");
    const year = Number(yearStr);
    const mon = Number(monStr) - 1;
    const startDate = new Date(Date.UTC(year, mon, 1));
    const endDate = new Date(Date.UTC(year, mon + 1, 1));
    return { startDate, endDate };
}

async function computeBudgetAlert(userId, categoryDoc, txDate) {
    const d = new Date(txDate || Date.now());
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

    const budget = await Budget.findOne({
        user: userId,
        category: categoryDoc._id,
        month,
    });

    if (!budget) return null;

    const { startDate, endDate } = monthRange(month);
    const agg = await Transaction.aggregate([
        {
            $match: {
                user: userId,
                category: categoryDoc._id,
                type: "expense",
                date: { $gte: startDate, $lt: endDate },
            },
        },
        {
            $group: {
                _id: null,
                spent: { $sum: "$amount" },
            },
        },
    ]);

    const spent = agg[0]?.spent || 0;
    const percentUsed = budget.limitAmount > 0
        ? Math.round((spent / budget.limitAmount) * 1000) / 10
        : 0;

    if (percentUsed < 80) return null;

    return {
        categoryId: categoryDoc._id,
        categoryName: categoryDoc.name,
        month,
        limit: budget.limitAmount,
        spent,
        percentUsed,
        status: percentUsed >= 100 ? "exceeded" : "warning",
    };
}

const createTransaction = asyncHandler(async (req, res) => {
    const { amount, type, category, note, date } = req.body;

    const foundCategory = await Category.findOne({ _id: category, user: req.user._id });
    if (!foundCategory) {
        throw new ApiError(404, "Category not found");
    }

    const transaction = await Transaction.create({
        amount,
        type,
        category: foundCategory._id,
        note,
        date: date || new Date(),
        user: req.user._id,
    });

    const payload = transaction.toObject();
    if (type === "expense") {
        const alert = await computeBudgetAlert(req.user._id, foundCategory, transaction.date);
        if (alert) {
            payload.budgetAlert = alert;
        }
    }

    return res.status(201).json(
        new ApiResponse(201, payload, "Transaction created successfully")
    );
});

const getTransactions = asyncHandler(async (req, res) => {
    const query = req.validated?.query || req.query;
    const {
        page = 1,
        limit = 20,
        sortBy = "date",
        order = "desc",
        q,
        category,
        month,
        from,
        to,
    } = query;

    const filter = { user: req.user._id };

    if (month) {
        const { startDate, endDate } = monthRange(month);
        filter.date = { $gte: startDate, $lt: endDate };
    } else if (from || to) {
        filter.date = {};
        if (from) filter.date.$gte = new Date(from);
        if (to) {
            const toDate = new Date(to);
            toDate.setUTCHours(23, 59, 59, 999);
            filter.date.$lte = toDate;
        }
    }

    if (category) {
        filter.category = category;
    }

    if (q && q.trim()) {
        const regex = new RegExp(escapeRegex(q.trim()), "i");
        const matchingCats = await Category.find({
            user: req.user._id,
            name: regex,
        }).select("_id");

        const orClauses = [{ note: regex }];
        if (matchingCats.length > 0) {
            orClauses.push({ category: { $in: matchingCats.map((c) => c._id) } });
        }
        filter.$or = orClauses;
    }

    const sortDir = order === "asc" ? 1 : -1;
    const sortObj = { [sortBy]: sortDir, _id: sortDir };
    const skip = (page - 1) * limit;

    const [transactions, total] = await Promise.all([
        Transaction.find(filter)
            .populate("category", "name type")
            .sort(sortObj)
            .skip(skip)
            .limit(limit),
        Transaction.countDocuments(filter),
    ]);

    const totalPages = Math.max(1, Math.ceil(total / limit));

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                transactions,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages,
                    hasNextPage: page < totalPages,
                    hasPrevPage: page > 1,
                },
            },
            "Transactions fetched successfully"
        )
    );
});

const updateTransactions = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { amount, type, category, note, date } = req.body;

    const transaction = await Transaction.findOne({ _id: id, user: req.user._id });
    if (!transaction) {
        throw new ApiError(404, "Transaction not found");
    }

    if (category) {
        const foundCategory = await Category.findOne({ _id: category, user: req.user._id });
        if (!foundCategory) {
            throw new ApiError(404, "Category not found");
        }
        transaction.category = category;
    }

    if (amount !== undefined) transaction.amount = amount;
    if (type !== undefined) transaction.type = type;
    if (note !== undefined) transaction.note = note;
    if (date !== undefined) transaction.date = date;

    const updatedTransaction = await transaction.save();

    return res.status(200).json(
        new ApiResponse(200, updatedTransaction, "Transaction updated successfully")
    );
});

const deleteTransaction = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const deletedTransaction = await Transaction.findOneAndDelete({
        _id: id,
        user: req.user._id,
    });
    if (!deletedTransaction) {
        throw new ApiError(404, "Transaction not found");
    }
    return res.status(200).json(
        new ApiResponse(200, deletedTransaction, "Transaction deleted successfully")
    );
});

const getTransactionSummary = asyncHandler(async (req, res) => {
    const { month } = req.validated?.query || req.query;

    const matchStage = { user: req.user._id };

    if (month) {
        const { startDate, endDate } = monthRange(month);
        matchStage.date = { $gte: startDate, $lt: endDate };
    }

    const summary = await Transaction.aggregate([
        { $match: matchStage },
        {
            $group: {
                _id: "$type",
                totalAmount: { $sum: "$amount" },
            },
        },
    ]);

    let totalIncome = 0;
    let totalExpense = 0;

    summary.forEach((item) => {
        if (item._id === "income") totalIncome = item.totalAmount;
        if (item._id === "expense") totalExpense = item.totalAmount;
    });

    const balance = totalIncome - totalExpense;

    return res.status(200).json(
        new ApiResponse(
            200,
            { totalIncome, totalExpense, balance },
            "Transaction summary fetched successfully"
        )
    );
});

const getCategorySummary = asyncHandler(async (req, res) => {
    const { month } = req.validated?.query || req.query;

    const matchStage = { user: req.user._id };

    if (month) {
        const { startDate, endDate } = monthRange(month);
        matchStage.date = { $gte: startDate, $lt: endDate };
    }

    const summary = await Transaction.aggregate([
        { $match: matchStage },
        {
            $group: {
                _id: "$category",
                totalAmount: { $sum: "$amount" },
            },
        },
        {
            $lookup: {
                from: "categories",
                localField: "_id",
                foreignField: "_id",
                as: "categoryDetails",
            },
        },
        { $unwind: "$categoryDetails" },
        {
            $project: {
                _id: 0,
                category: "$categoryDetails.name",
                total: "$totalAmount",
            },
        },
    ]);

    return res.status(200).json(
        new ApiResponse(
            200,
            { categories: summary },
            "Category-wise summary fetched successfully"
        )
    );
});

export {
    createTransaction,
    getTransactions,
    updateTransactions,
    deleteTransaction,
    getTransactionSummary,
    getCategorySummary,
};
