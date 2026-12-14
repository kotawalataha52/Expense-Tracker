import { useState } from "react";
import API from "../api/axiosInstance";
import modalStyles from "../components/TransactionModal.module.css";

export default function GroupExpenseModal({ group, currentUserId, editData, onClose, onSaved }) {
    const isEdit = !!editData;
    const members = group?.members || [];

    const [description, setDescription] = useState(editData?.description || "");
    const [amountRupees, setAmountRupees] = useState(
        editData ? String(editData.amount / 100) : ""
    );
    const [paidBy, setPaidBy] = useState(
        editData?.paidBy?._id || editData?.paidBy || currentUserId || members[0]?._id || ""
    );
    const [splitType, setSplitType] = useState(editData?.splitType || "equal");

    const [equalSelected, setEqualSelected] = useState(() => {
        if (editData?.splits?.length) {
            return new Set(editData.splits.map((s) => String(s.user?._id || s.user)));
        }
        return new Set(members.map((m) => String(m._id)));
    });

    const [exactMap, setExactMap] = useState(() => {
        const map = {};
        members.forEach((m) => {
            const existing = editData?.splits?.find(
                (s) => String(s.user?._id || s.user) === String(m._id)
            );
            map[m._id] = existing ? String(existing.amount / 100) : "0";
        });
        return map;
    });

    const [pctMap, setPctMap] = useState(() => {
        const map = {};
        const total = editData?.amount || 0;
        const evenPct = members.length > 0 ? (100 / members.length).toFixed(2) : "0";
        members.forEach((m) => {
            const existing = editData?.splits?.find(
                (s) => String(s.user?._id || s.user) === String(m._id)
            );
            if (existing && total > 0) {
                map[m._id] = ((existing.amount / total) * 100).toFixed(2);
            } else {
                map[m._id] = editData ? "0" : evenPct;
            }
        });
        return map;
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const totalPaise = Math.round((Number(amountRupees) || 0) * 100);
    const exactSumPaise = members.reduce(
        (acc, m) => acc + Math.round((Number(exactMap[m._id]) || 0) * 100),
        0
    );
    const pctSum = members.reduce((acc, m) => acc + (Number(pctMap[m._id]) || 0), 0);

    const toggleEqualMember = (id) => {
        setEqualSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!description.trim() || totalPaise <= 0) {
            setError("Description and a positive amount are required.");
            return;
        }

        let splits = [];
        if (splitType === "equal") {
            if (equalSelected.size === 0) {
                setError("Select at least one member to split equally.");
                return;
            }
            splits = [...equalSelected].map((user) => ({ user }));
        } else if (splitType === "exact") {
            if (exactSumPaise !== totalPaise) {
                setError(
                    `Exact splits (₹${(exactSumPaise / 100).toFixed(2)}) must equal ₹${(totalPaise / 100).toFixed(2)}.`
                );
                return;
            }
            splits = members.map((m) => ({
                user: m._id,
                amount: Math.round((Number(exactMap[m._id]) || 0) * 100),
            }));
        } else if (splitType === "percentage") {
            if (Math.abs(pctSum - 100) > 0.05) {
                setError(`Percentages (${pctSum.toFixed(2)}%) must sum to 100%.`);
                return;
            }
            splits = members.map((m) => ({
                user: m._id,
                percentage: Number(pctMap[m._id]) || 0,
            }));
        }

        setLoading(true);
        setError("");
        try {
            const payload = {
                description: description.trim(),
                amount: totalPaise,
                paidBy,
                splitType,
                splits,
            };
            if (isEdit) {
                await API.put(`/groups/${group._id}/expenses/${editData._id}`, payload);
            } else {
                await API.post(`/groups/${group._id}/expenses`, payload);
            }
            onSaved();
            onClose();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to save group expense.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            className={modalStyles.backdrop}
            onClick={(e) => e.target === e.currentTarget && onClose()}
            role="dialog"
            aria-modal="true"
            aria-label={isEdit ? "Edit group expense" : "Add group expense"}
        >
            <div className={modalStyles.modal} style={{ maxWidth: 480, maxHeight: "90vh", overflowY: "auto" }}>
                <div className={modalStyles.modalHeader}>
                    <h2 className={modalStyles.modalTitle}>
                        {isEdit ? "Edit Group Expense" : "Add Group Expense"}
                    </h2>
                    <button className={modalStyles.closeBtn} onClick={onClose} aria-label="Close">×</button>
                </div>

                <form onSubmit={handleSubmit} className={modalStyles.form} noValidate>
                    {error && <p className={modalStyles.error}>{error}</p>}

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="ge-desc" className={modalStyles.label}>Description</label>
                        <input
                            id="ge-desc"
                            type="text"
                            placeholder="e.g. Dinner at Toit"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            className={modalStyles.input}
                            required
                        />
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="ge-amount" className={modalStyles.label}>Amount (₹)</label>
                        <input
                            id="ge-amount"
                            type="number"
                            min="0.01"
                            step="0.01"
                            placeholder="0.00"
                            value={amountRupees}
                            onChange={(e) => setAmountRupees(e.target.value)}
                            className={modalStyles.input}
                            required
                        />
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="ge-paidby" className={modalStyles.label}>Paid By</label>
                        <select
                            id="ge-paidby"
                            value={paidBy}
                            onChange={(e) => setPaidBy(e.target.value)}
                            className={modalStyles.select}
                        >
                            {members.map((m) => (
                                <option key={m._id} value={m._id}>{m.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label className={modalStyles.label}>Split Type</label>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                            {["equal", "exact", "percentage"].map((st) => (
                                <button
                                    key={st}
                                    type="button"
                                    className={`${modalStyles.typeBtn} ${splitType === st ? modalStyles.incomeActive : ""}`}
                                    onClick={() => setSplitType(st)}
                                    style={{ textTransform: "capitalize" }}
                                >
                                    {st}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label className={modalStyles.label}>
                            {splitType === "equal" && `Split equally (${equalSelected.size} selected)`}
                            {splitType === "exact" &&
                                `Exact amounts (₹${(exactSumPaise / 100).toFixed(2)} / ₹${(totalPaise / 100).toFixed(2)})`}
                            {splitType === "percentage" && `Percentages (${pctSum.toFixed(1)}% / 100%)`}
                        </label>

                        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                            {members.map((m) => (
                                <div
                                    key={m._id}
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "space-between",
                                        gap: 10,
                                        padding: "6px 10px",
                                        borderRadius: 8,
                                        background: "rgba(255,255,255,0.03)",
                                    }}
                                >
                                    <span style={{ fontSize: "0.86rem", color: "#c8d4f0" }}>{m.name}</span>

                                    {splitType === "equal" && (
                                        <input
                                            type="checkbox"
                                            checked={equalSelected.has(String(m._id))}
                                            onChange={() => toggleEqualMember(String(m._id))}
                                        />
                                    )}

                                    {splitType === "exact" && (
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={exactMap[m._id] ?? "0"}
                                            onChange={(e) =>
                                                setExactMap((prev) => ({ ...prev, [m._id]: e.target.value }))
                                            }
                                            className={modalStyles.input}
                                            style={{ width: 110, padding: "6px 10px" }}
                                        />
                                    )}

                                    {splitType === "percentage" && (
                                        <input
                                            type="number"
                                            min="0"
                                            max="100"
                                            step="0.01"
                                            value={pctMap[m._id] ?? "0"}
                                            onChange={(e) =>
                                                setPctMap((prev) => ({ ...prev, [m._id]: e.target.value }))
                                            }
                                            className={modalStyles.input}
                                            style={{ width: 110, padding: "6px 10px" }}
                                        />
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className={modalStyles.actions}>
                        <button type="button" className={modalStyles.cancelBtn} onClick={onClose}>Cancel</button>
                        <button type="submit" disabled={loading} className={modalStyles.submitBtn}>
                            {loading ? "Saving…" : isEdit ? "Update Expense" : "Add Expense"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
