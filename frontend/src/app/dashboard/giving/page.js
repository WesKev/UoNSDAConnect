"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

const API = "/backend-api/v1";

const CATEGORY_LABELS = {
    TITHE: "Tithe",
    LOCAL_BUDGET: "Local Church Budget",
    SABBATH_OFFERING: "Sabbath Offering",
    BUILDING_FUND: "Building Fund",
    SPECIAL_OFFERING: "Special Offering",
    CUSTOM: "Other Contribution",
};

const actions = [
    {
        title: "Give Now",
        description: "Make a contribution to support the church.",
        href: "/dashboard/giving/give",
        icon: "＋",
        primary: true,
    },
    {
        title: "Transactions",
        description: "View and track your payment transactions.",
        href: "/dashboard/giving/transactions",
        icon: "↔",
    },
    {
        title: "Receipts",
        description: "Find and access your contribution receipts.",
        href: "/dashboard/giving/receipts",
        icon: "▤",
    },
];

function getResults(data) {
    if (Array.isArray(data)) return data;
    return data.results || data.data || [];
}

function getCategoryLabel(item) {
    if (item.category === "CUSTOM") {
        return item.custom_category || "Other Contribution";
    }

    return CATEGORY_LABELS[item.category] || item.category || "Contribution";
}

function formatAmount(value) {
    return Number(value || 0).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-KE", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function getTransactionDate(item) {
    return item.created_at || item.paid_at || item.updated_at || null;
}

function getStatusLabel(status) {
    const labels = {
        PAID: "Successful",
        PENDING: "Pending",
        VERIFYING: "Verifying",
        FAILED: "Failed",
        CANCELLED: "Cancelled",
    };

    return labels[status] || status || "Unknown";
}

function getStatusClass(status) {
    switch (status) {
        case "PAID":
            return styles.statusPaid;
        case "PENDING":
            return styles.statusPending;
        case "VERIFYING":
            return styles.statusVerifying;
        case "FAILED":
            return styles.statusFailed;
        case "CANCELLED":
            return styles.statusCancelled;
        default:
            return styles.statusUnknown;
    }
}

function getSixMonths() {
    const months = [];
    const now = new Date();

    for (let offset = 5; offset >= 0; offset--) {
        const date = new Date(
            now.getFullYear(),
            now.getMonth() - offset,
            1
        );

        months.push({
            year: date.getFullYear(),
            month: date.getMonth(),
            label: date.toLocaleDateString("en-KE", {
                month: "short",
            }),
            amount: 0,
        });
    }

    return months;
}

