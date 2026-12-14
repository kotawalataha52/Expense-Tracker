/**
 * Max-heap specialized for { user, amount } entries where higher amount has higher priority,
 * breaking ties deterministically by user ID ascending.
 */
class MaxHeap {
    constructor() {
        this.items = [];
    }

    get size() {
        return this.items.length;
    }

    push(item) {
        this.items.push(item);
        this.#bubbleUp(this.items.length - 1);
    }

    pop() {
        if (this.items.length === 0) return null;
        const top = this.items[0];
        const last = this.items.pop();
        if (this.items.length > 0) {
            this.items[0] = last;
            this.#sinkDown(0);
        }
        return top;
    }

    #compare(a, b) {
        if (a.amount !== b.amount) return a.amount - b.amount;
        return b.user.localeCompare(a.user);
    }

    #bubbleUp(idx) {
        while (idx > 0) {
            const parent = Math.floor((idx - 1) / 2);
            if (this.#compare(this.items[idx], this.items[parent]) <= 0) break;
            [this.items[idx], this.items[parent]] = [this.items[parent], this.items[idx]];
            idx = parent;
        }
    }

    #sinkDown(idx) {
        const len = this.items.length;
        while (true) {
            const left = 2 * idx + 1;
            const right = 2 * idx + 2;
            let largest = idx;
            if (left < len && this.#compare(this.items[left], this.items[largest]) > 0) largest = left;
            if (right < len && this.#compare(this.items[right], this.items[largest]) > 0) largest = right;
            if (largest === idx) break;
            [this.items[idx], this.items[largest]] = [this.items[largest], this.items[idx]];
            idx = largest;
        }
    }
}

/**
 * Computes integer paise splits deterministically from splitType ("equal" | "exact" | "percentage").
 * Throws an Error if inputs are invalid or totals don't match.
 */
export function computeSplits({ amountPaise, splitType, participants = [], splits = [] }) {
    if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
        throw new Error("Amount must be a positive integer in paise");
    }

    if (splitType === "equal") {
        const uniqueUsers = [...new Set(
            (splits.length > 0 ? splits.map((s) => String(s.user)) : participants.map(String))
        )].sort();

        if (uniqueUsers.length === 0) {
            throw new Error("At least one participant is required for equal split");
        }

        const base = Math.floor(amountPaise / uniqueUsers.length);
        const remainder = amountPaise % uniqueUsers.length;

        return uniqueUsers.map((user, idx) => ({
            user,
            amount: base + (idx < remainder ? 1 : 0),
        }));
    }

    if (splitType === "exact") {
        if (!Array.isArray(splits) || splits.length === 0) {
            throw new Error("Splits are required for exact split");
        }
        const normalized = splits.map((s) => ({
            user: String(s.user),
            amount: Number(s.amount),
        }));
        for (const s of normalized) {
            if (!Number.isInteger(s.amount) || s.amount < 0) {
                throw new Error("Exact split amounts must be non-negative integers in paise");
            }
        }
        const sum = normalized.reduce((acc, s) => acc + s.amount, 0);
        if (sum !== amountPaise) {
            throw new Error(`Exact splits sum (${sum}) must equal expense amount (${amountPaise})`);
        }
        return normalized;
    }

    if (splitType === "percentage") {
        if (!Array.isArray(splits) || splits.length === 0) {
            throw new Error("Splits are required for percentage split");
        }
        const totalPct = splits.reduce((acc, s) => acc + Number(s.percentage ?? s.amount ?? 0), 0);
        if (Math.abs(totalPct - 100) > 0.01) {
            throw new Error("Percentages must sum to 100");
        }

        // Deterministic largest-remainder (Hamilton) allocation in paise
        const sorted = [...splits]
            .map((s) => {
                const pct = Number(s.percentage ?? s.amount ?? 0);
                if (pct < 0) throw new Error("Percentage cannot be negative");
                const exact = (amountPaise * pct) / 100;
                const floorAmt = Math.floor(exact);
                return {
                    user: String(s.user),
                    amount: floorAmt,
                    frac: exact - floorAmt,
                };
            })
            .sort((a, b) => a.user.localeCompare(b.user));

        let remaining = amountPaise - sorted.reduce((acc, s) => acc + s.amount, 0);
        const byRemainder = [...sorted].sort((a, b) => {
            if (Math.abs(b.frac - a.frac) > 1e-9) return b.frac - a.frac;
            return a.user.localeCompare(b.user);
        });

        for (let i = 0; i < remaining; i++) {
            byRemainder[i % byRemainder.length].amount += 1;
        }

        return sorted.map(({ user, amount }) => ({ user, amount }));
    }

    throw new Error(`Unsupported splitType: ${splitType}`);
}

/**
 * Computes net balance (in integer paise) per member from group expenses
 * and greedily matches largest creditor with largest debtor using max-heaps
 * to produce the minimum number of settlement transfers.
 *
 * Positive net balance = owed money (creditor).
 * Negative net balance = owes money (debtor).
 */
export function simplifyDebts(expenses = [], memberIds = []) {
    const netBalances = {};

    for (const id of memberIds) {
        netBalances[String(id)] = 0;
    }

    for (const exp of expenses) {
        const payer = String(exp.paidBy?._id ?? exp.paidBy);
        const total = Number(exp.amount);
        netBalances[payer] = (netBalances[payer] || 0) + total;

        for (const split of exp.splits || []) {
            const participant = String(split.user?._id ?? split.user);
            netBalances[participant] = (netBalances[participant] || 0) - Number(split.amount);
        }
    }

    const creditors = new MaxHeap();
    const debtors = new MaxHeap();

    for (const [user, balance] of Object.entries(netBalances)) {
        if (balance > 0) {
            creditors.push({ user, amount: balance });
        } else if (balance < 0) {
            debtors.push({ user, amount: -balance });
        }
    }

    const transfers = [];
    while (creditors.size > 0 && debtors.size > 0) {
        const creditor = creditors.pop();
        const debtor = debtors.pop();
        const settled = Math.min(creditor.amount, debtor.amount);

        transfers.push({
            from: debtor.user,
            to: creditor.user,
            amount: settled,
        });

        if (creditor.amount > settled) {
            creditors.push({ user: creditor.user, amount: creditor.amount - settled });
        }
        if (debtor.amount > settled) {
            debtors.push({ user: debtor.user, amount: debtor.amount - settled });
        }
    }

    return { netBalances, transfers };
}
