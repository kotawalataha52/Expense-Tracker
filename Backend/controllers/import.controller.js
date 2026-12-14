import { parse } from "csv-parse/sync";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Transaction } from "../models/Transaction.model.js";
import { Category } from "../models/Category.model.js";
import { MerchantRule } from "../models/MerchantRule.model.js";
import { ensureUserCategories } from "./category.controller.js";
import { categorizeDescription, normalizeMerchant } from "../utils/categorizer.js";

function parseFlexibleDate(raw) {
    if (!raw || typeof raw !== "string") return null;
    const val = raw.trim();

    // YYYY-MM-DD
    let m = val.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) {
        const [, y, mo, d] = m;
        return buildValidatedIsoDate(Number(y), Number(mo), Number(d));
    }

    // DD/MM/YYYY or DD-MM-YYYY
    m = val.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {
        const [, d, mo, y] = m;
        return buildValidatedIsoDate(Number(y), Number(mo), Number(d));
    }

    // DD-MM-YY or DD/MM/YY
    m = val.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2})$/);
    if (m) {
        const [, d, mo, yy] = m;
        const year = Number(yy) >= 70 ? 1900 + Number(yy) : 2000 + Number(yy);
        return buildValidatedIsoDate(year, Number(mo), Number(d));
    }

    const fallback = new Date(val);
    if (!Number.isNaN(fallback.getTime())) {
        return fallback.toISOString().slice(0, 10);
    }
    return null;
}

function buildValidatedIsoDate(year, month, day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
        dt.getUTCFullYear() !== year ||
        dt.getUTCMonth() !== month - 1 ||
        dt.getUTCDate() !== day
    ) {
        return null;
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseNumericAmount(val) {
    if (val === undefined || val === null) return 0;
    const cleaned = String(val).replace(/[₹$,\s]/g, "").trim();
    if (!cleaned || cleaned === "-" || cleaned === "NA") return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : 0;
}

function detectColumns(headers) {
    const normalizedHeaders = headers.map((h) => ({
        raw: h,
        norm: h.toLowerCase().replace(/[^a-z0-9]/g, " ").replace(/\s+/g, " ").trim(),
    }));

    const findCol = (patterns) => {
        for (const p of patterns) {
            const exact = normalizedHeaders.find((h) => h.norm === p);
            if (exact) return exact.raw;
        }
        for (const p of patterns) {
            const re = new RegExp(`\\b${p}\\b`);
            const wordMatch = normalizedHeaders.find((h) => re.test(h.norm));
            if (wordMatch) return wordMatch.raw;
        }
        return undefined;
    };

    const dateCol = findCol(["transaction date", "txn date", "value date", "posted date", "date"]);
    const descCol = findCol(["description", "narration", "particulars", "details", "remarks", "memo", "merchant", "note"]);
    const debitCol = findCol(["debit", "withdrawal", "dr", "paid out"]);
    const creditCol = findCol(["credit", "deposit", "cr", "paid in"]);
    const amountCol = findCol(["amount", "txn amount", "transaction amount", "amt"]);
    const typeCol = findCol(["type", "dr cr", "cr dr"]);

    if (!dateCol || !descCol) {
        throw new ApiError(400, "Could not auto-detect Date and Description columns in CSV");
    }

    if (debitCol || creditCol) {
        return { mode: "split", dateCol, descCol, debitCol, creditCol };
    }

    if (amountCol) {
        return { mode: "signed", dateCol, descCol, amountCol, typeCol };
    }

    throw new ApiError(400, "Could not auto-detect Amount or Debit/Credit columns in CSV");
}

const previewImport = asyncHandler(async (req, res) => {
    if (!req.file || !req.file.buffer) {
        throw new ApiError(400, "CSV file is required");
    }

    const csvText = req.file.buffer.toString("utf8");
    let records;
    try {
        records = parse(csvText, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            bom: true,
            relax_column_count: true,
        });
    } catch {
        throw new ApiError(400, "Failed to parse CSV file. Ensure it is valid CSV format.");
    }

    if (!records || records.length === 0) {
        throw new ApiError(400, "CSV file contains no data rows");
    }

    const headers = Object.keys(records[0]);
    const cols = detectColumns(headers);
    const learnedRules = await MerchantRule.find({ user: req.user._id }).lean();

    const rows = [];
    const skippedRows = [];

    records.forEach((rec, index) => {
        const rawDate = rec[cols.dateCol];
        const rawDesc = rec[cols.descCol];
        const isoDate = parseFlexibleDate(rawDate);

        if (!isoDate || !rawDesc || !rawDesc.trim()) {
            skippedRows.push({ rowIndex: index + 1, reason: "Missing or invalid date/description" });
            return;
        }

        let amount = 0;
        let type = "expense";

        if (cols.mode === "split") {
            const debit = cols.debitCol ? Math.abs(parseNumericAmount(rec[cols.debitCol])) : 0;
            const credit = cols.creditCol ? Math.abs(parseNumericAmount(rec[cols.creditCol])) : 0;
            if (debit > 0) {
                amount = debit;
                type = "expense";
            } else if (credit > 0) {
                amount = credit;
                type = "income";
            }
        } else {
            const signed = parseNumericAmount(rec[cols.amountCol]);
            const rawType = cols.typeCol ? String(rec[cols.typeCol] || "").toLowerCase().trim() : "";
            if (rawType === "credit" || rawType === "cr" || rawType === "income") {
                amount = Math.abs(signed);
                type = "income";
            } else if (rawType === "debit" || rawType === "dr" || rawType === "expense") {
                amount = Math.abs(signed);
                type = "expense";
            } else if (signed < 0) {
                amount = Math.abs(signed);
                type = "expense";
            } else if (signed > 0) {
                amount = signed;
                type = "income";
            }
        }

        if (!amount || amount <= 0) {
            skippedRows.push({ rowIndex: index + 1, reason: "Zero or invalid amount" });
            return;
        }

        const { merchantKey, categoryName, source } = categorizeDescription(rawDesc, learnedRules);

        rows.push({
            rowIndex: index + 1,
            date: isoDate,
            description: rawDesc.trim(),
            amount: Math.round(amount * 100) / 100,
            type,
            suggestedCategory: categoryName,
            merchantKey,
            categorySource: source,
        });
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                detectedFormat: cols.mode === "split" ? "separate_debit_credit" : "signed_amount",
                totalParsed: rows.length,
                skippedInvalid: skippedRows.length,
                rows,
            },
            "CSV preview parsed successfully"
        )
    );
});

