import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import API from "../api/axiosInstance";
import AppNav from "../components/AppNav";
import styles from "./Import.module.css";

const FALLBACK_CATEGORIES = [
    "Dining Out", "Transport", "Shopping", "Utilities", "Groceries",
    "Entertainment", "Rent", "Miscellaneous", "Salary", "Freelance",
    "Investments", "Others", "Uncategorized",
];

function fmt(amount) {
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2,
    }).format(amount || 0);
}

export default function Import() {
    const fileInputRef = useRef(null);
    const [dragActive, setDragActive] = useState(false);
    const [categories, setCategories] = useState(FALLBACK_CATEGORIES);
    const [previewMeta, setPreviewMeta] = useState(null);
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [confirming, setConfirming] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);

    useEffect(() => {
        API.get("/categories")
            .then((res) => {
                const raw = res.data.data;
                const list = Array.isArray(raw) ? raw : raw?.data ?? [];
                const names = [...new Set([...list.map((c) => c.name), "Uncategorized"])];
                if (names.length > 0) setCategories(names);
            })
            .catch(() => {});
    }, []);

    const uploadCsv = async (file) => {
        if (!file) return;
        setError("");
        setResult(null);
        setLoading(true);
        try {
            const formData = new FormData();
            formData.append("file", file);
            const res = await API.post("/import/preview", formData, {
                headers: { "Content-Type": "multipart/form-data" },
            });
            const data = res.data.data;
            setPreviewMeta({
                fileName: file.name,
                detectedFormat: data.detectedFormat,
                totalParsed: data.totalParsed,
                skippedInvalid: data.skippedInvalid,
            });
            setRows(
                (data.rows || []).map((r) => ({
                    ...r,
                    category: r.suggestedCategory || "Uncategorized",
                    selected: true,
                }))
            );
        } catch (err) {
            setError(err.response?.data?.message || "Failed to parse CSV file.");
            setRows([]);
            setPreviewMeta(null);
        } finally {
            setLoading(false);
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragActive(false);
        const file = e.dataTransfer?.files?.[0];
        if (file) uploadCsv(file);
    };

    const toggleRow = (idx) => {
        setRows((prev) =>
            prev.map((r, i) => (i === idx ? { ...r, selected: !r.selected } : r))
        );
    };

    const updateCategory = (idx, category) => {
        setRows((prev) =>
            prev.map((r, i) => (i === idx ? { ...r, category } : r))
        );
    };

    const selectedRows = rows.filter((r) => r.selected);

    const handleConfirm = async () => {
        if (selectedRows.length === 0) return;
        setConfirming(true);
        setError("");
        try {
            const payload = {
                rows: selectedRows.map((r) => ({
                    date: r.date,
                    description: r.description,
                    amount: r.amount,
                    type: r.type,
                    category: r.category,
                    suggestedCategory: r.suggestedCategory,
                    merchantKey: r.merchantKey,
                })),
            };
            const res = await API.post("/import/confirm", payload);
            setResult(res.data.data);
            setRows([]);
            setPreviewMeta(null);
        } catch (err) {
            setError(err.response?.data?.message || "Failed to confirm import.");
        } finally {
            setConfirming(false);
        }
    };

    return (
        <div className={styles.page}>
            <AppNav subtitle="Import bank or UPI CSV statements with smart auto-categorization" />

            <main className={styles.main}>
                <div className={styles.topBar}>
                    <div>
                        <h1 className={styles.title}>Import Bank / UPI Statement</h1>
                        <p className={styles.subtitle}>
                            Upload a .csv file (max 2 MB) to preview, edit categories, and import without duplicates.
                        </p>
                    </div>
                    <a href="/sample_statement.csv" download="sample_statement.csv" className={styles.sampleLink}>
                        Download sample CSV
                    </a>
                </div>

                {error && <div className={styles.errorBanner} role="alert">{error}</div>}

                {result && (
                    <div className={styles.successBanner} role="status">
                        <div>
                            <strong>Import complete!</strong> Inserted <strong>{result.inserted}</strong> transaction(s), skipped{" "}
                            <strong>{result.skippedDuplicates}</strong> duplicate(s).
                        </div>
                        <Link to="/dashboard" className={styles.dashLink}>View Dashboard →</Link>
                    </div>
                )}

                <div
                    className={`${styles.dropZone} ${dragActive ? styles.dropActive : ""}`}
                    onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,text/csv"
                        className={styles.hiddenInput}
                        onChange={(e) => uploadCsv(e.target.files?.[0])}
                    />
                    <p className={styles.dropTitle}>
                        {loading ? "Parsing CSV…" : "Drag & drop your CSV statement here, or click to browse"}
                    </p>
                    <span className={styles.dropHint}>
                        Supports separate Debit/Credit columns or single signed Amount column · DD/MM/YYYY, DD-MM-YY, YYYY-MM-DD
                    </span>
                </div>

                {rows.length > 0 && (
                    <section className={styles.previewCard}>
                        <div className={styles.previewHeader}>
                            <div>
                                <h2 className={styles.previewTitle}>
                                    Preview: {previewMeta?.fileName}
                                </h2>
                                <p className={styles.previewSub}>
                                    {selectedRows.length} of {rows.length} selected · Format:{" "}
                                    {previewMeta?.detectedFormat === "separate_debit_credit"
                                        ? "Debit / Credit"
                                        : "Signed Amount"}
                                </p>
                            </div>
                            <button
                                className={styles.confirmBtn}
                                disabled={confirming || selectedRows.length === 0}
                                onClick={handleConfirm}
                            >
                                {confirming ? "Importing…" : `Confirm Import (${selectedRows.length})`}
                            </button>
                        </div>

                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th>Include</th>
                                        <th>Date</th>
                                        <th>Description</th>
                                        <th>Type</th>
                                        <th>Amount</th>
                                        <th>Category</th>
                                        <th>Rule</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row, idx) => (
                                        <tr key={idx} className={!row.selected ? styles.rowSkipped : ""}>
                                            <td>
                                                <input
                                                    type="checkbox"
                                                    checked={row.selected}
                                                    onChange={() => toggleRow(idx)}
                                                    aria-label={`Include row ${idx + 1}`}
                                                />
                                            </td>
                                            <td className={styles.mono}>{row.date}</td>
                                            <td className={styles.descCell} title={row.description}>
                                                {row.description}
                                            </td>
                                            <td>
                                                <span className={row.type === "income" ? styles.incTag : styles.expTag}>
                                                    {row.type}
                                                </span>
                                            </td>
                                            <td className={row.type === "income" ? styles.incAmt : styles.expAmt}>
                                                {fmt(row.amount)}
                                            </td>
                                            <td>
                                                <select
                                                    value={row.category}
                                                    onChange={(e) => updateCategory(idx, e.target.value)}
                                                    className={styles.catSelect}
                                                >
                                                    {[...new Set([row.category, ...categories])].map((c) => (
                                                        <option key={c} value={c}>{c}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <span className={styles.sourceBadge}>
                                                    {row.category !== row.suggestedCategory ? "edited" : row.categorySource}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                )}
            </main>
        </div>
    );
}