export default function GivingDashboard() {
    const { user } = useDashboard();

    const [contributions, setContributions] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const firstName = user?.first_name || "Member";

    useEffect(() => {
        const controller = new AbortController();

        async function fetchContributions() {
            try {
                const token = sessionStorage.getItem("authToken");

                if (!token) {
                    throw new Error(
                        "Your session has expired. Please sign in again."
                    );
                }

                const response = await fetch(
                    `${API}/finance/contributions/mine/`,
                    {
                        headers: {
                            Authorization: `Token ${token}`,
                        },
                        cache: "no-store",
                        signal: controller.signal,
                    }
                );

                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    throw new Error(
                        data.detail ||
                        data.message ||
                        "Unable to retrieve your contribution history."
                    );
                }

                setContributions(getResults(data));
                setError("");
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(
                        err.message ||
                        "Unable to load your giving activity."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchContributions();

        return () => controller.abort();
    }, []);

    const paidContributions = useMemo(
        () => contributions.filter((item) => item.status === "PAID"),
        [contributions]
    );

    const totalContributions = useMemo(
        () =>
            paidContributions.reduce(
                (total, item) => total + Number(item.amount || 0),
                0
            ),
        [paidContributions]
    );

    const monthlyContributions = useMemo(() => {
        const now = new Date();

        return paidContributions
            .filter((item) => {
                if (!item.paid_at) return false;

                const date = new Date(item.paid_at);

                return (
                    !Number.isNaN(date.getTime()) &&
                    date.getMonth() === now.getMonth() &&
                    date.getFullYear() === now.getFullYear()
                );
            })
            .reduce(
                (total, item) => total + Number(item.amount || 0),
                0
            );
    }, [paidContributions]);

    const monthlyTrend = useMemo(() => {
        const months = getSixMonths();

        paidContributions.forEach((item) => {
            if (!item.paid_at) return;

            const date = new Date(item.paid_at);

            if (Number.isNaN(date.getTime())) return;

            const matchingMonth = months.find(
                (month) =>
                    month.year === date.getFullYear() &&
                    month.month === date.getMonth()
            );

            if (matchingMonth) {
                matchingMonth.amount += Number(item.amount || 0);
            }
        });

        return months;
    }, [paidContributions]);

    const maximumMonthlyAmount = Math.max(
        ...monthlyTrend.map((month) => month.amount),
        0
    );

    const recentTransactions = useMemo(
        () =>
            [...contributions]
                .sort((a, b) => {
                    const dateA = new Date(getTransactionDate(a) || 0);
                    const dateB = new Date(getTransactionDate(b) || 0);

                    return dateB - dateA;
                })
                .slice(0, 5),
        [contributions]
    );

    const summaries = [
        {
            label: "Total Contributions",
            value: `KES ${formatAmount(totalContributions)}`,
            icon: "KSh",
        },
        {
            label: "Contributions This Month",
            value: `KES ${formatAmount(monthlyContributions)}`,
            icon: "◷",
        },
        {
            label: "Successful Transactions",
            value: paidContributions.length.toLocaleString("en-KE"),
            icon: "✓",
        },
    ];

    return (
        <div className={styles.page}>
            <section className={styles.welcome}>
                <div>
                    <span className={styles.eyebrow}>GIVING & FINANCE</span>
                    <h1>Your giving, your impact.</h1>
                    <p>
                        Welcome, {firstName}. Support the mission and stay
                        connected to your contribution history.
                    </p>
                </div>

                <div className={styles.welcomeIcon}>KSh</div>
            </section>

            <section className={styles.actions}>
                {actions.map((action) => (
                    <Link
                        href={action.href}
                        key={action.title}
                        className={`${styles.actionCard} ${
                            action.primary ? styles.primaryAction : ""
                        }`}
                    >
                        <span className={styles.actionIcon}>
                            {action.icon}
                        </span>

                        <div>
                            <h2>{action.title}</h2>
                            <p>{action.description}</p>
                        </div>

                        <span className={styles.arrow}>→</span>
                    </Link>
                ))}
            </section>

            <section className={styles.section}>
                <div className={styles.heading}>
                    <div>
                        <span className={styles.eyebrow}>YOUR OVERVIEW</span>
                        <h2>Giving summary</h2>
                    </div>

                    <span className={styles.period}>All time</span>
                </div>

                {error ? (
                    <div className={styles.message}>
                        Unable to calculate your giving summary.
                    </div>
                ) : (
                    <div className={styles.summaryGrid}>
                        {summaries.map((item) => (
                            <article
                                className={styles.summaryCard}
                                key={item.label}
                            >
                                <span className={styles.summaryIcon}>
                                    {item.icon}
                                </span>

                                <p>{item.label}</p>

                                <strong>
                                    {loading ? "—" : item.value}
                                </strong>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <section className={styles.section}>
                <div className={styles.heading}>
                    <div>
                        <span className={styles.eyebrow}>YOUR ACTIVITY</span>
                        <h2>Giving activity</h2>
                    </div>
                </div>

                <div className={styles.chartCard}>
                    <div className={styles.chartHeading}>
                        <div>
                            <h3>Contribution trends</h3>
                            <p>
                                Successful contributions over the last six
                                months.
                            </p>
                        </div>

                        <span className={styles.chartIcon}>⌁</span>
                    </div>

                    {loading ? (
                        <div className={styles.emptyChart}>
                            <strong>Loading giving activity...</strong>
                        </div>
                    ) : error ? (
                        <div className={styles.emptyChart}>
                            <strong>Giving activity unavailable</strong>
                            <p>{error}</p>
                        </div>
                    ) : paidContributions.length === 0 ? (
                        <div className={styles.emptyChart}>
                            <span>▥</span>
                            <strong>No successful contributions yet</strong>
                            <p>
                                Your giving trends will appear here after
                                your first successful contribution.
                            </p>
                        </div>
                    ) : (
                        <div className={styles.chart}>
                            {monthlyTrend.map((month) => {
                                const height =
                                    maximumMonthlyAmount > 0
                                        ? (month.amount /
                                              maximumMonthlyAmount) *
                                          100
                                        : 0;

                                return (
                                    <div
                                        className={styles.chartColumn}
                                        key={`${month.year}-${month.month}`}
                                    >
                                        <strong className={styles.barAmount}>
                                            {month.amount > 0
                                                ? formatAmount(month.amount)
                                                : "—"}
                                        </strong>

                                        <div className={styles.barArea}>
                                            <div
                                                className={styles.bar}
                                                style={{
                                                    height: `${Math.max(
                                                        height,
                                                        month.amount > 0
                                                            ? 4
                                                            : 0
                                                    )}%`,
                                                }}
                                                title={`KES ${formatAmount(
                                                    month.amount
                                                )}`}
                                            />
                                        </div>

                                        <span>{month.label}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </section>

            <section className={styles.section}>
                <div className={styles.heading}>
                    <div>
                        <span className={styles.eyebrow}>RECENT ACTIVITY</span>
                        <h2>Recent transactions</h2>
                    </div>

                    <Link
                        href="/dashboard/giving/transactions"
                        className={styles.viewLink}
                    >
                        View all →
                    </Link>
                </div>

                {loading ? (
                    <div className={styles.emptyTransactions}>
                        <div>
                            <strong>Loading transactions...</strong>
                            <p>
                                Retrieving your latest contribution activity.
                            </p>
                        </div>
                    </div>
                ) : error ? (
                    <div className={styles.message}>
                        Unable to retrieve your recent transactions.
                        <p>{error}</p>
                    </div>
                ) : recentTransactions.length === 0 ? (
                    <div className={styles.emptyTransactions}>
                        <span className={styles.emptyIcon}>↔</span>

                        <div>
                            <strong>No transactions yet</strong>
                            <p>
                                Your payment activity will appear here after
                                you make a contribution.
                            </p>
                        </div>

                        <Link
                            href="/dashboard/giving/give"
                            className={styles.giveLink}
                        >
                            Make your first contribution →
                        </Link>
                    </div>
                ) : (
                    <div className={styles.transactionsCard}>
                        {recentTransactions.map((item) => (
                            <div
                                className={styles.transaction}
                                key={item.reference}
                            >
                                <div className={styles.transactionIcon}>
                                    ↔
                                </div>

                                <div className={styles.transactionInfo}>
                                    <strong>
                                        {getCategoryLabel(item)}
                                    </strong>

                                    <span>
                                        {item.reference || "—"} ·{" "}
                                        {formatDate(
                                            getTransactionDate(item)
                                        )}
                                    </span>
                                </div>

                                <div className={styles.transactionAmount}>
                                    <strong>
                                        KES {formatAmount(item.amount)}
                                    </strong>

                                    <span
                                        className={`${styles.status} ${getStatusClass(
                                            item.status
                                        )}`}
                                    >
                                        {getStatusLabel(item.status)}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </section>

            <p className={styles.note}>
                Your contributions and transaction records are private to you.
            </p>
        </div>
    );
}