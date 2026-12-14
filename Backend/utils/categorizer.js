const BUILTIN_RULES = [
    { category: "Dining Out", type: "expense", keywords: ["ZOMATO", "SWIGGY", "DOMINOS", "MCDONALD", "KFC", "STARBUCKS", "CAFE", "RESTAURANT", "BURGER", "PIZZA", "DINE"] },
    { category: "Transport", type: "expense", keywords: ["UBER", "OLA", "IRCTC", "RAPIDO", "METRO", "PETROL", "FUEL", "SHELL", "INDIGO", "REDBUS", "FASTAG"] },
    { category: "Shopping", type: "expense", keywords: ["AMAZON", "FLIPKART", "MYNTRA", "AJIO", "NYKAA", "MEESHO", "CROMA", "DECATHLON", "RELIANCE DIGITAL"] },
    { category: "Utilities", type: "expense", keywords: ["ELECTRICITY", "JIO", "AIRTEL", "VODAFONE", "BESCOM", "MSEDCL", "TATA POWER", "BROADBAND", "FIBER", "RECHARGE", "WIFI", "GAS BILL", "WATER BILL"] },
    { category: "Groceries", type: "expense", keywords: ["BIGBASKET", "BLINKIT", "ZEPTO", "INSTAMART", "DMART", "GROCERY", "GROCERIES", "SUPERMARKET"] },
    { category: "Entertainment", type: "expense", keywords: ["NETFLIX", "SPOTIFY", "PRIME VIDEO", "HOTSTAR", "BOOKMYSHOW", "PVR", "INOX", "CINEMA"] },
    { category: "Rent", type: "expense", keywords: ["RENT", "NOBROKER", "LANDLORD"] },
    { category: "Salary", type: "income", keywords: ["SALARY", "PAYROLL", "STIPEND"] },
    { category: "Freelance", type: "income", keywords: ["FREELANCE", "UPWORK", "FIVERR"] },
    { category: "Investments", type: "income", keywords: ["DIVIDEND", "INTEREST", "ZERODHA", "GROWW", "MUTUAL FUND"] },
];

/**
 * Normalizes raw bank/UPI merchant text for reliable rule matching and deduplication:
 * uppercases, removes UPI VPA handles, UPI/ref prefixes, numbers, and punctuation.
 */
export function normalizeMerchant(text = "") {
    if (!text || typeof text !== "string") return "";

    const cleaned = text
        .toUpperCase()
        .replace(/@[A-Z0-9._-]+/g, " ")
        .replace(/\d+/g, " ")
        .replace(/\bX{2,}\b/g, " ")
        .replace(/\b(UPI|UPIAR|IMPS|NEFT|RTGS|UTR|RRN|REF|TXN|POS|ACH|NACH|DR|CR)\b/g, " ")
        .replace(/[^A-Z\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    if (!cleaned) return "";
    return [...new Set(cleaned.split(" "))].join(" ");
}

/**
 * Categorizes a transaction description:
 * 1. User's learned MerchantRule entries (exact match first, then longest substring match)
 * 2. Built-in keyword rules
 * 3. Fallback to "Uncategorized"
 */
export function categorizeDescription(description, learnedRules = []) {
    const normalized = normalizeMerchant(description);
    if (!normalized) {
        return { merchantKey: "", categoryName: "Uncategorized", source: "fallback" };
    }

    // 1. Learned rules (exact match first)
    const exactMatch = learnedRules.find((r) => r.merchantKey === normalized);
    if (exactMatch) {
        return { merchantKey: normalized, categoryName: exactMatch.category, source: "learned" };
    }

    // Longest learned key contained in normalized text
    const partialMatches = learnedRules
        .filter((r) => r.merchantKey && normalized.includes(r.merchantKey))
        .sort((a, b) => b.merchantKey.length - a.merchantKey.length);

    if (partialMatches.length > 0) {
        return { merchantKey: normalized, categoryName: partialMatches[0].category, source: "learned" };
    }

    // 2. Built-in keyword rules
    for (const rule of BUILTIN_RULES) {
        for (const kw of rule.keywords) {
            const pattern = new RegExp(`\\b${kw}\\b`);
            if (pattern.test(normalized) || normalized.includes(kw)) {
                return { merchantKey: normalized, categoryName: rule.category, source: "builtin" };
            }
        }
    }

    // 3. Fallback
    return { merchantKey: normalized, categoryName: "Uncategorized", source: "fallback" };
}
