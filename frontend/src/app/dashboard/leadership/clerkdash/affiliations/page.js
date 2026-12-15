"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../../../dashboard-context";
import styles from "./affiliations.module.css";

const API_BASE = "/backend-api/v1";

function isTechnicalAdmin(user, access) {
    return (
        user?.is_staff === true ||
        user?.is_superuser === true ||
        access?.is_technical_admin === true
    );
}

function getClerkAppointments(appointments) {
    return (appointments || []).filter(
        (appointment) =>
            appointment?.is_current === true &&
            ["OVERALL_CHURCH_CLERK", "CAMPUS_CLERK"].includes(
                appointment?.role
            )
    );
}

function getErrorMessage(data, fallback) {
    if (data?.detail) return data.detail;
    if (data?.error) return data.error;

    if (data && typeof data === "object") {
        for (const value of Object.values(data)) {
            if (Array.isArray(value) && value.length) {
                return String(value[0]);
            }

            if (typeof value === "string") {
                return value;
            }
        }
    }

    return fallback;
}

async function parseResponse(response) {
    const text = await response.text();

    if (!text) return {};

    try {
        return JSON.parse(text);
    } catch {
        return { detail: text };
    }
}

function getApplicantName(application) {
    return [
        application?.applicant_first_name,
        application?.applicant_last_name,
    ]
        .filter(Boolean)
        .join(" ") || "Unnamed applicant";
}

