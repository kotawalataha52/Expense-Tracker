import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Group } from "../models/Group.model.js";
import { GroupExpense } from "../models/GroupExpense.model.js";
import { User } from "../models/User.model.js";
import { computeSplits, simplifyDebts } from "../utils/simplifyDebts.js";

async function requireGroupMember(groupId, userId) {
    const group = await Group.findById(groupId).populate("members", "name email");
    if (!group) {
        throw new ApiError(404, "Group not found");
    }
    const isMember = group.members.some((m) => String(m._id) === String(userId));
    if (!isMember) {
        throw new ApiError(403, "You are not a member of this group");
    }
    return group;
}

const createGroup = asyncHandler(async (req, res) => {
    const { name, memberEmails = [] } = req.body;

    const memberIds = new Set([String(req.user._id)]);
    if (memberEmails.length > 0) {
        const normalizedEmails = memberEmails.map((e) => e.toLowerCase().trim());
        const users = await User.find({ email: { $in: normalizedEmails } }).select("_id email");
        users.forEach((u) => memberIds.add(String(u._id)));
    }

    const group = await Group.create({
        name,
        createdBy: req.user._id,
        members: [...memberIds],
    });

    const populated = await Group.findById(group._id)
        .populate("members", "name email")
        .populate("createdBy", "name email");

    return res.status(201).json(
        new ApiResponse(201, populated, "Group created successfully")
    );
});

const listGroups = asyncHandler(async (req, res) => {
    const groups = await Group.find({ members: req.user._id })
        .populate("members", "name email")
        .populate("createdBy", "name email")
        .sort({ updatedAt: -1 });

    return res.status(200).json(
        new ApiResponse(200, groups, "Groups fetched successfully")
    );
});

const getGroupDetail = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const expenses = await GroupExpense.find({ group: group._id })
        .populate("paidBy", "name email")
        .populate("splits.user", "name email")
        .sort({ date: -1, createdAt: -1 });

    return res.status(200).json(
        new ApiResponse(200, { group, expenses }, "Group fetched successfully")
    );
});

const addMember = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const email = req.body.email.toLowerCase().trim();

    const userToAdd = await User.findOne({ email }).select("_id name email");
    if (!userToAdd) {
        throw new ApiError(404, "No user found with that email");
    }

    const alreadyMember = group.members.some((m) => String(m._id) === String(userToAdd._id));
    if (alreadyMember) {
        throw new ApiError(409, "User is already a member of this group");
    }

    await Group.findByIdAndUpdate(group._id, { $addToSet: { members: userToAdd._id } });
    const updated = await Group.findById(group._id)
        .populate("members", "name email")
        .populate("createdBy", "name email");

    return res.status(200).json(
        new ApiResponse(200, updated, "Member added successfully")
    );
});

const joinGroupByInvite = asyncHandler(async (req, res) => {
    const code = req.body.inviteCode.trim().toUpperCase();
    const group = await Group.findOne({ inviteCode: code });
    if (!group) {
        throw new ApiError(404, "Invalid invite code");
    }

    await Group.findByIdAndUpdate(group._id, { $addToSet: { members: req.user._id } });
    const updated = await Group.findById(group._id)
        .populate("members", "name email")
        .populate("createdBy", "name email");

    return res.status(200).json(
        new ApiResponse(200, updated, "Joined group successfully")
    );
});

const addGroupExpense = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const { paidBy, amount, description, splitType, splits = [], date } = req.body;

    const memberSet = new Set(group.members.map((m) => String(m._id)));
    const payerId = String(paidBy || req.user._id);

    if (!memberSet.has(payerId)) {
        throw new ApiError(400, "Payer must be a member of the group");
    }

    let computedSplits;
    try {
        computedSplits = computeSplits({
            amountPaise: amount,
            splitType,
            participants: [...memberSet],
            splits,
        });
    } catch (err) {
        throw new ApiError(400, err.message);
    }

    for (const s of computedSplits) {
        if (!memberSet.has(String(s.user))) {
            throw new ApiError(400, "All split participants must be group members");
        }
    }

    const splitSum = computedSplits.reduce((acc, s) => acc + s.amount, 0);
    if (splitSum !== amount) {
        throw new ApiError(400, "Splits must sum exactly to the expense amount");
    }

    const expense = await GroupExpense.create({
        group: group._id,
        paidBy: payerId,
        amount,
        description,
        splitType,
        splits: computedSplits,
        date: date || new Date(),
    });

    const populated = await GroupExpense.findById(expense._id)
        .populate("paidBy", "name email")
        .populate("splits.user", "name email");

    return res.status(201).json(
        new ApiResponse(201, populated, "Group expense added successfully")
    );
});

