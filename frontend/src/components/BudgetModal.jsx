import { useState, useEffect } from "react";
import API from "../api/axiosInstance";
import modalStyles from "../components/TransactionModal.module.css";

export default function BudgetModal({ onClose, onSaved, editData, defaultMonth }) {
    const isEdit = !!editData;
    const [categories, setCategories] = useState([]);
    const [form, setForm] = useState({
        category: editData?.categoryId || "",
        month: editData?.month || defaultMonth || new Date().toISOString().slice(0, 7),
        limitAmount: editData?.limit ?? "",
    });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        API.get("/categories")
            .then((res) => {
                const raw = res.data.data;
                const list = Array.isArray(raw) ? raw : raw?.data ?? [];
                setCategories(list.filter((c) => c.type === "expense"));
            })
            .catch(() => setCategories([]));
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!form.category || !form.month || !form.limitAmount) {
            setError("Category, month, and limit amount are required.");
            return;
        }
        setLoading(true);
        setError("");
        try {
            if (isEdit) {
                await API.put(`/budgets/${editData._id}`, {
                    category: form.category,
                    month: form.month,
                    limitAmount: Number(form.limitAmount),
                });
            } else {
                await API.post("/budgets", {
                    category: form.category,
                    month: form.month,
                    limitAmount: Number(form.limitAmount),
                });
            }
            onSaved();
            onClose();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to save budget.");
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
            aria-label={isEdit ? "Edit budget" : "Set budget"}
        >
            <div className={modalStyles.modal}>
                <div className={modalStyles.modalHeader}>
                    <h2 className={modalStyles.modalTitle}>{isEdit ? "Edit Budget" : "Set Category Budget"}</h2>
                    <button className={modalStyles.closeBtn} onClick={onClose} aria-label="Close">×</button>
                </div>

                <form onSubmit={handleSubmit} className={modalStyles.form} noValidate>
                    {error && <p className={modalStyles.error}>{error}</p>}

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="budget-category" className={modalStyles.label}>Expense Category</label>
                        <select
                            id="budget-category"
                            value={form.category}
                            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                            className={modalStyles.select}
                            disabled={isEdit}
                            required
                        >
                            <option value="">Select category</option>
                            {categories.map((c) => (
                                <option key={c._id} value={c._id}>{c.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="budget-month" className={modalStyles.label}>Month</label>
                        <input
                            id="budget-month"
                            type="month"
                            value={form.month}
                            onChange={(e) => setForm((p) => ({ ...p, month: e.target.value }))}
                            className={modalStyles.input}
                            disabled={isEdit}
                            required
                        />
                    </div>

                    <div className={modalStyles.fieldGroup}>
                        <label htmlFor="budget-limit" className={modalStyles.label}>Monthly Limit (₹)</label>
                        <input
                            id="budget-limit"
                            type="number"
                            min="1"
                            step="any"
                            placeholder="5000"
                            value={form.limitAmount}
                            onChange={(e) => setForm((p) => ({ ...p, limitAmount: e.target.value }))}
                            className={modalStyles.input}
                            required
                        />
                    </div>

                    <div className={modalStyles.actions}>
                        <button type="button" className={modalStyles.cancelBtn} onClick={onClose}>Cancel</button>
                        <button type="submit" disabled={loading} className={modalStyles.submitBtn}>
                            {loading ? "Saving…" : isEdit ? "Update Budget" : "Save Budget"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
