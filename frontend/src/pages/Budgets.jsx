import { useState, useEffect, useCallback } from "react";
import API from "../api/axiosInstance";
import AppNav from "../components/AppNav";
import BudgetModal from "../components/BudgetModal";
import ConfirmDialog from "../components/ConfirmDialog";
import MonthPicker from "../components/MonthPicker";
import styles from "./Budgets.module.css";

function fmt(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
    }).format(amount || 0);
}

export default function Budgets() {
    const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
    const [summary, setSummary] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [showModal, setShowModal] = useState(false);
    const [editData, setEditData] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const fetchBudgets = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/budgets/summary", { params: { month } });
            setSummary(res.data.data);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to load budget summary.");
        } finally {
            setLoading(false);
        }
    }, [month]);

    useEffect(() => {
        let active = true;
        Promise.resolve().then(() => {
            if (active) fetchBudgets();
        });
        return () => { active = false; };
    }, [fetchBudgets]);

    const handleDelete = async () => {
        if (!deleteTarget) return;
        try {
            await API.delete(`/budgets/${deleteTarget._id}`);
            setDeleteTarget(null);
            fetchBudgets();
        } catch {
            setDeleteTarget(null);
        }
    };

    return (
        <div className={styles.page}>
            {showModal && (
                <BudgetModal
                    onClose={() => setShowModal(false)}
                    onSaved={fetchBudgets}
                    editData={editData}
                    defaultMonth={month}
                />
            )}
            {deleteTarget && (
                <ConfirmDialog
                    message={`Delete budget for "${deleteTarget.categoryName}" (${deleteTarget.month})?`}
                    onConfirm={handleDelete}
                    onCancel={() => setDeleteTarget(null)}
                />
            )}

            <AppNav subtitle="Monthly budgets & month-end spending forecasts" />

            <main className={styles.main}>
                <div className={styles.topBar}>
                    <div>
                        <h1 className={styles.title}>Budgets &amp; Forecast</h1>
                        <p className={styles.subtitle}>Track category limits and projected month-end spending</p>
                    </div>
                    <div className={styles.controls}>
                        <div style={{ minWidth: 210 }}>
                            <MonthPicker
                                value={month}
                                onChange={(val) => val && setMonth(val)}
                                allowAllTime={false}
                            />
                        </div>
                        <button
                            className={styles.primaryBtn}
                            onClick={() => { setEditData(null); setShowModal(true); }}
                        >
                            + Set Budget
                        </button>
                    </div>
                </div>

                {error && <p className={styles.errorText}>{error}</p>}

                {loading ? (
                    <div className={styles.loading}>Loading budgets…</div>
                ) : (
                    <>
                        {summary && (
                            <section className={styles.overallCard}>
                                <div className={styles.overallTop}>
                                    <div>
                                        <span className={styles.label}>Overall Budget ({summary.month})</span>
                                        <h2 className={styles.overallNumbers}>
                                            {fmt(summary.overall.spent)} <span>/ {fmt(summary.overall.limit)}</span>
                                        </h2>
                                    </div>
                                    <div className={styles.badges}>
                                        <span className={`${styles.statusBadge} ${styles[`badge-${summary.overall.status}`]}`}>
                                            {summary.overall.percentUsed}% used
                                        </span>
                                        {summary.overall.projectedToOverspend && (
                                            <span className={styles.overspendBadge}>
                                                Projected to overspend
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className={styles.progressTrack}>
                                    <div
                                        className={`${styles.progressFill} ${styles[`fill-${summary.overall.status}`]}`}
                                        style={{ width: `${Math.min(100, summary.overall.percentUsed)}%` }}
                                    />
                                </div>

                                <div className={styles.overallMeta}>
                                    <span>Remaining: <strong>{fmt(summary.overall.remaining)}</strong></span>
                                    <span>
                                        {summary.isPastMonth
                                            ? `Actual month-end: ${fmt(summary.overall.projectedMonthEnd)}`
                                            : `Projected month-end: ${fmt(summary.overall.projectedMonthEnd)}`}
                                    </span>
                                    <span>
                                        Day {summary.daysElapsed} of {summary.daysInMonth}
                                    </span>
                                </div>
                            </section>
                        )}

                        {!summary?.categories?.length ? (
                            <div className={styles.emptyCard}>
                                <p>No budgets set for {month}.</p>
                                <span>Click &ldquo;+ Set Budget&rdquo; to assign spending limits to your expense categories.</span>
                            </div>
                        ) : (
                            <div className={styles.grid}>
                                {summary.categories.map((b) => (
                                    <article key={b._id} className={styles.card}>
                                        <div className={styles.cardHeader}>
                                            <div>
                                                <h3 className={styles.catName}>{b.categoryName}</h3>
                                                <p className={styles.catNumbers}>
                                                    {fmt(b.spent)} of {fmt(b.limit)}
                                                </p>
                                            </div>
                                            <div className={styles.cardActions}>
                                                <button
                                                    className={styles.iconBtn}
                                                    onClick={() => { setEditData(b); setShowModal(true); }}
                                                >
                                                    Edit
                                                </button>
                                                <button
                                                    className={`${styles.iconBtn} ${styles.delBtn}`}
                                                    onClick={() => setDeleteTarget(b)}
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        </div>

                                        <div className={styles.progressTrack}>
                                            <div
                                                className={`${styles.progressFill} ${styles[`fill-${b.status}`]}`}
                                                style={{ width: `${Math.min(100, b.percentUsed)}%` }}
                                            />
                                        </div>

                                        <div className={styles.cardFooter}>
                                            <span className={`${styles.statusBadge} ${styles[`badge-${b.status}`]}`}>
                                                {b.status === "exceeded"
                                                    ? `Exceeded (${b.percentUsed}%)`
                                                    : b.status === "warning"
                                                        ? `Warning (${b.percentUsed}%)`
                                                        : `On track (${b.percentUsed}%)`}
                                            </span>

                                            <span className={styles.remainingText}>
                                                {b.remaining >= 0
                                                    ? `${fmt(b.remaining)} left`
                                                    : `${fmt(Math.abs(b.remaining))} over`}
                                            </span>
                                        </div>

                                        <div className={styles.forecastRow}>
                                            <span>
                                                {summary.isPastMonth ? "Final" : "Forecast"}: <strong>{fmt(b.projectedMonthEnd)}</strong>
                                            </span>
                                            {b.projectedToOverspend && (
                                                <span className={styles.overspendBadge}>Projected to overspend</span>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </main>
        </div>
    );
}
