import { asyncHandler } from "../utils/asyncHandler.js";
import { Category } from "../models/Category.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";

const DEFAULT_CATEGORIES = [
    { name: "Salary", type: "income" },
    { name: "Freelance", type: "income" },
    { name: "Investments", type: "income" },
    { name: "Others", type: "income" },
    { name: "Groceries", type: "expense" },
    { name: "Rent", type: "expense" },
    { name: "Utilities", type: "expense" },
    { name: "Dining Out", type: "expense" },
    { name: "Entertainment", type: "expense" },
    { name: "Transport", type: "expense" },
    { name: "Shopping", type: "expense" },
    { name: "Miscellaneous", type: "expense" },
];

export async function ensureUserCategories(userId) {
    let categories = await Category.find({ user: userId });
    if (!categories || categories.length === 0) {
        categories = await Category.insertMany(
            DEFAULT_CATEGORIES.map((c) => ({ ...c, user: userId }))
        );
    }
    return categories;
}

const createCategory = asyncHandler(async (req, res) => {
    const { name, type } = req.body;

    const category = await Category.create({
        name,
        type,
        user: req.user._id,
    });

    return res.status(201).json(
        new ApiResponse(201, { data: category }, "Category created successfully")
    );
});

const getCategories = asyncHandler(async (req, res) => {
    const categories = await ensureUserCategories(req.user._id);
    return res.status(200).json(
        new ApiResponse(200, { data: categories }, "Categories fetched successfully")
    );
});

const deleteCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const deletedCategory = await Category.findOneAndDelete({
        _id: id,
        user: req.user._id,
    });
    if (!deletedCategory) {
        throw new ApiError(404, "Category not found");
    }
    return res.status(200).json(
        new ApiResponse(200, { data: deletedCategory }, "Category deleted successfully")
    );
});

const updateCategory = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { name, type } = req.body;

    const category = await Category.findOne({ _id: id, user: req.user._id });
    if (!category) {
        throw new ApiError(404, "Category not found");
    }

    if (name !== undefined) category.name = name;
    if (type !== undefined) category.type = type;

    const updatedCategory = await category.save();
    return res.status(200).json(
        new ApiResponse(200, { data: updatedCategory }, "Category updated successfully")
    );
});

export { createCategory, getCategories, deleteCategory, updateCategory };
