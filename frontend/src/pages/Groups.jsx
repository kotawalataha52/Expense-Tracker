import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import API from "../api/axiosInstance";
import AppNav from "../components/AppNav";
import styles from "./Groups.module.css";

export default function Groups() {
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [groupName, setGroupName] = useState("");
    const [memberEmails, setMemberEmails] = useState("");
    const [inviteCode, setInviteCode] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const fetchGroups = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const res = await API.get("/groups");
            setGroups(res.data.data || []);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to load groups.");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.resolve().then(() => {
            if (active) fetchGroups();
        });
        return () => { active = false; };
    }, [fetchGroups]);

    const handleCreate = async (e) => {
        e.preventDefault();
        if (!groupName.trim()) return;
        setSubmitting(true);
        setError("");
        try {
            const emails = memberEmails
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean);
            await API.post("/groups", {
                name: groupName.trim(),
                memberEmails: emails.length > 0 ? emails : undefined,
            });
            setGroupName("");
            setMemberEmails("");
            fetchGroups();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to create group.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleJoin = async (e) => {
        e.preventDefault();
        if (!inviteCode.trim()) return;
        setSubmitting(true);
        setError("");
        try {
            await API.post("/groups/join", { inviteCode: inviteCode.trim() });
            setInviteCode("");
            fetchGroups();
        } catch (err) {
            setError(err.response?.data?.message || "Failed to join group.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className={styles.page}>
            <AppNav subtitle="Split expenses and simplify group debts" />

            <main className={styles.main}>
                <div className={styles.topBar}>
                    <div>
                        <h1 className={styles.title}>Expense Groups</h1>
                        <p className={styles.subtitle}>Create a group or join one with an invite code</p>
                    </div>
                </div>

                {error && <p className={styles.errorBanner}>{error}</p>}

                <div className={styles.formsRow}>
                    <form onSubmit={handleCreate} className={styles.cardForm}>
                        <h2 className={styles.cardTitle}>Create New Group</h2>
                        <input
                            type="text"
                            placeholder="Group name (e.g. Goa Trip)"
                            value={groupName}
                            onChange={(e) => setGroupName(e.target.value)}
                            className={styles.input}
                            required
                        />
                        <input
                            type="text"
                            placeholder="Member emails, comma-separated (optional)"
                            value={memberEmails}
                            onChange={(e) => setMemberEmails(e.target.value)}
                            className={styles.input}
                        />
                        <button type="submit" disabled={submitting} className={styles.primaryBtn}>
                            Create Group
                        </button>
                    </form>

                    <form onSubmit={handleJoin} className={styles.cardForm}>
                        <h2 className={styles.cardTitle}>Join with Invite Code</h2>
                        <input
                            type="text"
                            placeholder="Enter invite code (e.g. A1B2C3D4)"
                            value={inviteCode}
                            onChange={(e) => setInviteCode(e.target.value)}
                            className={styles.input}
                            required
                        />
                        <button type="submit" disabled={submitting} className={styles.secondaryBtn}>
                            Join Group
                        </button>
                    </form>
                </div>

                {loading ? (
                    <div className={styles.emptyCard}>Loading groups…</div>
                ) : groups.length === 0 ? (
                    <div className={styles.emptyCard}>
                        <p>No groups yet</p>
                        <span>Create your first group above or join an existing one with an invite code.</span>
                    </div>
                ) : (
                    <div className={styles.groupGrid}>
                        {groups.map((g) => (
                            <Link key={g._id} to={`/groups/${g._id}`} className={styles.groupCard}>
                                <div className={styles.groupTop}>
                                    <h3 className={styles.groupName}>{g.name}</h3>
                                    <span className={styles.codeBadge}>{g.inviteCode}</span>
                                </div>
                                <p className={styles.memberCount}>
                                    {g.members?.length || 0} member{g.members?.length === 1 ? "" : "s"}
                                </p>
                                <div className={styles.memberPills}>
                                    {(g.members || []).slice(0, 4).map((m) => (
                                        <span key={m._id} className={styles.memberPill}>{m.name}</span>
                                    ))}
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}
