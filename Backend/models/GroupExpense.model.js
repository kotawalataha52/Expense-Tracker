import mongoose from "mongoose";

const groupExpenseSchema = new mongoose.Schema({
    group: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Group",
        required: true,
    },
    paidBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    amount: {
        type: Number,
        required: true,
        min: 1,
        validate: {
            validator: Number.isInteger,
            message: "Amount must be an integer (paise)",
        },
    },
    description: {
        type: String,
        required: true,
        trim: true,
    },
    splitType: {
        type: String,
        enum: ["equal", "exact", "percentage"],
        required: true,
    },
    splits: [{
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        amount: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "Split amount must be an integer (paise)",
            },
        },
    }],
    isSettlement: {
        type: Boolean,
        default: false,
    },
    date: {
        type: Date,
        default: Date.now,
    },
}, { timestamps: true });

groupExpenseSchema.index({ group: 1, date: -1 });

export const GroupExpense = mongoose.model("GroupExpense", groupExpenseSchema);
