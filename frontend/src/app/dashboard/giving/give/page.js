"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../../dashboard-context";

const API = "/backend-api/v1";
const PENDING_CONTRIBUTION_KEY = "uonsda_pending_contribution";

const CATEGORIES = [
    { value: "TITHE", label: "Tithe", code: "TITHE" },
    { value: "LOCAL_BUDGET", label: "Local Church Budget", code: "LCB" },
    { value: "SABBATH_OFFERING", label: "Sabbath Offering", code: "SO" },
    { value: "BUILDING_FUND", label: "Building Fund", code: "BF" },
    { value: "SPECIAL_OFFERING", label: "Special Offering", code: "SPO" },
    { value: "CUSTOM", label: "Other Contribution", code: "OTH" },
];

const styles = {
    page: {
        maxWidth: 850,
        margin: "0 auto",
        padding: "24px 16px 48px",
        color: "var(--foreground, #17212b)",
    },
    back: {
        display: "inline-block",
        marginBottom: 20,
        color: "#007681",
        textDecoration: "none",
        fontWeight: 600,
    },
    heading: { marginBottom: 24 },
    eyebrow: {
        color: "#007681",
        fontSize: 12,
        fontWeight: 800,
        letterSpacing: 1.2,
    },
    title: { margin: "8px 0", fontSize: 30, fontWeight: 800 },
    intro: { color: "#667085", lineHeight: 1.6 },
    card: {
        background: "var(--card, #fff)",
        border: "1px solid var(--border, #e5e7eb)",
        borderRadius: 14,
        padding: 22,
        marginBottom: 18,
    },
    label: {
        display: "block",
        fontSize: 13,
        fontWeight: 700,
        marginBottom: 7,
    },
    input: {
        display: "block",
        width: "100%",
        boxSizing: "border-box",
        padding: "12px 13px",
        border: "1px solid #cbd5e1",
        borderRadius: 8,
        background: "var(--input, #fff)",
        color: "inherit",
        fontSize: 15,
    },
    field: { marginBottom: 18 },
    button: {
        width: "100%",
        padding: "14px 18px",
        border: 0,
        borderRadius: 9,
        background: "#D86018",
        color: "#fff",
        fontSize: 15,
        fontWeight: 800,
        cursor: "pointer",
    },
    secondaryButton: {
        width: "100%",
        padding: "12px 18px",
        border: "1px solid #007681",
        borderRadius: 9,
        background: "transparent",
        color: "#007681",
        fontSize: 14,
        fontWeight: 800,
        cursor: "pointer",
        marginTop: 16,
    },
    notice: {
        padding: 14,
        borderRadius: 9,
        background: "#fff7ed",
        border: "1px solid #fed7aa",
        color: "#9a3412",
        lineHeight: 1.55,
        marginBottom: 18,
    },
    error: {
        padding: 13,
        borderRadius: 8,
        background: "#fef2f2",
        color: "#b42318",
        marginBottom: 16,
    },
    muted: { color: "#667085", fontSize: 13, lineHeight: 1.5 },
    success: {
        padding: 22,
        border: "1px solid #b6e0d2",
        borderRadius: 14,
        background: "#f0fdf9",
        color: "#145c48",
    },
    link: {
        color: "#007681",
        fontWeight: 700,
        textDecoration: "none",
    },
    referenceBox: {
        padding: 16,
        border: "1px solid #b6d8d3",
        borderRadius: 10,
        background: "var(--card, #fff)",
        marginTop: 12,
        marginBottom: 18,
    },
    referenceLabel: {
        display: "block",
        color: "#667085",
        fontSize: 12,
        fontWeight: 700,
        marginBottom: 8,
    },
    referenceValue: {
        display: "block",
        fontSize: 19,
        fontWeight: 800,
        letterSpacing: 0.5,
        overflowWrap: "anywhere",
        color: "#007681",
    },
    copyButton: {
        marginTop: 12,
        padding: "9px 14px",
        border: "1px solid #007681",
        borderRadius: 8,
        background: "transparent",
        color: "#007681",
        fontWeight: 800,
        cursor: "pointer",
    },
};

function getRegisteredPhone(user, profile, account) {
    return (
        profile?.phone_number ||
        profile?.phone ||
        user?.phone_number ||
        user?.phone ||
        account?.phone_number ||
        account?.phone ||
        ""
    );
}

function normalizePhone(value) {
    let phone = String(value || "").replace(/\D/g, "");

    if (phone.startsWith("0") && phone.length === 10) {
        phone = `254${phone.slice(1)}`;
    } else if (
        (phone.startsWith("7") || phone.startsWith("1")) &&
        phone.length === 9
    ) {
        phone = `254${phone}`;
    }

    return phone;
}

