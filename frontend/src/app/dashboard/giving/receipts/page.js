"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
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

function getResults(data) {
    if (Array.isArray(data)) return data;
    return data.results || data.data || [];
}

function getCategoryLabel(item) {
    if (item.category === "CUSTOM") {
        return item.custom_category || "Other Contribution";
    }

    return CATEGORY_LABELS[item.category] || item.category;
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

function formatAmount(value) {
    return Number(value).toLocaleString("en-KE", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

export default function ReceiptsPage() {
    const [receipts, setReceipts] = useState([]);
    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("All categories");
    const [selected, setSelected] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        async function fetchReceipts() {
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
                        "Unable to retrieve your receipts."
                    );
                }

                const contributions = getResults(data);

                const issuedReceipts = contributions
                    .filter(
                        (item) =>
                            item.status === "PAID" &&
                            item.receipt_number
                    )
                    .map((item) => ({
                        receiptNumber: item.receipt_number,
                        reference: item.reference,
                        accountReference: item.account_reference || "—",
                        mpesaReceiptNumber: item.mpesa_receipt_number,
                        category: getCategoryLabel(item),
                        date: formatDate(item.paid_at),
                        amount: item.amount,
                        paymentMethod: item.payment_method,
                        status: item.status,
                    }));

                setReceipts(issuedReceipts);
                setError("");
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(
                        err.message ||
                        "Something went wrong while loading receipts."
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }

        fetchReceipts();

        return () => controller.abort();
    }, []);

    const categories = useMemo(
        () => [...new Set(receipts.map((receipt) => receipt.category))].sort(),
        [receipts]
    );

    const filteredReceipts = useMemo(() => {
        const query = search.trim().toLowerCase();

        return receipts.filter((receipt) => {
            const matchesSearch =
                !query ||
                [
                    receipt.receiptNumber,
                    receipt.reference,
                    receipt.accountReference,
                    receipt.mpesaReceiptNumber,
                    receipt.category,
                    receipt.date,
                    receipt.amount,
                ].some((value) =>
                    String(value || "").toLowerCase().includes(query)
                );

            return (
                matchesSearch &&
                (category === "All categories" ||
                    receipt.category === category)
            );
        });
    }, [receipts, search, category]);

    function clearFilters() {
        setSearch("");
        setCategory("All categories");
    }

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
                <span className={styles.eyebrow}>
                    GIVING & CONTRIBUTIONS
                </span>
                <h1>Receipts</h1>
                <p>
                    Access and keep records of receipts for your successful
                    contributions.
                </p>
            </header>

            <section className={styles.summary}>
                <div>
                    <span>Total receipts</span>
                    <strong>{loading ? "—" : receipts.length}</strong>
                </div>

                <div>
                    <span>Available receipts</span>
                    <strong>
                        {loading ? "—" : filteredReceipts.length}
                    </strong>
                </div>
            </section>

            <section className={styles.card}>
                <div className={styles.sectionHeader}>
                    <div>
                        <h2>Your receipts</h2>
                        <p>
                            Search and view your contribution receipts.
                        </p>
                    </div>

                    <span className={styles.count}>
                        {loading
                            ? "Loading..."
                            : `${filteredReceipts.length} records`}
                    </span>
                </div>

                <div className={styles.filters}>
                    <input
                        type="search"
                        placeholder="Search receipt, account number, reference, date or amount..."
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
                            <option key={item} value={item}>
                                {item}
                            </option>
                        ))}
                    </select>

                    <button type="button" onClick={clearFilters}>
                        Clear filters
                    </button>
                </div>

                {error && (
                    <div className={styles.empty} role="alert">
                        <h3>Unable to load receipts</h3>
                        <p>{error}</p>
                    </div>
                )}

                {!error && (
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
                                            <strong>
                                                {receipt.receiptNumber}
                                            </strong>
                                        </td>

                                        <td>{receipt.reference}</td>

                                        <td>{receipt.category}</td>

                                        <td>{receipt.date}</td>

                                        <td className={styles.amount}>
                                            KES {formatAmount(receipt.amount)}
                                        </td>

                                        <td>
                                            <button
                                                type="button"
                                                className={styles.viewButton}
                                                onClick={() =>
                                                    setSelected(receipt)
                                                }
                                            >
                                                View receipt
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>

                        {loading && (
                            <div className={styles.empty}>
                                <h3>Loading your receipts...</h3>
                                <p>
                                    Please wait while we retrieve your
                                    successfully verified contributions.
                                </p>
                            </div>
                        )}

                        {!loading && filteredReceipts.length === 0 && (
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
                                        : "Receipts will appear here after your contributions have been successfully verified and issued a receipt number."}
                                </p>

                                {receipts.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearFilters}
                                    >
                                        Clear filters
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </section>

            {selected && (
                <div
                    className={styles.overlay}
                    onClick={closeReceipt}
                >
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
                                <span className={styles.eyebrow}>
                                    UoNSDA CONNECT
                                </span>

                                <h2>Contribution Receipt</h2>

                                <p>Your Home far away from home</p>
                            </div>

                            <div className={styles.receiptAmount}>
                                <span>Amount received</span>

                                <strong>
                                    KES {formatAmount(selected.amount)}
                                </strong>
                            </div>

                            <div className={styles.receiptDetails}>
                                {[
                                    [
                                        "UoNSDA receipt number",
                                        selected.receiptNumber,
                                    ],
                                    [
                                        "Transaction reference",
                                        selected.reference,
                                    ],
                                    [
                                        "Paybill account number",
                                        selected.accountReference,
                                    ],
                                    [
                                        "M-Pesa transaction code",
                                        selected.mpesaReceiptNumber || "—",
                                    ],
                                    [
                                        "Contribution category",
                                        selected.category,
                                    ],
                                    ["Date", selected.date],
                                    [
                                        "Payment method",
                                        selected.paymentMethod === "MPESA"
                                            ? "M-Pesa"
                                            : selected.paymentMethod || "—",
                                    ],
                                    ["Payment status", "Successful"],
                                ].map(([label, value]) => (
                                    <div key={label}>
                                        <span>{label}</span>
                                        <strong>{value}</strong>
                                    </div>
                                ))}
                            </div>

                            <p className={styles.receiptNote}>
                                This receipt represents a successfully
                                verified contribution recorded by UoNSDA
                                Connect.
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