const updateGroupExpense = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const expense = await GroupExpense.findOne({
        _id: req.params.expenseId,
        group: group._id,
    });
    if (!expense) {
        throw new ApiError(404, "Group expense not found");
    }

    const memberSet = new Set(group.members.map((m) => String(m._id)));
    const nextPaidBy = String(req.body.paidBy || expense.paidBy);
    if (!memberSet.has(nextPaidBy)) {
        throw new ApiError(400, "Payer must be a member of the group");
    }

    const nextAmount = req.body.amount ?? expense.amount;
    const nextSplitType = req.body.splitType ?? expense.splitType;
    const nextRawSplits = req.body.splits ?? expense.splits.map((s) => ({
        user: String(s.user),
        amount: s.amount,
    }));

    let computedSplits;
    try {
        computedSplits = computeSplits({
            amountPaise: nextAmount,
            splitType: nextSplitType,
            participants: [...memberSet],
            splits: nextRawSplits,
        });
    } catch (err) {
        throw new ApiError(400, err.message);
    }

    for (const s of computedSplits) {
        if (!memberSet.has(String(s.user))) {
            throw new ApiError(400, "All split participants must be group members");
        }
    }

    expense.paidBy = nextPaidBy;
    expense.amount = nextAmount;
    expense.splitType = nextSplitType;
    expense.splits = computedSplits;
    if (req.body.description !== undefined) expense.description = req.body.description;
    if (req.body.date !== undefined) expense.date = req.body.date;

    await expense.save();
    const populated = await GroupExpense.findById(expense._id)
        .populate("paidBy", "name email")
        .populate("splits.user", "name email");

    return res.status(200).json(
        new ApiResponse(200, populated, "Group expense updated successfully")
    );
});

const deleteGroupExpense = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const deleted = await GroupExpense.findOneAndDelete({
        _id: req.params.expenseId,
        group: group._id,
    });
    if (!deleted) {
        throw new ApiError(404, "Group expense not found");
    }
    return res.status(200).json(
        new ApiResponse(200, deleted, "Group expense deleted successfully")
    );
});

const getGroupBalances = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const expenses = await GroupExpense.find({ group: group._id }).lean();

    const memberIds = group.members.map((m) => String(m._id));
    const memberMap = new Map(group.members.map((m) => [String(m._id), m]));

    const { netBalances, transfers } = simplifyDebts(expenses, memberIds);

    const balances = memberIds.map((id) => ({
        user: memberMap.get(id),
        netBalance: netBalances[id] || 0,
    }));

    const simplifiedPayments = transfers.map((t) => ({
        from: memberMap.get(t.from) || { _id: t.from },
        to: memberMap.get(t.to) || { _id: t.to },
        amount: t.amount,
    }));

    return res.status(200).json(
        new ApiResponse(
            200,
            { balances, simplifiedPayments },
            "Group balances fetched successfully"
        )
    );
});

const settleGroupDebt = asyncHandler(async (req, res) => {
    const group = await requireGroupMember(req.params.id, req.user._id);
    const { from, to, amount, description } = req.body;

    const memberSet = new Set(group.members.map((m) => String(m._id)));
    if (!memberSet.has(String(from)) || !memberSet.has(String(to))) {
        throw new ApiError(400, "Both users must be members of the group");
    }

    const settlement = await GroupExpense.create({
        group: group._id,
        paidBy: from,
        amount,
        description: description || "Settlement",
        splitType: "exact",
        splits: [{ user: to, amount }],
        isSettlement: true,
        date: new Date(),
    });

    const populated = await GroupExpense.findById(settlement._id)
        .populate("paidBy", "name email")
        .populate("splits.user", "name email");

    return res.status(201).json(
        new ApiResponse(201, populated, "Settlement recorded successfully")
    );
});

export {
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
};