function getErrorMessage(data) {
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;

    if (data && typeof data === "object") {
        const firstValue = Object.values(data).flat(Infinity).find(
            (value) => typeof value === "string"
        );

        if (firstValue) return firstValue;
    }

    return "We could not submit your payment request. Please try again.";
}

function cleanReferencePart(value) {
    return String(value || "")
        .trim()
        .replace(/[^A-Za-z0-9]/g, "");
}

function generateAccountReference(surname, category) {
    const categoryCode =
        CATEGORIES.find((item) => item.value === category)?.code || "OTH";

    const lastName = cleanReferencePart(surname);

    if (!lastName) return "";

    return `${lastName}_SB_${categoryCode}`;
}

async function copyToClipboard(value) {
    if (!value) {
        throw new Error("There is no reference to copy.");
    }

    if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        return;
    }

    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";

    document.body.appendChild(textarea);
    textarea.select();

    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);

    if (!copied) {
        throw new Error("Your browser could not copy the reference.");
    }
}

export default function GiveNowPage() {
    const { user, profile, account } = useDashboard();

    const [accounts, setAccounts] = useState([]);
    const [accountId, setAccountId] = useState("");
    const [category, setCategory] = useState("TITHE");
    const [amount, setAmount] = useState("");
    const [phone, setPhone] = useState("");
    const [customCategory, setCustomCategory] = useState("");
    const [description, setDescription] = useState("");

    const [loadingAccounts, setLoadingAccounts] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [result, setResult] = useState(null);
    const [copied, setCopied] = useState(false);

    const resetContributionForm = useCallback(() => {
        setResult(null);
        setAmount("");
        setCategory("TITHE");
        setCustomCategory("");
        setDescription("");
        setError("");
        setSubmitting(false);
        setCopied(false);

        const registeredPhone = getRegisteredPhone(user, profile, account);

        if (registeredPhone) {
            setPhone(normalizePhone(registeredPhone));
        }
    }, [user, profile, account]);

    useEffect(() => {
        const registeredPhone = getRegisteredPhone(user, profile, account);

        if (registeredPhone) {
            setPhone(normalizePhone(registeredPhone));
        }
    }, [user, profile, account]);

    useEffect(() => {
        let active = true;

        async function loadAccounts() {
            setLoadingAccounts(true);
            setError("");

            try {
                const token = sessionStorage.getItem("authToken");

                if (!token) {
                    throw new Error(
                        "Your session has expired. Please sign in again."
                    );
                }

                const response = await fetch(
                    `${API}/finance/contribution-accounts/`,
                    {
                        headers: {
                            Authorization: `Token ${token}`,
                        },
                    }
                );

                const data = await response.json().catch(() => []);

                if (!response.ok) {
                    throw new Error(getErrorMessage(data));
                }

                const items = Array.isArray(data)
                    ? data
                    : data?.results || [];

                if (active) {
                    setAccounts(items);

                    if (items.length) {
                        setAccountId(String(items[0].id));
                    }
                }
            } catch (err) {
                if (active) setError(err.message);
            } finally {
                if (active) setLoadingAccounts(false);
            }
        }

        loadAccounts();

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        const handlePageShow = () => {
            resetContributionForm();
        };

        window.addEventListener("pageshow", handlePageShow);

        return () => {
            window.removeEventListener("pageshow", handlePageShow);
        };
    }, [resetContributionForm]);

    const selectedAccount = useMemo(
        () => accounts.find(
            (item) => String(item.id) === String(accountId)
        ),
        [accounts, accountId]
    );

    const accountReference = useMemo(
        () => generateAccountReference(user?.last_name, category),
        [user, category]
    );

    useEffect(() => {
        setCopied(false);
    }, [accountReference]);

    useEffect(() => {
        if (!result?.reference || result.reference === "Pending reference") {
            return;
        }

        let active = true;

        const checkPaymentStatus = async () => {
            try {
                const token = sessionStorage.getItem("authToken");
                if (!token) return;

                const response = await fetch(
                    `${API}/finance/contributions/mine/`,
                    {
                        headers: {
                            Authorization: `Token ${token}`,
                        },
                        cache: "no-store",
                    }
                );

                if (!response.ok) return;

                const data = await response.json();
                const items = Array.isArray(data)
                    ? data
                    : data?.results || [];

                const contribution = items.find(
                    (item) => item.reference === result.reference
                );

                if (!active || !contribution) return;

                if (contribution.status === "PAID") {
                    sessionStorage.removeItem(PENDING_CONTRIBUTION_KEY);
                    resetContributionForm();
                } else if (
                    ["FAILED", "CANCELLED"].includes(contribution.status)
                ) {
                    sessionStorage.removeItem(PENDING_CONTRIBUTION_KEY);
                }
            } catch {
                // Temporary network problems should not interrupt payment.
            }
        };

        checkPaymentStatus();

        const interval = window.setInterval(checkPaymentStatus, 4000);

        return () => {
            active = false;
            window.clearInterval(interval);
        };
    }, [result, resetContributionForm]);

    async function handleCopyReference() {
        try {
            await copyToClipboard(
                result?.accountReference || accountReference
            );

            setCopied(true);

            window.setTimeout(() => setCopied(false), 2500);
        } catch (err) {
            setError(err.message);
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();

        setError("");
        setResult(null);

        const normalizedPhone = normalizePhone(phone);
        const numericAmount = Number(amount);

        if (!accountId) {
            setError("Please select a contribution destination.");
            return;
        }

        if (!accountReference) {
            setError(
                "We could not generate your contribution reference. Check your campus and surname details."
            );
            return;
        }

        if (!Number.isInteger(numericAmount) || numericAmount <= 0) {
            setError("Enter a positive whole-number amount in KSh.");
            return;
        }

        if (!/^254[17]\d{8}$/.test(normalizedPhone)) {
            setError(
                "Enter a valid Kenyan M-Pesa number, for example 0712345678."
            );
            return;
        }

        if (category === "CUSTOM" && !customCategory.trim()) {
            setError("Please describe the type of contribution.");
            return;
        }

        setSubmitting(true);

        try {
            const token = sessionStorage.getItem("authToken");

            if (!token) {
                throw new Error(
                    "Your session has expired. Please sign in again."
                );
            }

            const response = await fetch(
                `${API}/finance/contributions/initiate/`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Token ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        account: Number(accountId),
                        category,
                        amount: numericAmount.toFixed(2),
                        phone_number: normalizedPhone,
                        account_reference: accountReference,
                        ...(category === "CUSTOM"
                            ? {
                                custom_category: customCategory.trim(),
                            }
                            : {}),
                        ...(description.trim()
                            ? {
                                description: description.trim(),
                            }
                            : {}),
                    }),
                }
            );

            const data = await response.json().catch(() => ({}));

            if (response.status === 201 || response.status === 202) {
                const contributionReference =
                    data?.contribution?.reference ||
                    data?.contribution_reference ||
                    "";

                if (contributionReference) {
                    sessionStorage.setItem(
                        PENDING_CONTRIBUTION_KEY,
                        contributionReference
                    );
                }

                setResult({
                    status:
                        data?.contribution?.status ||
                        data?.status ||
                        "VERIFYING",
                    reference:
                        contributionReference || "Pending reference",
                    accountReference:
                        data?.contribution?.account_reference ||
                        accountReference,
                    amount: numericAmount,
                    phone: normalizedPhone,
                    message:
                        data?.message ||
                        data?.warning ||
                        "Your payment request has been received.",
                });

                return;
            }

            throw new Error(getErrorMessage(data));
        } catch (err) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    }

    if (result) {
        return (
            <main style={styles.page}>
                <Link href="/dashboard/giving" style={styles.back}>
                    ← Back to Giving
                </Link>

                <section style={styles.success}>
                    <span style={styles.eyebrow}>
                        PAYMENT REQUEST RECEIVED
                    </span>

                    <h1 style={{ margin: "10px 0", fontSize: 26 }}>
                        Check your phone
                    </h1>

                    <p>{result.message}</p>

                    <div style={styles.referenceBox}>
                        <span style={styles.referenceLabel}>
                            YOUR CONTRIBUTION REFERENCE
                        </span>

                        <strong style={styles.referenceValue}>
                            {result.accountReference}
                        </strong>

                        <button
                            type="button"
                            onClick={handleCopyReference}
                            style={styles.copyButton}
                        >
                            {copied ? "✓ Copied!" : "Copy Reference"}
                        </button>
                    </div>

                    <p>
                        <strong>Transaction ID:</strong> {result.reference}
                    </p>

                    <p>
                        <strong>Amount:</strong>{" "}
                        KSh {result.amount.toLocaleString("en-KE")}
                    </p>

                    <p>
                        <strong>Phone:</strong> {result.phone}
                    </p>

                    <p>
                        <strong>Status:</strong> Awaiting verification
                    </p>

                    <p>
                        Complete the M-Pesa prompt on your phone if it appears.
                        Your contribution will only be marked successful after
                        Safaricom confirms payment.
                    </p>

                    <p style={{ fontWeight: 700 }}>
                        If you are unsure whether the request went through,
                        check Transactions before trying again.
                    </p>

                    <Link
                        href="/dashboard/giving/transactions"
                        style={styles.link}
                    >
                        View my transactions →
                    </Link>

                    <button
                        type="button"
                        onClick={resetContributionForm}
                        style={styles.secondaryButton}
                    >
                        Make another contribution
                    </button>
                </section>
            </main>
        );
    }

    return (
        <main style={styles.page}>
            <Link href="/dashboard/giving" style={styles.back}>
                ← Back to Giving
            </Link>

            <header style={styles.heading}>
                <span style={styles.eyebrow}>GIVING & FINANCE</span>

                <h1 style={styles.title}>
                    Make a contribution
                </h1>

                <p style={styles.intro}>
                    Choose where your contribution should go and enter the
                    details for your M-Pesa payment.
                </p>
            </header>

            <div style={styles.notice}>
                M-Pesa payments are processed through Safaricom. An STK Push
                request does not mean payment has been completed. Your
                transaction will be confirmed after the payment callback is
                verified.
            </div>

            {error && (
                <div role="alert" style={styles.error}>
                    {error}
                </div>
            )}

            <form style={styles.card} onSubmit={handleSubmit}>
                <div style={styles.field}>
                    <label
                        style={styles.label}
                        htmlFor="contribution-account"
                    >
                        Contribution destination
                    </label>

                    <select
                        id="contribution-account"
                        style={styles.input}
                        value={accountId}
                        onChange={(event) => setAccountId(event.target.value)}
                        disabled={
                            loadingAccounts ||
                            submitting ||
                            !accounts.length
                        }
                        required
                    >
                        <option value="">
                            {loadingAccounts
                                ? "Loading destinations..."
                                : "Select a destination"}
                        </option>

                        {accounts.map((item) => (
                            <option key={item.id} value={item.id}>
                                {item.name}
                            </option>
                        ))}
                    </select>

                    {selectedAccount && (
                        <p style={styles.muted}>
                            {selectedAccount.scope === "OVERALL"
                                ? "Organisation-wide account"
                                : "Church contribution account"}
                        </p>
                    )}

                    {!loadingAccounts && !accounts.length && (
                        <p style={styles.muted}>
                            No active contribution destinations are currently
                            available. Please contact the church finance team.
                        </p>
                    )}
                </div>

                <div style={styles.field}>
                    <label
                        style={styles.label}
                        htmlFor="contribution-category"
                    >
                        Contribution category
                    </label>

                    <select
                        id="contribution-category"
                        style={styles.input}
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                    >
                        {CATEGORIES.map((item) => (
                            <option key={item.value} value={item.value}>
                                {item.label}
                            </option>
                        ))}
                    </select>
                </div>

                {category === "CUSTOM" && (
                    <div style={styles.field}>
                        <label
                            style={styles.label}
                            htmlFor="custom-category"
                        >
                            Describe your contribution
                        </label>

                        <input
                            id="custom-category"
                            style={styles.input}
                            value={customCategory}
                            onChange={(event) =>
                                setCustomCategory(event.target.value)
                            }
                            maxLength={100}
                            required
                        />
                    </div>
                )}

                <div style={styles.referenceBox}>
                    <span style={styles.referenceLabel}>
                        GENERATED CONTRIBUTION REFERENCE
                    </span>

                    <strong style={styles.referenceValue}>
                        {accountReference || "Waiting for member and campus details..."}
                    </strong>

                    <p style={styles.muted}>
                        This reference identifies your campus, surname and
                        contribution category.
                    </p>
                </div>

                <div style={styles.field}>
                    <label
                        style={styles.label}
                        htmlFor="contribution-amount"
                    >
                        Amount (KSh)
                    </label>

                    <input
                        id="contribution-amount"
                        style={styles.input}
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        placeholder="e.g. 500"
                        value={amount}
                        onChange={(event) => setAmount(event.target.value)}
                        required
                    />

                    <p style={styles.muted}>
                        Enter a whole-number amount.
                    </p>
                </div>

                <div style={styles.field}>
                    <label style={styles.label} htmlFor="mpesa-phone">
                        M-Pesa phone number
                    </label>

                    <input
                        id="mpesa-phone"
                        style={styles.input}
                        type="tel"
                        inputMode="tel"
                        placeholder="0712345678"
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        required
                    />

                    <p style={styles.muted}>
                        You can edit the prefilled number before submitting.
                    </p>
                </div>

                <div style={styles.field}>
                    <label
                        style={styles.label}
                        htmlFor="contribution-description"
                    >
                        Additional note (optional)
                    </label>

                    <textarea
                        id="contribution-description"
                        style={{
                            ...styles.input,
                            minHeight: 85,
                            resize: "vertical",
                        }}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        maxLength={500}
                        placeholder="Add a note about this contribution..."
                    />
                </div>

                <button
                    type="submit"
                    style={{
                        ...styles.button,
                        opacity:
                            submitting || loadingAccounts || !accounts.length
                                ? 0.65
                                : 1,
                    }}
                    disabled={
                        submitting ||
                        loadingAccounts ||
                        !accounts.length
                    }
                >
                    {submitting
                        ? "Sending request..."
                        : "Continue with M-Pesa"}
                </button>
            </form>
        </main>
    );
}