const confirmImport = asyncHandler(async (req, res) => {
    const { rows } = req.body;

    // Ensure user has categories seeded, then index by lowercase name + type
    const userCategories = await ensureUserCategories(req.user._id);
    const catMap = new Map();
    for (const c of userCategories) {
        catMap.set(`${c.name.toLowerCase()}::${c.type}`, c);
        if (!catMap.has(c.name.toLowerCase())) {
            catMap.set(c.name.toLowerCase(), c);
        }
    }

    async function resolveCategoryId(catName, txType) {
        const clean = catName.trim();
        const keyTyped = `${clean.toLowerCase()}::${txType}`;
        if (catMap.has(keyTyped)) return catMap.get(keyTyped)._id;
        if (catMap.has(clean.toLowerCase())) return catMap.get(clean.toLowerCase())._id;

        const created = await Category.create({
            name: clean,
            type: txType,
            user: req.user._id,
        });
        catMap.set(keyTyped, created);
        catMap.set(clean.toLowerCase(), created);
        return created._id;
    }

    // Upsert learned MerchantRules when user corrected category during review
    const ruleUpserts = [];
    for (const row of rows) {
        const merchantKey = row.merchantKey || normalizeMerchant(row.description);
        if (
            merchantKey &&
            row.suggestedCategory !== undefined &&
            row.category.trim().toLowerCase() !== row.suggestedCategory.trim().toLowerCase()
        ) {
            ruleUpserts.push({
                updateOne: {
                    filter: { user: req.user._id, merchantKey },
                    update: { $set: { category: row.category.trim() } },
                    upsert: true,
                },
            });
        }
    }
    if (ruleUpserts.length > 0) {
        await MerchantRule.bulkWrite(ruleUpserts);
    }

    // Load existing transactions within the submitted date window for duplicate detection
    const parsedDates = rows.map((r) => new Date(r.date));
    const minDate = new Date(Math.min(...parsedDates.map((d) => d.getTime())));
    const maxDate = new Date(Math.max(...parsedDates.map((d) => d.getTime())));
    minDate.setUTCHours(0, 0, 0, 0);
    maxDate.setUTCHours(23, 59, 59, 999);

    const existingTx = await Transaction.find({
        user: req.user._id,
        date: { $gte: minDate, $lte: maxDate },
    }).select("date amount note");

    const buildFingerprint = (dateVal, amountVal, descVal) => {
        const dayStr = new Date(dateVal).toISOString().slice(0, 10);
        const amtStr = Number(amountVal).toFixed(2);
        const normDesc = normalizeMerchant(descVal || "");
        return `${dayStr}|${amtStr}|${normDesc}`;
    };

    const seen = new Set(
        existingTx.map((t) => buildFingerprint(t.date, t.amount, t.note))
    );

    const docsToInsert = [];
    let skippedDuplicates = 0;

    for (const row of rows) {
        const rowDate = new Date(`${row.date.slice(0, 10)}T00:00:00.000Z`);
        const fp = buildFingerprint(rowDate, row.amount, row.description);
        if (seen.has(fp)) {
            skippedDuplicates += 1;
            continue;
        }
        seen.add(fp);

        const categoryId = await resolveCategoryId(row.category, row.type);
        docsToInsert.push({
            user: req.user._id,
            amount: row.amount,
            type: row.type,
            category: categoryId,
            note: row.description,
            date: rowDate,
        });
    }

    let inserted = 0;
    if (docsToInsert.length > 0) {
        const insertedDocs = await Transaction.insertMany(docsToInsert);
        inserted = insertedDocs.length;
    }

    return res.status(201).json(
        new ApiResponse(
            201,
            { inserted, skippedDuplicates },
            "Transactions imported successfully"
        )
    );
});

export { previewImport, confirmImport };
