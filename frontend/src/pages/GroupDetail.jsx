import { useState, useEffect, useCallback } from "react";
import { useParams, Link } from "react-router-dom";
import API from "../api/axiosInstance";
import { useAuth } from "../context/AuthContext";
import AppNav from "../components/AppNav";
import GroupExpenseModal from "../components/GroupExpenseModal";
import ConfirmDialog from "../components/ConfirmDialog";
import styles from "./Groups.module.css";

function fmtPaise(paise) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format((paise || 0) / 100);
}

export default function GroupDetail() {
    const { id } = useParams();
    const { user } = useAuth();

    const [group, setGroup] = useState(null);
    const [expenses, setExpenses] = useState([]);
    const [balances, setBalances] = useState([]);
    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [memberEmail, setMemberEmail] = useState("");
    const [addingMember, setAddingMember] = useState(false);

    const [showModal, setShowModal] = useState(false);
    const [editData, setEditData] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const fetchDetail = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [detailRes, balRes] = await Promise.all([
                API.get(`/groups/${id}`),
                API.get(`/groups/${id}/balances`),
            ]);
            setGroup(detailRes.data.data.group);
            setExpenses(detailRes.data.data.expenses || []);
            setBalances(balRes.data.data.balances || []);
            setPayments(balRes.data.data.simplifiedPayments || []);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to load group details.");
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        let active = true;
        Promise.resolve().then(() => {
            if (active) fetchDetail();
        });
        return () => { active = false; };
    }, [fetchDetail]);

    const handleAddMember = async (e) => {
        e.preventDefault();
        if (!memberEmail.trim()) return;
        setAddingMember(true);
        setError("");
        try {
            await API.post(`/groups/${id}/members`, { email: memberEmail.trim() });
            setMemberEmail("");
            fetchDetail();
        } catch (err) {
            setError(err.response?.data?.message || "Could not add member.");
        } finally {
            setAddingMember(false);
        }
    };

    const handleSettle = async (payment) => {
        setError("");
        try {
            await API.post(`/groups/${id}/settle`, {
                from: payment.from._id,
                to: payment.to._id,
                amount: payment.amount,
                description: `${payment.from.name} settled with ${payment.to.name}`,
            });
            fetchDetail();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to record settlement.");
        }
    };

    const handleDeleteExpense = async () => {
        if (!deleteTarget) return;
        try {
            await API.delete(`/groups/${id}/expenses/${deleteTarget._id}`);
            setDeleteTarget(null);
            fetchDetail();
        } catch {
            setDeleteTarget(null);
        }
    };

    return (
        <div className={styles.page}>
            {showModal && group && (
                <GroupExpenseModal
                    group={group}
                    currentUserId={user?._id}
                    editData={editData}
                    onClose={() => setShowModal(false)}
                    onSaved={fetchDetail}
                />
            )}
            {deleteTarget && (
                <ConfirmDialog
                    message={`Delete expense "${deleteTarget.description}"?`}
                    onConfirm={handleDeleteExpense}
                    onCancel={() => setDeleteTarget(null)}
                />
            )}

            <AppNav subtitle="Group balances, simplified settlements & shared expenses" />

            <main className={styles.main}>
                <Link to="/groups" className={styles.backLink}>← All Groups</Link>

                {error && <p className={styles.errorBanner}>{error}</p>}

                {loading ? (
                    <div className={styles.emptyCard}>Loading group…</div>
                ) : !group ? (
                    <div className={styles.emptyCard}>Group not found.</div>
                ) : (
                    <>
                        <div className={styles.detailHeader}>
                            <div>
                                <div className={styles.titleRow}>
                                    <h1 className={styles.title}>{group.name}</h1>
                                    <span className={styles.codeBadge}>Invite: {group.inviteCode}</span>
                                </div>
                                <div className={styles.memberPills} style={{ marginTop: 8 }}>
                                    {group.members.map((m) => (
                                        <span key={m._id} className={styles.memberPill}>
                                            {m.name} ({m.email})
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <button
                                className={styles.primaryBtn}
                                onClick={() => { setEditData(null); setShowModal(true); }}
                            >
                                + Add Expense
                            </button>
                        </div>

                        <form onSubmit={handleAddMember} className={styles.inlineMemberForm}>
                            <input
                                type="email"
                                placeholder="Add member by registered email…"
                                value={memberEmail}
                                onChange={(e) => setMemberEmail(e.target.value)}
                                className={styles.input}
                                required
                            />
                            <button type="submit" disabled={addingMember} className={styles.secondaryBtn}>
                                {addingMember ? "Adding…" : "Add Member"}
                            </button>
                        </form>

                        <div className={styles.splitPanels}>
                            <section className={styles.panel}>
                                <h2 className={styles.cardTitle}>Net Balances</h2>
                                <div className={styles.balanceList}>
                                    {balances.map((b) => (
                                        <div key={b.user._id} className={styles.balanceRow}>
                                            <span>{b.user.name}</span>
                                            <span
                                                className={
                                                    b.netBalance > 0
                                                        ? styles.posAmt
                                                        : b.netBalance < 0
                                                            ? styles.negAmt
                                                            : styles.zeroAmt
                                                }
                                            >
                                                {b.netBalance > 0
                                                    ? `gets back ${fmtPaise(b.netBalance)}`
                                                    : b.netBalance < 0
                                                        ? `owes ${fmtPaise(Math.abs(b.netBalance))}`
                                                        : "settled"}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </section>

                            <section className={styles.panel}>
                                <h2 className={styles.cardTitle}>Settle Up Suggestions</h2>
                                {payments.length === 0 ? (
                                    <p className={styles.settledNote}>Everyone is settled up!</p>
                                ) : (
                                    <div className={styles.balanceList}>
                                        {payments.map((p, idx) => (
                                            <div key={idx} className={styles.settleRow}>
                                                <span>
                                                    <strong>{p.from.name}</strong> pays <strong>{p.to.name}</strong>{" "}
                                                    <strong className={styles.posAmt}>{fmtPaise(p.amount)}</strong>
                                                </span>
                                                <button
                                                    className={styles.settleBtn}
                                                    onClick={() => handleSettle(p)}
                                                >
                                                    Settle
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </div>

                        <section className={styles.panel}>
                            <h2 className={styles.cardTitle}>Expenses ({expenses.length})</h2>
                            {expenses.length === 0 ? (
                                <p className={styles.settledNote}>No group expenses recorded yet.</p>
                            ) : (
                                <div className={styles.expenseList}>
                                    {expenses.map((exp) => (
                                        <div key={exp._id} className={styles.expenseItem}>
                                            <div>
                                                <div className={styles.expTitleRow}>
                                                    <span className={styles.expDesc}>{exp.description}</span>
                                                    {exp.isSettlement ? (
                                                        <span className={styles.settlementTag}>Settlement</span>
                                                    ) : (
                                                        <span className={styles.splitTag}>{exp.splitType}</span>
                                                    )}
                                                </div>
                                                <p className={styles.expMeta}>
                                                    Paid by {exp.paidBy?.name || "Member"} ·{" "}
                                                    {new Date(exp.date).toLocaleDateString("en-IN")}
                                                </p>
                                            </div>

                                            <div className={styles.expRight}>
                                                <span className={styles.expAmt}>{fmtPaise(exp.amount)}</span>
                                                <div className={styles.expActions}>
                                                    {!exp.isSettlement && (
                                                        <button
                                                            className={styles.smallBtn}
                                                            onClick={() => { setEditData(exp); setShowModal(true); }}
                                                        >
                                                            Edit
                                                        </button>
                                                    )}
                                                    <button
                                                        className={`${styles.smallBtn} ${styles.delSmallBtn}`}
                                                        onClick={() => setDeleteTarget(exp)}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </>
                )}
            </main>
        </div>
    );
}
