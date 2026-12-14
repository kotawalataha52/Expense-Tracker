import mongoose from "mongoose";

const merchantRuleSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
    },
    merchantKey: {
        type: String,
        required: true,
        trim: true,
        uppercase: true,
    },
    category: {
        type: String,
        required: true,
        trim: true,
    },
}, { timestamps: true });

merchantRuleSchema.index({ user: 1, merchantKey: 1 }, { unique: true });

export const MerchantRule = mongoose.model("MerchantRule", merchantRuleSchema);
