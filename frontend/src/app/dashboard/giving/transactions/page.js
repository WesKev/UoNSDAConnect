
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

const API = "/backend-api/v1";
const PENDING_CONTRIBUTION_KEY = "uonsda_pending_contribution";

const CATEGORY_LABELS = {
    TITHE: "Tithe",
    LOCAL_BUDGET: "Local Church Budget",
    SABBATH_OFFERING: "Sabbath Offering",
    BUILDING_FUND: "Building Fund",
    SPECIAL_OFFERING: "Special Offering",
    CUSTOM: "Other Contribution",
};

const STATUS_LABELS = {
    PAID: "Successful",
    PENDING: "Pending",
    VERIFYING: "Awaiting verification",
    FAILED: "Failed",
    CANCELLED: "Cancelled",
};

const styles = {
    page: { maxWidth: 1100, margin: "0 auto", padding: "24px 16px 48px", color: "var(--foreground, #17212b)" },
    back: { display: "inline-block", marginBottom: 20, color: "#007681", textDecoration: "none", fontWeight: 600 },
    eyebrow: { color: "#007681", fontSize: 12, fontWeight: 800, letterSpacing: 1.2 },
    title: { margin: "8px 0", fontSize: 30, fontWeight: 800 },
    intro: { color: "#667085", lineHeight: 1.6, marginBottom: 24 },
    grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 14, marginBottom: 24 },
    summary: { border: "1px solid var(--border, #e5e7eb)", borderRadius: 12, padding: 18, background: "var(--card, #fff)" },
    summaryLabel: { color: "#667085", fontSize: 13, margin: "0 0 9px" },
    summaryValue: { fontSize: 23, fontWeight: 800, margin: 0 },
    card: { border: "1px solid var(--border, #e5e7eb)", borderRadius: 12, padding: 18, background: "var(--card, #fff)", marginBottom: 18 },
    filters: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 },
    label: { display: "block", fontSize: 12, fontWeight: 700, marginBottom: 6 },
    input: { width: "100%", boxSizing: "border-box", padding: "10px 11px", border: "1px solid #cbd5e1", borderRadius: 8, background: "var(--input, #fff)", color: "inherit" },
    tableWrap: { overflowX: "auto" },
    table: { width: "100%", borderCollapse: "collapse", minWidth: 720, textAlign: "left" },
    th: { padding: "12px 10px", fontSize: 12, color: "#667085", borderBottom: "1px solid #e5e7eb", whiteSpace: "nowrap" },
    td: { padding: "14px 10px", fontSize: 13, borderBottom: "1px solid #edf0f2", verticalAlign: "top" },
    muted: { color: "#667085", fontSize: 12 },
    error: { padding: 14, borderRadius: 8, background: "#fef2f2", color: "#b42318", marginBottom: 16 },
    button: { padding: "9px 13px", border: "1px solid #cbd5e1", borderRadius: 8, background: "transparent", color: "inherit", cursor: "pointer" },
    link: { color: "#007681", fontWeight: 700, textDecoration: "none" },
};

function getResults(data) {
    if (Array.isArray(data)) return data;
    return data?.results || data?.data || [];
}

function getCategoryLabel(item) {
    if (item.category === "CUSTOM") {
        return item.custom_category || CATEGORY_LABELS.CUSTOM;
    }
    return CATEGORY_LABELS[item.category] || item.category || "Contribution";
}

