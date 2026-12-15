"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import styles from "./audit.module.css";

const API_BASE = "/backend-api/v1";
const REFRESH_INTERVAL = 10000;

const ACTION_LABELS = {
    SUBMITTED: "Submitted",
    UNDER_REVIEW: "Under Review",
    APPROVED: "Approved",
    DECLINED: "Declined",
    WITHDRAWN: "Withdrawn",
    REVERSED: "Reversed",
    REOPENED: "Reopened",
    REVOKED: "Revoked",
    APPOINTED: "Appointed",
    MODIFIED: "Modified",
    ENDED: "Ended",
    REINSTATED: "Reinstated",
};

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getActionLabel(action) {
    return ACTION_LABELS[action] || action?.replaceAll("_", " ") || "Activity";
}

function getStatusLabel(status) {
    return status?.replaceAll("_", " ") || "—";
}

function getErrorMessage(data, fallback) {
    if (data?.detail) return data.detail;
    if (data?.message) return data.message;
    return fallback;
}

export default function ClerkAuditPage() {
    const [activeTab, setActiveTab] = useState("affiliations");
    const [search, setSearch] = useState("");
    const [action, setAction] = useState("");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");

    const [affiliationEvents, setAffiliationEvents] = useState([]);
    const [appointmentEvents, setAppointmentEvents] = useState([]);

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [count, setCount] = useState(0);
    const [lastUpdated, setLastUpdated] = useState(null);
    const [autoRefresh, setAutoRefresh] = useState(true);

    const requestRef = useRef(null);
    const loadingRef = useRef(false);
    const mountedRef = useRef(true);

    const loadAudit = useCallback(async (manual = false) => {
        // Prevent overlapping requests.
        if (loadingRef.current) return;

        const controller = new AbortController();
        requestRef.current = controller;
        loadingRef.current = true;

        if (mountedRef.current) {
            setLoading(true);

            if (manual) {
                setError("");
            }
        }

        try {
            const token = sessionStorage.getItem("authToken");

            if (!token) {
                throw new Error(
                    "Your session has expired. Please sign in again."
                );
            }

            const params = new URLSearchParams();

            if (search.trim()) {
                params.set("search", search.trim());
            }

            if (action) {
                params.set("action", action);
            }

            if (activeTab === "appointments") {
                if (dateFrom) params.set("date_from", dateFrom);
                if (dateTo) params.set("date_to", dateTo);
            }

            const endpoint =
                activeTab === "affiliations"
                    ? "/leadership/review/history/"
                    : "/church/department-appointment-audit/";

            const response = await fetch(
                `${API_BASE}${endpoint}?${params.toString()}`,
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
                    getErrorMessage(
                        data,
                        "Unable to load audit history."
                    )
                );
            }

            const results = Array.isArray(data)
                ? data
                : data.results || [];

            if (!mountedRef.current || controller.signal.aborted) return;

            if (activeTab === "affiliations") {
                setAffiliationEvents(results);
            } else {
                setAppointmentEvents(results);
            }

            setCount(
                typeof data.count === "number"
                    ? data.count
                    : results.length
            );

            setLastUpdated(new Date());
            setError("");
        } catch (err) {
            if (err.name === "AbortError") return;

            console.error("Audit history loading failed:", err);

            if (mountedRef.current) {
                setError(err.message || "Unable to load audit history.");
            }
        } finally {
            loadingRef.current = false;

            if (mountedRef.current) {
                setLoading(false);
            }
        }
    }, [activeTab, search, action, dateFrom, dateTo]);

    // Initial load and reload whenever filters or tab change.
    useEffect(() => {
        const timer = setTimeout(() => {
            loadAudit();
        }, 150);

        return () => {
            clearTimeout(timer);
        };
    }, [loadAudit]);

    // Automatic refresh every 10 seconds.
    useEffect(() => {
        if (!autoRefresh) return;

        const interval = setInterval(() => {
            loadAudit();
        }, REFRESH_INTERVAL);

        return () => clearInterval(interval);
    }, [autoRefresh, loadAudit]);

    // Abort outstanding requests when leaving the page.
    useEffect(() => {
        mountedRef.current = true;

        return () => {
            mountedRef.current = false;
            requestRef.current?.abort();
        };
    }, []);

    const affiliationActions = [
        ["SUBMITTED", "Submitted"],
        ["UNDER_REVIEW", "Under Review"],
        ["APPROVED", "Approved"],
        ["DECLINED", "Declined"],
        ["WITHDRAWN", "Withdrawn"],
        ["REVERSED", "Reversed"],
        ["REOPENED", "Reopened"],
        ["REVOKED", "Revoked"],
    ];

    const appointmentActions = [
        ["APPOINTED", "Appointed"],
        ["MODIFIED", "Modified"],
        ["ENDED", "Ended"],
        ["REVERSED", "Reversed"],
        ["REINSTATED", "Reinstated"],
    ];

    const events =
        activeTab === "affiliations"
            ? affiliationEvents
            : appointmentEvents;

    const filteredEvents =
        activeTab === "affiliations"
            ? events.filter((event) => {
                  const eventDate = event.created_at
                      ? new Date(event.created_at)
                      : null;

                  if (!eventDate || Number.isNaN(eventDate.getTime())) {
                      return !dateFrom && !dateTo;
                  }

                  if (
                      dateFrom &&
                      eventDate < new Date(`${dateFrom}T00:00:00`)
                  ) {
                      return false;
                  }

                  if (
                      dateTo &&
                      eventDate > new Date(`${dateTo}T23:59:59`)
                  ) {
                      return false;
                  }

                  return true;
              })
            : events;

    return (
        <main className={styles.page}>
            <div className={styles.header}>
                <div>
                    <Link
                        href="/dashboard/leadership/clerkdash/"
                        className={styles.breadcrumb}
                    >
                        Clerk Dashboard
                    </Link>

                    <span className={styles.divider}>/</span>

                    <span className={styles.current}>
                        Audit Register
                    </span>

                    <p className={styles.eyebrow}>
                        CHURCH ADMINISTRATION
                    </p>

                    <h1>Audit & Activity Register</h1>

                    <p className={styles.subtitle}>
                        Review recorded decisions and leadership appointment
                        changes. Track the responsible person, affected
                        member, timestamp and reason.
                    </p>
                </div>

                <Link
                    href="/dashboard/leadership/clerkdash/"
                    className={styles.backButton}
                >
                    ← Clerk Dashboard
                </Link>
            </div>

            <section className={styles.summary}>
                <div>
                    <span>Records in current view</span>
                    <strong>{loading ? "…" : count}</strong>
                </div>

                <div>
                    <span>Register</span>
                    <strong>
                        {activeTab === "affiliations"
                            ? "Affiliations"
                            : "Appointments"}
                    </strong>
                </div>
            </section>

            {/* Automatic refresh controls */}
            <section className={styles.filterPanel}>
                <div className={styles.searchField}>
                    <label htmlFor="audit-search">Search records</label>
                    <input
                        id="audit-search"
                        type="search"
                        placeholder="Search member, Clerk, email or reason..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>

                <div className={styles.filterField}>
                    <label htmlFor="audit-action">Action</label>
                    <select
                        id="audit-action"
                        value={action}
                        onChange={(event) => setAction(event.target.value)}
                    >
                        <option value="">All actions</option>

                        {(activeTab === "affiliations"
                            ? affiliationActions
                            : appointmentActions
                        ).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className={styles.filterField}>
                    <label htmlFor="audit-from">From</label>
                    <input
                        id="audit-from"
                        type="date"
                        value={dateFrom}
                        onChange={(event) => setDateFrom(event.target.value)}
                    />
                </div>

                <div className={styles.filterField}>
                    <label htmlFor="audit-to">To</label>
                    <input
                        id="audit-to"
                        type="date"
                        value={dateTo}
                        onChange={(event) => setDateTo(event.target.value)}
                    />
                </div>

                <button
                    type="button"
                    className={styles.refreshButton}
                    onClick={() => loadAudit(true)}
                    disabled={loading}
                >
                    {loading ? "Loading..." : "↻ Refresh"}
                </button>
            </section>

            <section className={styles.refreshStatus}>
                <span
                    className={`${styles.refreshIndicator} ${
                        autoRefresh ? styles.refreshActive : ""
                    }`}
                />

                <span>
                    {autoRefresh
                        ? "Automatic refresh enabled · Every 10 seconds"
                        : "Automatic refresh paused"}
                </span>

                <button
                    type="button"
                    onClick={() => setAutoRefresh((previous) => !previous)}
                >
                    {autoRefresh ? "Pause auto-refresh" : "Enable auto-refresh"}
                </button>

                {lastUpdated && (
                    <span className={styles.lastUpdated}>
                        Last updated: {formatDate(lastUpdated)}
                    </span>
                )}
            </section>

            <div className={styles.tabs}>
                <button
                    type="button"
                    className={
                        activeTab === "affiliations"
                            ? styles.activeTab
                            : ""
                    }
                    onClick={() => {
                        setActiveTab("affiliations");
                        setAction("");
                    }}
                >
                    Affiliation History
                </button>

                <button
                    type="button"
                    className={
                        activeTab === "appointments"
                            ? styles.activeTab
                            : ""
                    }
                    onClick={() => {
                        setActiveTab("appointments");
                        setAction("");
                    }}
                >
                    Leadership Appointment History
                </button>
            </div>

            {error && (
                <div className={styles.errorNotice}>
                    <span>{error}</span>

                    <button
                        type="button"
                        onClick={() => loadAudit(true)}
                    >
                        Retry
                    </button>
                </div>
            )}

            <section className={styles.recordsSection}>
                <div className={styles.recordsHeading}>
                    <div>
                        <h2>
                            {activeTab === "affiliations"
                                ? "Affiliation activity"
                                : "Leadership appointment activity"}
                        </h2>

                        <p>
                            {activeTab === "affiliations"
                                ? "Application review and membership decisions."
                                : "Department leadership appointment records."}
                        </p>
                    </div>

                    <span className={styles.recordCount}>
                        {filteredEvents.length} displayed
                    </span>
                </div>

                {loading && filteredEvents.length === 0 ? (
                    <div className={styles.emptyState}>
                        Loading audit history...
                    </div>
                ) : filteredEvents.length === 0 ? (
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>◷</span>
                        <h3>No audit records found</h3>
                        <p>
                            No records match the selected filters, or no
                            activity has been recorded in this register.
                        </p>
                    </div>
                ) : (
                    <div className={styles.eventList}>
                        {filteredEvents.map((event) => {
                            const affiliation =
                                activeTab === "affiliations";

                            const actor = affiliation
                                ? event.actor_name
                                : event.actor?.name;

                            const affectedMember = affiliation
                                ? event.applicant_name
                                : event.appointee?.name;

                            const email = affiliation
                                ? event.actor_email
                                : event.actor?.email;

                            const actionName = getActionLabel(event.action);

                            return (
                                <article
                                    className={styles.eventCard}
                                    key={`${activeTab}-${event.id}`}
                                >
                                    <div className={styles.eventTop}>
                                        <div>
                                            <span
                                                className={`${styles.actionBadge} ${
                                                    styles[
                                                        `action_${event.action}`
                                                    ] || ""
                                                }`}
                                            >
                                                {actionName}
                                            </span>

                                            <h3>
                                                {affectedMember ||
                                                    "Member not identified"}
                                            </h3>

                                            <p className={styles.eventType}>
                                                {affiliation
                                                    ? `Affiliation · ${event.application_type || "Membership"} · Application #${event.application}`
                                                    : `Department · ${
                                                          event.department?.name ||
                                                          "Department"
                                                      } · ${
                                                          event.role?.replaceAll(
                                                              "_",
                                                              " "
                                                          ) || "Appointment"
                                                      }`}
                                            </p>
                                        </div>

                                        <time>
                                            {formatDate(event.created_at)}
                                        </time>
                                    </div>

                                    <div className={styles.eventDetails}>
                                        <div>
                                            <span>Recorded by</span>
                                            <strong>{actor || "Unknown"}</strong>
                                            {email && <small>{email}</small>}
                                        </div>

                                        {!affiliation && (
                                            <div>
                                                <span>Scope</span>
                                                <strong>
                                                    {event.unit?.scope ===
                                                    "OVERALL"
                                                        ? "Overall"
                                                        : event.unit?.campus_name ||
                                                          "Campus"}
                                                </strong>
                                            </div>
                                        )}

                                        {affiliation && (
                                            <div>
                                                <span>Status transition</span>
                                                <strong>
                                                    {getStatusLabel(
                                                        event.previous_status
                                                    )}{" "}
                                                    →{" "}
                                                    {getStatusLabel(
                                                        event.new_status
                                                    )}
                                                </strong>
                                            </div>
                                        )}

                                        {!affiliation && (
                                            <div>
                                                <span>Spiritual Year</span>
                                                <strong>
                                                    {event.spiritual_year || "—"}
                                                </strong>
                                            </div>
                                        )}
                                    </div>

                                    <div className={styles.reason}>
                                        <span>Recorded reason / notes</span>
                                        <p>
                                            {event.reason ||
                                                "No reason was recorded."}
                                        </p>
                                    </div>

                                    {!affiliation &&
                                        (Object.keys(
                                            event.before_state || {}
                                        ).length > 0 ||
                                            Object.keys(
                                                event.after_state || {}
                                            ).length > 0) && (
                                            <details className={styles.stateDetails}>
                                                <summary>
                                                    View recorded changes
                                                </summary>

                                                <div className={styles.stateGrid}>
                                                    <div>
                                                        <h4>Before</h4>
                                                        <pre>
                                                            {JSON.stringify(
                                                                event.before_state,
                                                                null,
                                                                2
                                                            )}
                                                        </pre>
                                                    </div>

                                                    <div>
                                                        <h4>After</h4>
                                                        <pre>
                                                            {JSON.stringify(
                                                                event.after_state,
                                                                null,
                                                                2
                                                            )}
                                                        </pre>
                                                    </div>
                                                </div>
                                            </details>
                                        )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>
        </main>
    );
}