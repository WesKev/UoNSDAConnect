
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import styles from "./page.module.css";

const categories = [
    "Tithes",
    "Offerings",
    "Church Development",
    "Evangelism",
    "Welfare",
    "Special Projects",
    "Other",
];

// Only verified successful payments should be added here.
const receipts = [];

export default function ReceiptsPage() {
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("All categories");
    const [selected, setSelected] = useState(null);

    const filteredReceipts = useMemo(() => {
        const query = search.trim().toLowerCase();

        return receipts.filter((receipt) => {
            const matchesSearch =
                !query ||
                [
                    receipt.receiptNumber,
                    receipt.reference,
                    receipt.date,
                    receipt.amount,
                ].some((value) =>
                    String(value).toLowerCase().includes(query)
                );

            return (
                matchesSearch &&
                (category === "All categories" ||
                    receipt.category === category)
            );
        });
    }, [search, category]);

    function printReceipt() {
        window.print();
    }

    function closeReceipt() {
        setSelected(null);
    }

    return (
        <div className={styles.page}>
            <Link href="/dashboard/giving" className={styles.back}>
                ← Back to Giving & Finance
            </Link>

            <header className={styles.header}>
                <span className={styles.eyebrow}>GIVING & CONTRIBUTIONS</span>
                <h1>Receipts</h1>
                <p>
                    Access and keep records of receipts for your successful
                    contributions.
                </p>
            </header>

            <section className={styles.summary}>
                <div>
                    <span>Total receipts</span>
                    <strong>{receipts.length}</strong>
                </div>
                <div>
                    <span>Available receipts</span>
                    <strong>{filteredReceipts.length}</strong>
                </div>
            </section>

            <section className={styles.card}>
                <div className={styles.sectionHeader}>
                    <div>
                        <h2>Your receipts</h2>
                        <p>Search and view your contribution receipts.</p>
                    </div>
                    <span className={styles.count}>
                        {filteredReceipts.length} records
                    </span>
                </div>

                <div className={styles.filters}>
                    <input
                        type="search"
                        placeholder="Search receipt number, reference, date or amount..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        aria-label="Search receipts"
                    />

                    <select
                        value={category}
                        onChange={(event) => setCategory(event.target.value)}
                        aria-label="Filter receipts by category"
                    >
                        <option>All categories</option>
                        {categories.map((item) => (
                            <option key={item}>{item}</option>
                        ))}
                    </select>

                    <button
                        type="button"
                        onClick={() => {
                            setSearch("");
                            setCategory("All categories");
                        }}
                    >
                        Clear filters
                    </button>
                </div>

                <div className={styles.tableWrap}>
                    <table>
                        <thead>
                            <tr>
                                <th>Receipt number</th>
                                <th>Transaction reference</th>
                                <th>Category</th>
                                <th>Date</th>
                                <th>Amount</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredReceipts.map((receipt) => (
                                <tr key={receipt.receiptNumber}>
                                    <td>
                                        <strong>{receipt.receiptNumber}</strong>
                                    </td>
                                    <td>{receipt.reference}</td>
                                    <td>{receipt.category}</td>
                                    <td>{receipt.date}</td>
                                    <td className={styles.amount}>
                                        KES {Number(receipt.amount).toLocaleString("en-KE")}
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            className={styles.viewButton}
                                            onClick={() => setSelected(receipt)}
                                        >
                                            View receipt
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    {filteredReceipts.length === 0 && (
                        <div className={styles.empty}>
                            <div className={styles.emptyIcon}>▤</div>
                            <h3>
                                {receipts.length
                                    ? "No matching receipts"
                                    : "No receipts available yet"}
                            </h3>
                            <p>
                                {receipts.length
                                    ? "Try adjusting your search or category filter."
                                    : "Receipts will appear here after your contributions have been successfully verified."}
                            </p>
                            {receipts.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch("");
                                        setCategory("All categories");
                                    }}
                                >
                                    Clear filters
                                </button>
                            )}
                        </div>
                    )}
                </div>
            </section>

            {selected && (
                <div className={styles.overlay} onClick={closeReceipt}>
                    <section
                        className={styles.receipt}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className={styles.close}
                            onClick={closeReceipt}
                            aria-label="Close receipt"
                        >
                            ×
                        </button>

                        <div className={styles.receiptContent}>
                            <div className={styles.receiptHeader}>
                                <span className={styles.eyebrow}>UoNSDA CONNECT</span>
                                <h2>Contribution Receipt</h2>
                                <p>Your Home far away from home</p>
                            </div>

                            <div className={styles.receiptAmount}>
                                <span>Amount received</span>
                                <strong>
                                    KES {Number(selected.amount).toLocaleString("en-KE")}
                                </strong>
                            </div>

                            <div className={styles.receiptDetails}>
                                {[
                                    ["Receipt number", selected.receiptNumber],
                                    ["Transaction reference", selected.reference],
                                    ["Contribution category", selected.category],
                                    ["Date", selected.date],
                                    ["Payment method", "M-Pesa"],
                                    ["Payment status", "Successful"],
                                ].map(([label, value]) => (
                                    <div key={label}>
                                        <span>{label}</span>
                                        <strong>{value}</strong>
                                    </div>
                                ))}
                            </div>

                            <p className={styles.receiptNote}>
                                This receipt represents a successfully verified
                                contribution recorded by UoNSDA Connect.
                            </p>
                        </div>

                        <div className={styles.receiptActions}>
                            <button
                                type="button"
                                className={styles.printButton}
                                onClick={printReceipt}
                            >
                                Print / Save as PDF
                            </button>
                            <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={closeReceipt}
                            >
                                Close
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </div>
    );
}
