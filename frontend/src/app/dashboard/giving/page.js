
"use client";

import Link from "next/link";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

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

const summaries = [
    { label: "Total Contributions", value: "—", icon: "₦" },
    { label: "Contributions This Month", value: "—", icon: "◷" },
    { label: "Successful Transactions", value: "—", icon: "✓" },
];

export default function GivingDashboard() {
    const { user } = useDashboard();

    const firstName = user?.first_name || "Member";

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
                <div className={styles.welcomeIcon}>₦</div>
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
                        <span className={styles.actionIcon}>{action.icon}</span>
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

                <div className={styles.summaryGrid}>
                    {summaries.map((item) => (
                        <article className={styles.summaryCard} key={item.label}>
                            <span className={styles.summaryIcon}>{item.icon}</span>
                            <p>{item.label}</p>
                            <strong>{item.value}</strong>
                        </article>
                    ))}
                </div>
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
                            <p>Your giving activity over time.</p>
                        </div>
                        <span className={styles.chartIcon}>⌁</span>
                    </div>
                    <div className={styles.emptyChart}>
                        <span>▥</span>
                        <strong>Your giving chart will appear here</strong>
                        <p>
                            Once you make contributions, you will see your
                            giving activity visualised here.
                        </p>
                    </div>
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

                <div className={styles.emptyTransactions}>
                    <span className={styles.emptyIcon}>↔</span>
                    <div>
                        <strong>No transactions yet</strong>
                        <p>
                            Your completed contributions and payment activity
                            will appear here.
                        </p>
                    </div>
                    <Link href="/dashboard/giving/give" className={styles.giveLink}>
                        Make your first contribution →
                    </Link>
                </div>
            </section>

            <p className={styles.note}>
                Your contributions and transaction records are private to you.
            </p>
        </div>
    );
}
