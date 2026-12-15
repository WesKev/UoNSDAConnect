"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../../dashboard-context";
import styles from "./clerkdash.module.css";

const API_BASE = "/backend-api/v1";

function isTechnicalAdmin(user, access) {
    return (
        user?.is_staff === true ||
        user?.is_superuser === true ||
        access?.is_technical_admin === true
    );
}

function getCurrentClerkAppointments(appointments) {
    return (appointments || []).filter(
        (appointment) =>
            appointment?.is_current === true &&
            ["OVERALL_CHURCH_CLERK", "CAMPUS_CLERK"].includes(
                appointment?.role
            )
    );
}

function getAppointmentCampus(appointment) {
    return (
        appointment?.campus_name ||
        appointment?.campus?.name ||
        appointment?.campus?.campus_name ||
        "Assigned campus"
    );
}

export default function ClerkDashboardPage() {
    const { user, access, leadershipAppointments = [] } = useDashboard();

    const [applications, setApplications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const technicalAdmin = isTechnicalAdmin(user, access);

    const clerkAppointments = useMemo(
        () => getCurrentClerkAppointments(leadershipAppointments),
        [leadershipAppointments]
    );

    const isOverallClerk = clerkAppointments.some(
        (appointment) => appointment.role === "OVERALL_CHURCH_CLERK"
    );

    const isCampusClerk = clerkAppointments.some(
        (appointment) => appointment.role === "CAMPUS_CLERK"
    );

    const canAccess = technicalAdmin || isOverallClerk || isCampusClerk;

    const campusNames = [
        ...new Set(
            clerkAppointments
                .filter((appointment) => appointment.role === "CAMPUS_CLERK")
                .map(getAppointmentCampus)
        ),
    ];

    useEffect(() => {
        if (!canAccess) {
            setLoading(false);
            return;
        }

        let cancelled = false;

        async function loadApplications() {
            setLoading(true);
            setError("");

            try {
                const token = sessionStorage.getItem("authToken");

                if (!token) {
                    throw new Error(
                        "Your session has expired. Please sign in again."
                    );
                }

                const response = await fetch(
                    `${API_BASE}/leadership/review/applications/`,
                    {
                        headers: {
                            Authorization: `Token ${token}`,
                        },
                        cache: "no-store",
                    }
                );

                const data = await response.json().catch(() => ({}));

                if (!response.ok) {
                    throw new Error(
                        data.detail ||
                            "Unable to load affiliation applications."
                    );
                }

                if (!cancelled) {
                    setApplications(
                        Array.isArray(data) ? data : data.results || []
                    );
                }
            } catch (err) {
                if (!cancelled) {
                    console.error(err);
                    setError(err.message || "Something went wrong.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadApplications();

        return () => {
            cancelled = true;
        };
    }, [canAccess]);

    const submittedCount = applications.filter(
        (application) => application.status === "SUBMITTED"
    ).length;

    const underReviewCount = applications.filter(
        (application) => application.status === "UNDER_REVIEW"
    ).length;

    const fullName =
        user?.first_name ||
        user?.full_name ||
        user?.name ||
        "Church Clerk";

    if (!canAccess) {
        return (
            <main className={styles.page}>
                <div className={styles.restricted}>
                    <span className={styles.restrictedIcon}>!</span>
                    <h1>Clerk access required</h1>
                    <p>
                        This workspace is available to appointed Overall
                        Church Clerks, Campus Church Clerks, and technical
                        administrators.
                    </p>
                    <Link
                        href="/dashboard/leadership"
                        className={styles.secondaryButton}
                    >
                        Return to Leadership
                    </Link>
                </div>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <div className={styles.header}>
                <div>
                    <Link
                        href="/dashboard/leadership"
                        className={styles.breadcrumb}
                    >
                        Leadership
                    </Link>

                    <span className={styles.breadcrumbDivider}>/</span>

                    <span className={styles.breadcrumbCurrent}>
                        Clerk Dashboard
                    </span>

                    <p className={styles.eyebrow}>CHURCH ADMINISTRATION</p>

                    <h1>Clerk Dashboard</h1>

                    <p className={styles.subtitle}>
                        Welcome, {fullName}. Manage affiliation applications,
                        leadership appointments and organisational records.
                    </p>
                </div>

                <div className={styles.roleBadge}>
                    <span className={styles.roleDot} />
                    {technicalAdmin
                        ? "Technical Administrator"
                        : isOverallClerk
                            ? "Overall Church Clerk"
                            : "Campus Church Clerk"}
                </div>
            </div>

            <section className={styles.scopeCard}>
                <div className={styles.scopeIcon}>▤</div>

                <div>
                    <h2>Your review scope</h2>

                    <p>
                        {technicalAdmin
                            ? "You have organisation-wide administrative access."
                            : isOverallClerk
                                ? "You can review affiliation applications and manage leadership appointment records across the organisation."
                                : `Your review access is limited to ${
                                      campusNames.join(", ") ||
                                      "your appointed campus"
                                  }.`}
                    </p>
                </div>
            </section>

            <section className={styles.statsGrid}>
                <article className={styles.statCard}>
                    <span className={styles.statLabel}>
                        Total in review queue
                    </span>
                    <strong>{loading ? "—" : applications.length}</strong>
                    <span className={styles.statFoot}>
                        Submitted and under review
                    </span>
                </article>

                <article className={styles.statCard}>
                    <span className={styles.statLabel}>
                        Awaiting review
                    </span>
                    <strong>{loading ? "—" : submittedCount}</strong>
                    <span className={styles.statFoot}>New submissions</span>
                </article>

                <article className={styles.statCard}>
                    <span className={styles.statLabel}>Under review</span>
                    <strong>{loading ? "—" : underReviewCount}</strong>
                    <span className={styles.statFoot}>
                        Currently being assessed
                    </span>
                </article>
            </section>

            {error && <div className={styles.errorNotice}>{error}</div>}

            <section className={styles.workspaceSection}>
                <div className={styles.sectionHeading}>
                    <p className={styles.eyebrow}>YOUR WORKSPACE</p>
                    <h2>Clerk responsibilities</h2>
                </div>

                <div className={styles.workspaceGrid}>
                    <Link
                        href="/dashboard/leadership/clerkdash/affiliations/"
                        className={styles.workspaceCard}
                    >
                        <div className={styles.cardIcon}>▤</div>

                        <div className={styles.cardContent}>
                            <h3>Affiliation Applications</h3>
                            <p>
                                Review membership applications, verify
                                applicant information and record decisions.
                            </p>
                            <span className={styles.cardAction}>
                                Open review queue →
                            </span>
                        </div>

                        <span className={styles.cardCount}>
                            {loading ? "…" : applications.length}
                        </span>
                    </Link>

                    <Link
                        href="/dashboard/leadership/clerkdash/appointments/"
                        className={styles.workspaceCard}
                    >
                        <div className={styles.cardIcon}>▦</div>

                        <div className={styles.cardContent}>
                            <h3>Leadership Appointments</h3>
                            <p>
                                Search eligible members, record church
                                appointments, grant leadership access and
                                maintain appointment records.
                            </p>
                            <span className={styles.cardAction}>
                                Open appointments →
                            </span>
                        </div>
                    </Link>

                    <Link
                        href="/dashboard/leadership/clerkdash/audit/"
                        className={`${styles.workspaceCard} ${styles.auditCard}`}
                    >
                        <div className={styles.cardIcon}>◷</div>

                        <div className={styles.cardContent}>
                            <h3>Audit & Activity Register</h3>
                            <p>
                                Trace affiliation decisions and leadership
                                appointment changes. See who performed an
                                action, when it happened and the recorded
                                reason.
                            </p>
                            <span className={styles.cardAction}>
                                View audit history →
                            </span>
                        </div>
                    </Link>
                </div>
            </section>

            <div className={styles.footerNote}>
                <span>i</span>
                Your access is determined by your active leadership
                appointments and technical administrator permissions.
                Recording an appointment does not constitute making the
                church appointment.
            </div>
        </main>
    );
}