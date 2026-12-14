
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../../dashboard-context";

const API = "/backend-api/v1";

const CATEGORIES = [
    { value: "TITHE", label: "Tithe" },
    { value: "LOCAL_BUDGET", label: "Local Church Budget" },
    { value: "SABBATH_OFFERING", label: "Sabbath Offering" },
    { value: "BUILDING_FUND", label: "Building Fund" },
    { value: "SPECIAL_OFFERING", label: "Special Offering" },
    { value: "CUSTOM", label: "Other Contribution" },
];

const styles = {
    page: { maxWidth: 850, margin: "0 auto", padding: "24px 16px 48px", color: "var(--foreground, #17212b)" },
    back: { display: "inline-block", marginBottom: 20, color: "#007681", textDecoration: "none", fontWeight: 600 },
    heading: { marginBottom: 24 },
    eyebrow: { color: "#007681", fontSize: 12, fontWeight: 800, letterSpacing: 1.2 },
    title: { margin: "8px 0", fontSize: 30, fontWeight: 800 },
    intro: { color: "#667085", lineHeight: 1.6 },
    card: { background: "var(--card, #fff)", border: "1px solid var(--border, #e5e7eb)", borderRadius: 14, padding: 22, marginBottom: 18 },
    label: { display: "block", fontSize: 13, fontWeight: 700, marginBottom: 7 },
    input: { display: "block", width: "100%", boxSizing: "border-box", padding: "12px 13px", border: "1px solid #cbd5e1", borderRadius: 8, background: "var(--input, #fff)", color: "inherit", fontSize: 15 },
    field: { marginBottom: 18 },
    button: { width: "100%", padding: "14px 18px", border: 0, borderRadius: 9, background: "#D86018", color: "#fff", fontSize: 15, fontWeight: 800, cursor: "pointer" },
    secondaryButton: { width: "100%", padding: "12px 18px", border: "1px solid #007681", borderRadius: 9, background: "transparent", color: "#007681", fontSize: 14, fontWeight: 800, cursor: "pointer", marginTop: 16 },
    notice: { padding: 14, borderRadius: 9, background: "#fff7ed", border: "1px solid #fed7aa", color: "#9a3412", lineHeight: 1.55, marginBottom: 18 },
    error: { padding: 13, borderRadius: 8, background: "#fef2f2", color: "#b42318", marginBottom: 16 },
    muted: { color: "#667085", fontSize: 13, lineHeight: 1.5 },
    success: { padding: 22, border: "1px solid #b6e0d2", borderRadius: 14, background: "#f0fdf9", color: "#145c48" },
    link: { color: "#007681", fontWeight: 700, textDecoration: "none" },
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
    } else if ((phone.startsWith("7") || phone.startsWith("1")) && phone.length === 9) {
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

    const resetContributionForm = useCallback(() => {
        setResult(null);
        setAmount("");
        setCategory("TITHE");
        setCustomCategory("");
        setDescription("");
        setError("");
        setSubmitting(false);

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
                    throw new Error("Your session has expired. Please sign in again.");
                }

                const response = await fetch(`${API}/finance/contribution-accounts/`, {
                    headers: {
                        Authorization: `Token ${token}`,
                    },
                });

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
                if (active) {
                    setError(err.message);
                }
            } finally {
                if (active) {
                    setLoadingAccounts(false);
                }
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

        if (!Number.isInteger(numericAmount) || numericAmount <= 0) {
            setError("Enter a positive whole-number amount in KSh.");
            return;
        }

        if (!/^254[17]\d{8}$/.test(normalizedPhone)) {
            setError("Enter a valid Kenyan M-Pesa number, for example 0712345678.");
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
                throw new Error("Your session has expired. Please sign in again.");
            }

            const response = await fetch(`${API}/finance/contributions/initiate/`, {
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
                    ...(category === "CUSTOM"
                        ? { custom_category: customCategory.trim() }
                        : {}),
                    ...(description.trim()
                        ? { description: description.trim() }
                        : {}),
                }),
            });

            const data = await response.json().catch(() => ({}));

            if (response.status === 201 || response.status === 202) {
                setResult({
                    status: data?.contribution?.status || data?.status || "VERIFYING",
                    reference:
                        data?.contribution?.reference ||
                        data?.contribution_reference ||
                        "Pending reference",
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

                    <p>
                        <strong>Contribution reference:</strong> {result.reference}
                    </p>

                    <p>
                        <strong>Amount:</strong> KSh {result.amount.toLocaleString("en-KE")}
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
                    Choose where your contribution should go and enter the details
                    for your M-Pesa payment.
                </p>
            </header>

            <div style={styles.notice}>
                M-Pesa payments are processed through Safaricom. An STK Push request
                does not mean payment has been completed. Your transaction will be
                confirmed after the payment callback is verified.
            </div>

            {error && (
                <div role="alert" style={styles.error}>
                    {error}
                </div>
            )}

            <form style={styles.card} onSubmit={handleSubmit}>
                <div style={styles.field}>
                    <label style={styles.label} htmlFor="contribution-account">
                        Contribution destination
                    </label>

                    <select
                        id="contribution-account"
                        style={styles.input}
                        value={accountId}
                        onChange={(event) => setAccountId(event.target.value)}
                        disabled={loadingAccounts || submitting || !accounts.length}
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
                            No active contribution destinations are currently available.
                            Please contact the church finance team.
                        </p>
                    )}
                </div>

                <div style={styles.field}>
                    <label style={styles.label} htmlFor="contribution-category">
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
                        <label style={styles.label} htmlFor="custom-category">
                            Describe your contribution
                        </label>

                        <input
                            id="custom-category"
                            style={styles.input}
                            value={customCategory}
                            onChange={(event) => setCustomCategory(event.target.value)}
                            maxLength={120}
                            required
                        />
                    </div>
                )}

                <div style={styles.field}>
                    <label style={styles.label} htmlFor="contribution-amount">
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
                    <label style={styles.label} htmlFor="contribution-description">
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
                        opacity: submitting || loadingAccounts || !accounts.length
                            ? 0.65
                            : 1,
                    }}
                    disabled={submitting || loadingAccounts || !accounts.length}
                >
                    {submitting ? "Sending request..." : "Continue with M-Pesa"}
                </button>
            </form>
        </main>
    );
}