function getDateOnly(value) {
    if (!value) return "";
    return String(value).slice(0, 10);
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

function formatMoney(value) {
    return `KSh ${Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
}

function statusStyle(status) {
    const colors = {
        PAID: { background: "#dcfce7", color: "#166534" },
        PENDING: { background: "#fef3c7", color: "#92400e" },
        VERIFYING: { background: "#dbeafe", color: "#1e40af" },
        FAILED: { background: "#fee2e2", color: "#991b1b" },
        CANCELLED: { background: "#f1f5f9", color: "#475569" },
    };

    return {
        display: "inline-block",
        borderRadius: 20,
        padding: "5px 9px",
        fontSize: 11,
        fontWeight: 800,
        whiteSpace: "nowrap",
        ...(colors[status] || colors.PENDING),
    };
}

export default function TransactionsPage() {
    const router = useRouter();
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("ALL");
    const [status, setStatus] = useState("ALL");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");

    const [selected, setSelected] = useState(null);

    const inFlight = useRef(false);
    const mounted = useRef(false);
    const controllerRef = useRef(null);

    const refreshTransactions = useCallback(async (showLoading = false) => {
        if (inFlight.current) return;

        inFlight.current = true;

        if (showLoading) {
            setLoading(true);
        } else {
            setRefreshing(true);
        }

        const controller = new AbortController();
        controllerRef.current = controller;

        try {
            const token = sessionStorage.getItem("authToken");

            if (!token) {
                throw new Error("Your session has expired. Please sign in again.");
            }

            const response = await fetch(`${API}/finance/contributions/mine/`, {
                headers: {
                    Authorization: `Token ${token}`,
                },
                cache: "no-store",
                signal: controller.signal,
            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    typeof data?.detail === "string"
                        ? data.detail
                        : "Unable to load your transactions."
                );
            }

            if (mounted.current) {
                setTransactions(getResults(data));
                setLastUpdated(new Date());
                setError("");
            }
        } catch (err) {
            if (mounted.current && err.name !== "AbortError") {
                setError(err.message);
            }
        } finally {
            inFlight.current = false;

            if (mounted.current) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, []);

    useEffect(() => {
        mounted.current = true;

        refreshTransactions(true);

        return () => {
            mounted.current = false;
            controllerRef.current?.abort();
        };
    }, [refreshTransactions]);


    useEffect(() => {
        const pendingReference = sessionStorage.getItem(PENDING_CONTRIBUTION_KEY);
        if (!pendingReference) return;

        const contribution = transactions.find(
            (item) => item.reference === pendingReference
        );

        if (!contribution) return;

        if (contribution.status === "PAID") {
            sessionStorage.removeItem(PENDING_CONTRIBUTION_KEY);
            router.replace("/dashboard/giving/give");
        } else if (["FAILED", "CANCELLED"].includes(contribution.status)) {
            sessionStorage.removeItem(PENDING_CONTRIBUTION_KEY);
        }
    }, [transactions, router]);
    const hasPendingTransactions = transactions.some((item) =>
        ["PENDING", "VERIFYING"].includes(item.status)
    );

    useEffect(() => {
        if (!hasPendingTransactions) return;

        const refreshIfVisible = () => {
            if (document.visibilityState === "visible") {
                refreshTransactions();
            }
        };

        const interval = window.setInterval(refreshIfVisible, 4000);

        document.addEventListener("visibilitychange", refreshIfVisible);
        window.addEventListener("focus", refreshIfVisible);

        return () => {
            window.clearInterval(interval);
            document.removeEventListener("visibilitychange", refreshIfVisible);
            window.removeEventListener("focus", refreshIfVisible);
        };
    }, [hasPendingTransactions, refreshTransactions]);

    useEffect(() => {
        if (!selected) return;

        const updated = transactions.find(
            (item) => item.id === selected.id
        );

        if (updated && updated !== selected) {
            setSelected(updated);
        }
    }, [transactions, selected]);

    const filtered = useMemo(() => {
        return transactions.filter((item) => {
            const itemDate = getDateOnly(item.created_at);
            const categoryLabel = getCategoryLabel(item).toLowerCase();
            const query = search.trim().toLowerCase();

            const matchesSearch =
                !query ||
                String(item.reference || "").toLowerCase().includes(query) ||
                categoryLabel.includes(query) ||
                String(item.amount || "").includes(query) ||
                String(item.mpesa_receipt_number || "").toLowerCase().includes(query) ||
                String(item.receipt_number || "").toLowerCase().includes(query);

            const matchesCategory =
                category === "ALL" || item.category === category;

            const matchesStatus =
                status === "ALL" || item.status === status;

            const matchesFrom = !fromDate || itemDate >= fromDate;
            const matchesTo = !toDate || itemDate <= toDate;

            return matchesSearch && matchesCategory && matchesStatus && matchesFrom && matchesTo;
        });
    }, [transactions, search, category, status, fromDate, toDate]);

    const summary = useMemo(() => {
        const paid = transactions.filter((item) => item.status === "PAID");

        return {
            total: paid.reduce((sum, item) => sum + Number(item.amount || 0), 0),
            count: transactions.length,
            successful: paid.length,
            awaiting: transactions.filter(
                (item) => ["PENDING", "VERIFYING"].includes(item.status)
            ).length,
        };
    }, [transactions]);

    function clearFilters() {
        setSearch("");
        setCategory("ALL");
        setStatus("ALL");
        setFromDate("");
        setToDate("");
    }

    return (
        <main style={styles.page}>
            <Link href="/dashboard/giving" style={styles.back}>
                ← Back to Giving
            </Link>

            <header>
                <span style={styles.eyebrow}>GIVING & FINANCE</span>
                <h1 style={styles.title}>My transactions</h1>
                <p style={styles.intro}>
                    Track your contributions and check their payment status.
                    Only confirmed payments count towards your total contributions.
                </p>
            </header>

            {error && (
                <div role="alert" style={styles.error}>
                    {error}
                </div>
            )}

            <section style={styles.grid}>
                <article style={styles.summary}>
                    <p style={styles.summaryLabel}>Total contributed</p>
                    <p style={styles.summaryValue}>{formatMoney(summary.total)}</p>
                    <span style={styles.muted}>Confirmed payments only</span>
                </article>

                <article style={styles.summary}>
                    <p style={styles.summaryLabel}>Successful transactions</p>
                    <p style={styles.summaryValue}>{summary.successful}</p>
                    <span style={styles.muted}>Safaricom-confirmed payments</span>
                </article>

                <article style={styles.summary}>
                    <p style={styles.summaryLabel}>Awaiting completion</p>
                    <p style={styles.summaryValue}>{summary.awaiting}</p>
                    <span style={styles.muted}>Pending or under verification</span>
                </article>

                <article style={styles.summary}>
                    <p style={styles.summaryLabel}>All transactions</p>
                    <p style={styles.summaryValue}>{summary.count}</p>
                    <span style={styles.muted}>Including unsuccessful attempts</span>
                </article>
            </section>

            <section style={styles.card}>
                <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    alignItems: "center",
                    marginBottom: 16,
                }}>
                    <h2 style={{ margin: 0, fontSize: 18 }}>
                        Filter transactions
                    </h2>

                    <button
                        type="button"
                        style={styles.button}
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>

                <div style={styles.filters}>
                    <div>
                        <label style={styles.label} htmlFor="transaction-search">
                            Search
                        </label>
                        <input
                            id="transaction-search"
                            style={styles.input}
                            placeholder="Reference, amount, receipt..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>

                    <div>
                        <label style={styles.label} htmlFor="transaction-category">
                            Category
                        </label>
                        <select
                            id="transaction-category"
                            style={styles.input}
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                        >
                            <option value="ALL">All categories</option>
                            {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={styles.label} htmlFor="transaction-status">
                            Status
                        </label>
                        <select
                            id="transaction-status"
                            style={styles.input}
                            value={status}
                            onChange={(event) => setStatus(event.target.value)}
                        >
                            <option value="ALL">All statuses</option>
                            {Object.entries(STATUS_LABELS).map(([value, label]) => (
                                <option key={value} value={value}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label style={styles.label} htmlFor="transaction-from">
                            From date
                        </label>
                        <input
                            id="transaction-from"
                            type="date"
                            style={styles.input}
                            value={fromDate}
                            onChange={(event) => setFromDate(event.target.value)}
                        />
                    </div>

                    <div>
                        <label style={styles.label} htmlFor="transaction-to">
                            To date
                        </label>
                        <input
                            id="transaction-to"
                            type="date"
                            style={styles.input}
                            value={toDate}
                            onChange={(event) => setToDate(event.target.value)}
                        />
                    </div>
                </div>
            </section>

            <section style={styles.card}>
                <div style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    flexWrap: "wrap",
                    marginBottom: 14,
                }}>
                    <div>
                        <h2 style={{ margin: 0, fontSize: 18 }}>
                            Transaction history
                        </h2>

                        <span style={styles.muted}>
                            {filtered.length} shown
                            {lastUpdated && ` · Updated ${lastUpdated.toLocaleTimeString("en-KE")}`}
                            {hasPendingTransactions && " · Automatically checking for payment updates"}
                        </span>
                    </div>

                    <button
                        type="button"
                        style={styles.button}
                        onClick={() => refreshTransactions()}
                        disabled={refreshing}
                    >
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                </div>

                {loading ? (
                    <p style={styles.muted}>
                        Loading your transactions...
                    </p>
                ) : filtered.length === 0 ? (
                    <div style={{ padding: "28px 10px", textAlign: "center" }}>
                        <strong>No transactions found</strong>
                        <p style={styles.muted}>
                            {transactions.length
                                ? "Try changing or clearing your filters."
                                : "Your contribution activity will appear here after you make a payment request."}
                        </p>

                        {!transactions.length && (
                            <Link href="/dashboard/giving/give" style={styles.link}>
                                Make a contribution →
                            </Link>
                        )}
                    </div>
                ) : (
                    <div style={styles.tableWrap}>
                        <table style={styles.table}>
                            <thead>
                                <tr>
                                    <th style={styles.th}>Reference</th>
                                    <th style={styles.th}>Category</th>
                                    <th style={styles.th}>Date</th>
                                    <th style={styles.th}>Amount</th>
                                    <th style={styles.th}>Status</th>
                                    <th style={styles.th}>Receipt</th>
                                    <th style={styles.th}>Details</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filtered.map((item) => (
                                    <tr key={item.id}>
                                        <td style={styles.td}>
                                            <strong>{item.reference || "—"}</strong>
                                        </td>

                                        <td style={styles.td}>
                                            {getCategoryLabel(item)}
                                        </td>

                                        <td style={styles.td}>
                                            {formatDate(item.created_at)}
                                        </td>

                                        <td style={styles.td}>
                                            {formatMoney(item.amount)}
                                        </td>

                                        <td style={styles.td}>
                                            <span style={statusStyle(item.status)}>
                                                {STATUS_LABELS[item.status] || item.status}
                                            </span>
                                        </td>

                                        <td style={styles.td}>
                                            {item.status === "PAID" && item.receipt_number
                                                ? item.receipt_number
                                                : "—"}
                                        </td>

                                        <td style={styles.td}>
                                            <button
                                                type="button"
                                                style={styles.button}
                                                onClick={() => setSelected(item)}
                                            >
                                                View
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {selected && (
                <div
                    role="presentation"
                    onClick={() => setSelected(null)}
                    style={{
                        position: "fixed",
                        inset: 0,
                        zIndex: 1000,
                        background: "rgba(0,0,0,.55)",
                        display: "grid",
                        placeItems: "center",
                        padding: 16,
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="transaction-detail-title"
                        onClick={(event) => event.stopPropagation()}
                        style={{
                            width: "100%",
                            maxWidth: 520,
                            maxHeight: "85vh",
                            overflowY: "auto",
                            background: "var(--card, #fff)",
                            color: "var(--foreground, #17212b)",
                            borderRadius: 14,
                            padding: 22,
                        }}
                    >
                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 12,
                        }}>
                            <h2 id="transaction-detail-title" style={{ margin: 0 }}>
                                Transaction details
                            </h2>

                            <button
                                type="button"
                                style={styles.button}
                                onClick={() => setSelected(null)}
                            >
                                Close
                            </button>
                        </div>

                        <dl style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 16,
                            marginTop: 22,
                        }}>
                            <div>
                                <dt style={styles.muted}>Reference</dt>
                                <dd>{selected.reference || "—"}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Amount</dt>
                                <dd>{formatMoney(selected.amount)}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Category</dt>
                                <dd>{getCategoryLabel(selected)}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Status</dt>
                                <dd>{STATUS_LABELS[selected.status] || selected.status}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Date initiated</dt>
                                <dd>{formatDate(selected.created_at)}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Date paid</dt>
                                <dd>{formatDate(selected.paid_at)}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Payment method</dt>
                                <dd>{selected.payment_method || "—"}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Destination</dt>
                                <dd>{selected.account_name || "—"}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>M-Pesa receipt</dt>
                                <dd>{selected.mpesa_receipt_number || "Not yet available"}</dd>
                            </div>

                            <div>
                                <dt style={styles.muted}>Church receipt</dt>
                                <dd>
                                    {selected.status === "PAID"
                                        ? selected.receipt_number || "Not yet issued"
                                        : "Issued after confirmation"}
                                </dd>
                            </div>
                        </dl>

                        {selected.status !== "PAID" && (
                            <p style={styles.muted}>
                                This payment has not been confirmed. Do not treat it as a completed contribution.
                            </p>
                        )}
                    </section>
                </div>
            )}
        </main>
    );
}