function formatDate(value) {
    if (!value) return "Not available";

    return new Date(value).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function formatStatus(status) {
    return (status || "UNKNOWN")
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function ClerkAffiliationsPage() {
    const { user, access, leadershipAppointments = [] } = useDashboard();

    const technicalAdmin = isTechnicalAdmin(user, access);

    const clerkAppointments = useMemo(
        () => getClerkAppointments(leadershipAppointments),
        [leadershipAppointments]
    );

    const canAccess =
        technicalAdmin || clerkAppointments.length > 0;

    const [applications, setApplications] = useState([]);
    const [yearGroups, setYearGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("ALL");
    const [selectedApplication, setSelectedApplication] = useState(null);
    const [decisionNote, setDecisionNote] = useState("");
    const [selectedYearGroup, setSelectedYearGroup] = useState("");
    const [processing, setProcessing] = useState(false);

    const isOverallClerk = clerkAppointments.some(
        (appointment) => appointment.role === "OVERALL_CHURCH_CLERK"
    );

    /*
     * APPLICATIONS AND YEAR GROUPS ARE LOADED INDEPENDENTLY.
     *
     * A Year Groups endpoint failure must never prevent the
     * affiliation applications queue from loading.
     */

    const loadData = useCallback(async () => {
        const token = sessionStorage.getItem("authToken");

        if (!token) {
            throw new Error(
                "Your session has expired. Please sign in again."
            );
        }

        const headers = {
            Authorization: `Token ${token}`,
        };

        // 1. AFFILIATION APPLICATIONS

        try {
            const applicationsResponse = await fetch(
                `${API_BASE}/leadership/review/applications/`,
                {
                    method: "GET",
                    headers,
                    cache: "no-store",
                }
            );

            const applicationsData = await parseResponse(
                applicationsResponse
            );

            if (!applicationsResponse.ok) {
                const message = getErrorMessage(
                    applicationsData,
                    "The server could not retrieve affiliation applications."
                );

                throw new Error(
                    `HTTP ${applicationsResponse.status}: ${message}`
                );
            }

            const applicationList = Array.isArray(applicationsData)
                ? applicationsData
                : applicationsData.results || [];

            setApplications(applicationList);

            console.info(
                "Affiliation applications loaded:",
                applicationList.length
            );
        } catch (err) {
            console.error(
                "AFFILIATION APPLICATIONS REQUEST FAILED:",
                err
            );

            setApplications([]);

            throw new Error(
                `Unable to retrieve affiliation applications: ${err.message}`
            );
        }

        // 2. YEAR GROUPS
        // This request is deliberately independent.

        try {
            const yearGroupsResponse = await fetch(
                `${API_BASE}/public/year-groups/`,
                {
                    method: "GET",
                    headers,
                    cache: "no-store",
                }
            );

            const yearGroupsData = await parseResponse(
                yearGroupsResponse
            );

            if (!yearGroupsResponse.ok) {
                throw new Error(
                    `HTTP ${yearGroupsResponse.status}: ${getErrorMessage(
                        yearGroupsData,
                        "Unable to retrieve Year Groups."
                    )}`
                );
            }

            const groupList = Array.isArray(yearGroupsData)
                ? yearGroupsData
                : yearGroupsData.results || [];

            setYearGroups(groupList);

            console.info(
                "Year Groups loaded:",
                groupList.length
            );
        } catch (err) {
            console.error(
                "YEAR GROUPS REQUEST FAILED:",
                err
            );

            setYearGroups([]);
        }
    }, []);

    const refreshApplications = useCallback(async () => {
        setError("");
        setLoading(true);

        try {
            await loadData();
        } catch (err) {
            setError(
                err.message || "Unable to load the review queue."
            );
        } finally {
            setLoading(false);
        }
    }, [loadData]);

    useEffect(() => {
        if (canAccess) {
            refreshApplications();
        } else {
            setLoading(false);
        }
    }, [canAccess, refreshApplications]);

    const filteredApplications = useMemo(() => {
        const query = search.trim().toLowerCase();

        return applications.filter((application) => {
            const matchesStatus =
                statusFilter === "ALL" ||
                application.status === statusFilter;

            const searchableText = [
                getApplicantName(application),
                application.applicant_email,
                application.applicant_phone,
                application.church_campus_name,
                application.study_campus_name,
                application.other_study_campus,
                application.previous_campus_name,
                application.requested_affiliation,
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return (
                matchesStatus &&
                (!query || searchableText.includes(query))
            );
        });
    }, [applications, search, statusFilter]);

    const submittedCount = applications.filter(
        (application) => application.status === "SUBMITTED"
    ).length;

    const underReviewCount = applications.filter(
        (application) => application.status === "UNDER_REVIEW"
    ).length;

    const closeDetails = () => {
        setSelectedApplication(null);
        setDecisionNote("");
        setSelectedYearGroup("");
    };

    async function performAction(action) {
        if (!selectedApplication || processing) return;

        if (action === "decline" && !decisionNote.trim()) {
            setError(
                "A decision note is required when declining an application."
            );
            return;
        }

        if (
            action === "approve" &&
            selectedApplication.requested_affiliation === "STUDENT" &&
            !selectedYearGroup
        ) {
            setError(
                "Select a Year Group before approving this student application."
            );
            return;
        }

        setProcessing(true);
        setError("");
        setNotice("");

        try {
            const token = sessionStorage.getItem("authToken");

            const endpoint =
                action === "approve"
                    ? "approve"
                    : action === "decline"
                        ? "decline"
                        : "under-review";

            const body =
                action === "approve"
                    ? {
                        ...(selectedYearGroup
                            ? { year_group: selectedYearGroup }
                            : {}),
                        ...(decisionNote.trim()
                            ? { decision_note: decisionNote.trim() }
                            : {}),
                    }
                    : action === "decline"
                        ? {
                            decision_note: decisionNote.trim(),
                        }
                        : {};

            const response = await fetch(
                `${API_BASE}/leadership/review/applications/${selectedApplication.id}/${endpoint}/`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Token ${token}`,
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(body),
                }
            );

            const data = await parseResponse(response);

            if (!response.ok) {
                throw new Error(
                    getErrorMessage(
                        data,
                        "The requested action could not be completed."
                    )
                );
            }

            const messages = {
                approve: "Application approved successfully.",
                decline: "Application declined successfully.",
                "under-review": "Application marked as under review.",
            };

            setNotice(messages[action]);

            closeDetails();

            await loadData();
        } catch (err) {
            setError(
                err.message || "The action could not be completed."
            );
        } finally {
            setProcessing(false);
        }
    }

    if (!canAccess) {
        return (
            <main className={styles.page}>
                <div className={styles.restricted}>
                    <h1>Access restricted</h1>

                    <p>
                        Affiliation application review is available to
                        appointed Church Clerks and technical administrators.
                    </p>

                    <Link href="/dashboard/leadership">
                        Return to Leadership
                    </Link>
                </div>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <div className={styles.topNavigation}>
                <Link href="/dashboard/leadership/clerkdash">
                    ← Clerk Dashboard
                </Link>

                <span>Affiliation Applications</span>
            </div>

            <header className={styles.header}>
                <div>
                    <p className={styles.eyebrow}>
                        CHURCH ADMINISTRATION
                    </p>

                    <h1>Affiliation Applications</h1>

                    <p>
                        Review applications, assess applicant details,
                        and record your decisions.
                    </p>
                </div>

                <button
                    type="button"
                    className={styles.refreshButton}
                    onClick={refreshApplications}
                    disabled={loading}
                >
                    {loading ? "Refreshing…" : "↻ Refresh"}
                </button>
            </header>

            <div className={styles.scopeNotice}>
                <span className={styles.scopeDot} />

                {technicalAdmin
                    ? "Organisation-wide review access"
                    : isOverallClerk
                        ? "Reviewing applications across the organisation"
                        : "Reviewing student applications for your appointed campus"}
            </div>

            <section className={styles.stats}>
                <article>
                    <span>Total applications</span>
                    <strong>
                        {loading ? "—" : applications.length}
                    </strong>
                </article>

                <article>
                    <span>Awaiting review</span>
                    <strong>
                        {loading ? "—" : submittedCount}
                    </strong>
                </article>

                <article>
                    <span>Under review</span>
                    <strong>
                        {loading ? "—" : underReviewCount}
                    </strong>
                </article>
            </section>

            {error && (
                <div className={styles.errorNotice}>
                    {error}

                    <button
                        type="button"
                        onClick={() => setError("")}
                    >
                        ×
                    </button>
                </div>
            )}

            {notice && (
                <div className={styles.successNotice}>
                    {notice}

                    <button
                        type="button"
                        onClick={() => setNotice("")}
                    >
                        ×
                    </button>
                </div>
            )}

            <section className={styles.queue}>
                <div className={styles.queueHeading}>
                    <div>
                        <h2>Review queue</h2>

                        <p>
                            Applications awaiting a decision or
                            currently being assessed.
                        </p>
                    </div>

                    <span className={styles.queueCount}>
                        {filteredApplications.length} applications
                    </span>
                </div>

                <div className={styles.filters}>
                    <input
                        type="search"
                        placeholder="Search name, email, campus or phone..."
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                        aria-label="Search applications"
                    />

                    <select
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filter by application status"
                    >
                        <option value="ALL">All statuses</option>
                        <option value="SUBMITTED">Submitted</option>
                        <option value="UNDER_REVIEW">Under review</option>
                    </select>
                </div>

                {loading ? (
                    <div className={styles.emptyState}>
                        Loading applications…
                    </div>
                ) : filteredApplications.length === 0 ? (
                    <div className={styles.emptyState}>
                        <div className={styles.emptyIcon}>✓</div>

                        <h3>No applications found</h3>

                        <p>
                            There are no applications matching your
                            current search and filters.
                        </p>
                    </div>
                ) : (
                    <div className={styles.applicationList}>
                        {filteredApplications.map((application) => (
                            <article
                                className={styles.applicationCard}
                                key={application.id}
                            >
                                <div className={styles.applicantIdentity}>
                                    <div className={styles.avatar}>
                                        {getApplicantName(application)
                                            .charAt(0)
                                            .toUpperCase()}
                                    </div>

                                    <div>
                                        <h3>
                                            {getApplicantName(application)}
                                        </h3>

                                        <span>
                                            {application.applicant_email ||
                                                "No email provided"}
                                        </span>

                                        <span>
                                            {application.applicant_phone ||
                                                "No phone provided"}
                                        </span>
                                    </div>
                                </div>

                                <div className={styles.applicationMeta}>
                                    <span className={styles.metaLabel}>
                                        Application type
                                    </span>

                                    <strong>
                                        {application.requested_affiliation ||
                                            "Not specified"}
                                    </strong>
                                </div>

                                <div className={styles.applicationMeta}>
                                    <span className={styles.metaLabel}>
                                        Church campus
                                    </span>

                                    <strong>
                                        {application.church_campus_name ||
                                            "Not specified"}
                                    </strong>
                                </div>

                                <div className={styles.applicationMeta}>
                                    <span className={styles.metaLabel}>
                                        Submitted
                                    </span>

                                    <strong>
                                        {formatDate(application.submitted_at)}
                                    </strong>
                                </div>

                                <div className={styles.applicationActions}>
                                    <span
                                        className={`${styles.statusBadge} ${
                                            application.status === "UNDER_REVIEW"
                                                ? styles.underReview
                                                : styles.submitted
                                        }`}
                                    >
                                        {formatStatus(application.status)}
                                    </span>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSelectedApplication(application);
                                            setDecisionNote(
                                                application.decision_note || ""
                                            );
                                            setSelectedYearGroup(
                                                application.requested_year_group || ""
                                            );
                                            setError("");
                                        }}
                                    >
                                        Review application →
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            {selectedApplication && (
                <div
                    className={styles.modalBackdrop}
                    role="presentation"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !processing
                        ) {
                            closeDetails();
                        }
                    }}
                >
                    <section
                        className={styles.reviewPanel}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="review-title"
                    >
                        <div className={styles.reviewHeader}>
                            <div>
                                <p className={styles.eyebrow}>
                                    APPLICATION REVIEW
                                </p>

                                <h2 id="review-title">
                                    {getApplicantName(selectedApplication)}
                                </h2>

                                <span>
                                    Application #{selectedApplication.id}
                                </span>
                            </div>

                            <button
                                type="button"
                                className={styles.closeButton}
                                onClick={closeDetails}
                                disabled={processing}
                                aria-label="Close application details"
                            >
                                ×
                            </button>
                        </div>

                        <div className={styles.detailGrid}>
                            <Detail
                                label="Application type"
                                value={selectedApplication.requested_affiliation}
                            />

                            <Detail
                                label="Email"
                                value={selectedApplication.applicant_email}
                            />

                            <Detail
                                label="Phone"
                                value={selectedApplication.applicant_phone}
                            />

                            <Detail
                                label="Gender category"
                                value={selectedApplication.gender_category}
                            />

                            <Detail
                                label="Church campus"
                                value={selectedApplication.church_campus_name}
                            />

                            <Detail
                                label={
                                    selectedApplication.other_study_campus
                                        ? "Study institution"
                                        : "Study campus"
                                }
                                value={
                                    selectedApplication.study_campus_name ||
                                    selectedApplication.other_study_campus
                                }
                            />

                            <Detail
                                label="Previous campus"
                                value={selectedApplication.previous_campus_name}
                            />

                            <Detail
                                label="Requested Year Group"
                                value={selectedApplication.requested_year_group_name}
                            />

                            <Detail
                                label="Graduation year"
                                value={selectedApplication.graduation_year}
                            />

                            <Detail
                                label="Submitted"
                                value={formatDate(selectedApplication.submitted_at)}
                            />

                            <Detail
                                label="Status"
                                value={formatStatus(selectedApplication.status)}
                            />
                        </div>

                        <div className={styles.additionalInformation}>
                            <h3>Additional information</h3>

                            <p>
                                {selectedApplication.additional_information ||
                                    "The applicant did not provide additional information."}
                            </p>
                        </div>

                        {selectedApplication.decision_note && (
                            <div className={styles.additionalInformation}>
                                <h3>Previous decision note</h3>

                                <p>
                                    {selectedApplication.decision_note}
                                </p>
                            </div>
                        )}

                        {selectedApplication.requested_affiliation ===
                            "STUDENT" && (
                            <div className={styles.formGroup}>
                                <label htmlFor="year-group">
                                    Assign Year Group
                                </label>

                                <select
                                    id="year-group"
                                    value={selectedYearGroup}
                                    onChange={(event) =>
                                        setSelectedYearGroup(event.target.value)
                                    }
                                >
                                    <option value="">
                                        Select Year Group
                                    </option>

                                    {yearGroups.map((group) => (
                                        <option
                                            key={group.id}
                                            value={group.id}
                                        >
                                            {group.name || group.title}
                                        </option>
                                    ))}
                                </select>

                                <small>
                                    Select the appropriate Year Group when
                                    approving this student application.
                                </small>
                            </div>
                        )}

                        <div className={styles.formGroup}>
                            <label htmlFor="decision-note">
                                Decision note
                                {selectedApplication.requested_affiliation !==
                                    "STUDENT" && " (optional)"}
                            </label>

                            <textarea
                                id="decision-note"
                                rows={3}
                                value={decisionNote}
                                onChange={(event) =>
                                    setDecisionNote(event.target.value)
                                }
                                placeholder="Record relevant observations or explain your decision..."
                            />

                            {selectedApplication.status === "SUBMITTED" && (
                                <small>
                                    A decision note is mandatory when
                                    declining an application.
                                </small>
                            )}
                        </div>

                        <div className={styles.decisionActions}>
                            <button
                                type="button"
                                className={styles.underReviewButton}
                                onClick={() =>
                                    performAction("under-review")
                                }
                                disabled={processing}
                            >
                                Mark under review
                            </button>

                            <button
                                type="button"
                                className={styles.declineButton}
                                onClick={() =>
                                    performAction("decline")
                                }
                                disabled={processing}
                            >
                                Decline
                            </button>

                            <button
                                type="button"
                                className={styles.approveButton}
                                onClick={() =>
                                    performAction("approve")
                                }
                                disabled={processing}
                            >
                                {processing
                                    ? "Processing…"
                                    : "Approve application"}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}

function Detail({ label, value }) {
    return (
        <div className={styles.detailItem}>
            <span>{label}</span>
            <strong>{value || "Not provided"}</strong>
        </div>
    );
}