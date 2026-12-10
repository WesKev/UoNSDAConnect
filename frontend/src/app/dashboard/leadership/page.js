
"use client";

import { useCallback, useContext, useEffect, useState } from "react";
import { DashboardContext } from "../dashboard-context";
import styles from "./page.module.css";

const API = "/backend-api/v1";

const ROLES = [
    ["OVERALL_HEAD_ELDER", "Overall Head Elder"],
    ["OVERALL_HEAD_ELDER_LIAISON", "Overall Head Elder Liaison"],
    ["OVERALL_HEAD_ELDER_ADMINISTRATION", "Overall Head Elder Administration"],
    ["OVERALL_CHURCH_CLERK", "Overall Church Clerk"],
    ["OVERALL_ASSOCIATE_HEAD", "Overall Associate Head"],
    ["CAMPUS_ELDER", "Campus Elder"],
    ["CAMPUS_CLERK", "Campus Church Clerk"],
    ["CAMPUS_HEAD_ELDER", "Campus Head Elder"],
    ["CAMPUS_HEAD_ELDER_ASSISTANT", "Assistant Campus Head Elder"],
    ["CAMPUS_ASSOCIATE_HEAD", "Campus Associate Head"],
    ["OVERALL_TREASURER", "Overall Treasurer"],
    ["OVERALL_ASSISTANT_TREASURER", "Assistant Overall Treasurer"],
    ["OVERALL_FINANCE_ELDER", "Overall Finance Elder"],
    ["OVERALL_FINANCE_VIEWER", "Overall Finance Viewer"],
    ["CAMPUS_TREASURER", "Campus Treasurer"],
    ["CAMPUS_ASSISTANT_TREASURER", "Assistant Campus Treasurer"],
    ["CAMPUS_FINANCE_ELDER", "Campus Finance Elder"],
];

const EMPTY_APPOINTMENT = {
    user: "",
    role: "",
    scope: "CAMPUS",
    campus: "",
    starts_on: new Date().toISOString().slice(0, 10),
    ends_on: "",
    notes: "",
};

function getToken() {
    if (typeof window === "undefined") return "";
    return sessionStorage.getItem("authToken") || "";
}

async function apiRequest(path, options = {}) {
    const token = getToken();

    const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            Authorization: `Token ${token}`,
            ...options.headers,
        },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const detail =
            data.detail ||
            Object.entries(data)
                .map(([key, value]) =>
                    `${key}: ${Array.isArray(value) ? value.join(", ") : value}`
                )
                .join(" | ") ||
            "The request could not be completed.";

        throw new Error(detail);
    }

    return data;
}

function asList(data) {
    if (Array.isArray(data)) return data;
    return data?.results || [];
}

function formatDate(value) {
    if (!value) return "—";

    return new Date(`${value}T00:00:00`).toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function formatRole(value) {
    return (
        ROLES.find(([key]) => key === value)?.[1] ||
        value?.replaceAll("_", " ") ||
        "—"
    );
}

function formatAffiliation(value) {
    return value?.replaceAll("_", " ") || "—";
}

function getAppointmentStatus(item) {
    if (!item.is_active) return "Ended";
    if (!item.is_current) return "Upcoming";
    return "Current";
}

export default function LeadershipPage() {
    const {
        access,
        leadershipAppointments = [],
    } = useContext(DashboardContext);

    const canViewLeadership = access?.can_view_leadership === true;
    const canReviewApplications = access?.can_review_applications === true;
    const canManageLeadership = access?.can_manage_leadership === true;

    const [activeTab, setActiveTab] = useState(
        canReviewApplications ? "applications" : "appointments"
    );

    const [applications, setApplications] = useState([]);
    const [appointments, setAppointments] = useState([]);
    const [campuses, setCampuses] = useState([]);
    const [yearGroups, setYearGroups] = useState([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingAppointments, setLoadingAppointments] = useState(false);
    const [appointmentsLoaded, setAppointmentsLoaded] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [selectedApplication, setSelectedApplication] = useState(null);
    const [decision, setDecision] = useState("approve");
    const [decisionNote, setDecisionNote] = useState("");
    const [selectedYearGroup, setSelectedYearGroup] = useState("");
    const [processingApplication, setProcessingApplication] = useState(false);

    const [showAppointmentForm, setShowAppointmentForm] = useState(false);
    const [editingAppointment, setEditingAppointment] = useState(null);
    const [appointmentForm, setAppointmentForm] = useState(EMPTY_APPOINTMENT);
    const [savingAppointment, setSavingAppointment] = useState(false);
    const [endingAppointment, setEndingAppointment] = useState(null);

    // Load only the information the current account is authorised to access.
    const loadData = useCallback(async (quiet = false) => {
        if (quiet) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        setError("");

        try {
            const requests = [
                apiRequest("/public/campuses/"),
                apiRequest("/public/year-groups/"),
            ];

            if (canReviewApplications) {
                requests.push(
                    apiRequest("/leadership/review/applications/")
                );
            }

            const results = await Promise.allSettled(requests);

            const [campusResult, yearGroupResult, applicationResult] = results;

            const errors = [];

            if (campusResult.status === "fulfilled") {
                setCampuses(asList(campusResult.value));
            } else {
                setCampuses([]);
                errors.push(
                    `Campuses: ${campusResult.reason.message}`
                );
            }

            if (yearGroupResult.status === "fulfilled") {
                setYearGroups(asList(yearGroupResult.value));
            } else {
                setYearGroups([]);
                errors.push(
                    `Year Groups: ${yearGroupResult.reason.message}`
                );
            }

            if (canReviewApplications) {
                if (applicationResult?.status === "fulfilled") {
                    setApplications(asList(applicationResult.value));
                } else {
                    setApplications([]);
                    errors.push(
                        `Application reviews: ${
                            applicationResult?.reason?.message ||
                            "Unable to load applications."
                        }`
                    );
                }
            } else {
                setApplications([]);
            }

            if (errors.length) {
                setError(errors.join(" | "));
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [canReviewApplications]);

    // Only leadership administrators can retrieve the full appointment register.
    const loadAppointments = useCallback(async () => {
        if (!canManageLeadership) {
            return false;
        }

        setLoadingAppointments(true);
        setError("");
        setSuccess("");

        try {
            const result = await apiRequest("/leadership/appointments/");

            setAppointments(asList(result));
            setAppointmentsLoaded(true);

            return true;
        } catch (err) {
            setAppointments([]);
            setAppointmentsLoaded(false);
            setError(err.message);

            return false;
        } finally {
            setLoadingAppointments(false);
        }
    }, [canManageLeadership]);

    useEffect(() => {
        if (!canViewLeadership) return;

        const timer = setTimeout(() => {
            loadData();
        }, 0);

        return () => clearTimeout(timer);
    }, [canViewLeadership, loadData]);

    async function refreshPage() {
        await loadData(true);

        if (appointmentsLoaded && canManageLeadership) {
            await loadAppointments();
        }
    }

    async function handleTabChange(tab) {
        setActiveTab(tab);
        setError("");
        setSuccess("");

        if (tab === "applications" && !canReviewApplications) {
            return;
        }

        if (
            tab === "appointments" &&
            canManageLeadership &&
            !appointmentsLoaded
        ) {
            await loadAppointments();
        }
    }

    function openApplication(application, action) {
        setSelectedApplication(application);
        setDecision(action);
        setDecisionNote("");

        setSelectedYearGroup(
            application.requested_year_group
                ? String(application.requested_year_group)
                : ""
        );

        setError("");
        setSuccess("");
    }

    async function submitDecision(event) {
        event.preventDefault();

        if (!canReviewApplications || !selectedApplication) return;

        if (decision === "decline" && !decisionNote.trim()) {
            setError(
                "A decision note is required when declining an application."
            );
            return;
        }

        const isStudent =
            selectedApplication.requested_affiliation === "STUDENT";

        if (decision === "approve" && isStudent && !selectedYearGroup) {
            setError(
                "Select a Year Group before approving this student application."
            );
            return;
        }

        setProcessingApplication(true);
        setError("");
        setSuccess("");

        try {
            const payload = {
                decision_note: decisionNote.trim(),
            };

            if (decision === "approve" && isStudent) {
                payload.year_group = Number(selectedYearGroup);
            }

            const actionPath =
                decision === "approve" ? "approve" : "decline";

            const result = await apiRequest(
                `/leadership/review/applications/${selectedApplication.id}/${actionPath}/`,
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                }
            );

            setSuccess(
                result.detail ||
                    (decision === "approve"
                        ? "Application approved successfully."
                        : "Application declined.")
            );

            setSelectedApplication(null);
            await loadData(true);
        } catch (err) {
            setError(err.message);
        } finally {
            setProcessingApplication(false);
        }
    }

    function updateAppointmentField(event) {
        const { name, value } = event.target;

        setAppointmentForm((current) => {
            const updated = { ...current, [name]: value };

            if (name === "scope") {
                updated.campus =
                    value === "OVERALL" ? "" : current.campus;
            }

            if (name === "role") {
                const overallRole = value.startsWith("OVERALL_");
                updated.scope = overallRole ? "OVERALL" : "CAMPUS";
                updated.campus = overallRole ? "" : current.campus;
            }

            return updated;
        });
    }

    function startNewAppointment() {
        if (!canManageLeadership) return;

        setEditingAppointment(null);
        setAppointmentForm(EMPTY_APPOINTMENT);
        setShowAppointmentForm(true);
        setError("");
        setSuccess("");
    }

    function startEditingAppointment(item) {
        if (!canManageLeadership) return;

        setEditingAppointment(item);

        setAppointmentForm({
            user: String(item.user),
            role: item.role,
            scope: item.scope,
            campus: item.campus ? String(item.campus) : "",
            starts_on: item.starts_on || "",
            ends_on: item.ends_on || "",
            notes: item.notes || "",
        });

        setShowAppointmentForm(true);
        setError("");
        setSuccess("");
    }

    async function submitAppointment(event) {
        event.preventDefault();

        if (!canManageLeadership) return;

        const overallRole = appointmentForm.role.startsWith("OVERALL_");

        if (!appointmentForm.user || !appointmentForm.role) {
            setError("Enter a member ID and select a leadership role.");
            return;
        }

        if (!overallRole && !appointmentForm.campus) {
            setError(
                "Select a campus for this campus leadership appointment."
            );
            return;
        }

        if (!appointmentForm.starts_on) {
            setError("Select the appointment start date.");
            return;
        }

        const payload = {
            user: Number(appointmentForm.user),
            role: appointmentForm.role,
            scope: overallRole ? "OVERALL" : "CAMPUS",
            campus: overallRole ? null : Number(appointmentForm.campus),
            starts_on: appointmentForm.starts_on,
            ends_on: appointmentForm.ends_on || null,
            notes: appointmentForm.notes,
        };

        setSavingAppointment(true);
        setError("");
        setSuccess("");

        try {
            if (editingAppointment) {
                await apiRequest(
                    `/leadership/appointments/${editingAppointment.id}/`,
                    {
                        method: "PATCH",
                        body: JSON.stringify(payload),
                    }
                );

                setSuccess("Leadership appointment updated successfully.");
            } else {
                await apiRequest("/leadership/appointments/", {
                    method: "POST",
                    body: JSON.stringify(payload),
                });

                setSuccess("Leadership appointment created successfully.");
            }

            setShowAppointmentForm(false);
            setEditingAppointment(null);
            setAppointmentForm(EMPTY_APPOINTMENT);

            await loadAppointments();
        } catch (err) {
            setError(err.message);
        } finally {
            setSavingAppointment(false);
        }
    }

    async function endAppointment(item) {
        if (!canManageLeadership) return;

        const confirmed = window.confirm(
            `End the appointment of ${item.user_full_name || item.user_email}?`
        );

        if (!confirmed) return;

        setEndingAppointment(item.id);
        setError("");
        setSuccess("");

        try {
            const result = await apiRequest(
                `/leadership/appointments/${item.id}/end/`,
                { method: "POST" }
            );

            setSuccess(
                result.detail || "Appointment ended successfully."
            );

            await loadAppointments();
        } catch (err) {
            setError(err.message);
        } finally {
            setEndingAppointment(null);
        }
    }

    if (!canViewLeadership) {
        return (
            <main className={styles.page}>
                <section className={styles.contentCard}>
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>♙</span>
                        <h3>Leadership access unavailable</h3>
                        <p>
                            Your account does not currently have a leadership
                            appointment or application-review responsibility.
                        </p>
                    </div>
                </section>
            </main>
        );
    }

    if (loading) {
        return (
            <main className={styles.page}>
                <div className={styles.loading}>
                    <span className={styles.spinner} />
                    Loading leadership information...
                </div>
            </main>
        );
    }

    const currentAppointments = appointments.filter(
        (item) => item.is_current
    );

    return (
        <main className={styles.page}>
            <header className={styles.heading}>
                <div>
                    <span className={styles.eyebrow}>CHURCH GOVERNANCE</span>
                    <h1>Leadership</h1>
                    <p>
                        Review membership applications and manage church
                        leadership appointments.
                    </p>
                </div>

                <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={refreshPage}
                    disabled={refreshing || loadingAppointments}
                >
                    {refreshing || loadingAppointments
                        ? "Refreshing..."
                        : "↻ Refresh"}
                </button>
            </header>

            {error && (
                <div className={styles.error}>
                    <span>{error}</span>
                    <button type="button" onClick={() => setError("")}>
                        ×
                    </button>
                </div>
            )}

            {success && (
                <div className={styles.success}>
                    <span>{success}</span>
                    <button type="button" onClick={() => setSuccess("")}>
                        ×
                    </button>
                </div>
            )}

            <section className={styles.summaryGrid}>
                {canReviewApplications && (
                    <article className={styles.summaryCard}>
                        <span>AWAITING REVIEW</span>
                        <strong>{applications.length}</strong>
                        <small>Applications awaiting a decision</small>
                    </article>
                )}

                {canManageLeadership && (
                    <article className={styles.summaryCard}>
                        <span>CURRENT LEADERS</span>
                        <strong>
                            {appointmentsLoaded
                                ? currentAppointments.length
                                : "—"}
                        </strong>
                        <small>
                            {appointmentsLoaded
                                ? "Active and currently serving appointments"
                                : "Open Appointments to view leadership records"}
                        </small>
                    </article>
                )}

                {leadershipAppointments.length > 0 && (
                    <article className={styles.summaryCard}>
                        <span>MY APPOINTMENTS</span>
                        <strong>{leadershipAppointments.length}</strong>
                        <small>Your current leadership responsibilities</small>
                    </article>
                )}
            </section>

            {leadershipAppointments.length > 0 && (
                <section className={styles.contentCard}>
                    <div className={styles.sectionHeading}>
                        <div>
                            <span className={styles.eyebrow}>
                                YOUR LEADERSHIP RESPONSIBILITIES
                            </span>
                            <h2>My appointments</h2>
                            <p>
                                Overall and campus leadership appointments
                                currently assigned to your account.
                            </p>
                        </div>
                    </div>

                    <div className={styles.appointmentList}>
                        {leadershipAppointments.map((item) => (
                            <article
                                className={styles.appointmentRecord}
                                key={item.id}
                            >
                                <div className={styles.applicationTop}>
                                    <div>
                                        <h3>{item.role_name}</h3>
                                        <span className={styles.muted}>
                                            {item.scope === "OVERALL"
                                                ? "Overall church leadership"
                                                : item.campus_name || "Campus leadership"}
                                        </span>
                                    </div>

                                    <span className={styles.statusCurrent}>
                                        Current
                                    </span>
                                </div>

                                <div className={styles.detailGrid}>
                                    <div>
                                        <span>Scope</span>
                                        <strong>{item.scope}</strong>
                                    </div>

                                    <div>
                                        <span>Campus</span>
                                        <strong>
                                            {item.campus_name || "Overall"}
                                        </strong>
                                    </div>

                                    <div>
                                        <span>Start date</span>
                                        <strong>{formatDate(item.starts_on)}</strong>
                                    </div>

                                    <div>
                                        <span>End date</span>
                                        <strong>{formatDate(item.ends_on)}</strong>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            )}

            <nav className={styles.tabs}>
                {canReviewApplications && (
                    <button
                        type="button"
                        className={
                            activeTab === "applications" ? styles.activeTab : ""
                        }
                        onClick={() => handleTabChange("applications")}
                    >
                        Application reviews
                        <span>{applications.length}</span>
                    </button>
                )}

                {canManageLeadership && (
                    <button
                        type="button"
                        className={
                            activeTab === "appointments" ? styles.activeTab : ""
                        }
                        onClick={() => handleTabChange("appointments")}
                    >
                        Appointments
                        <span>
                            {appointmentsLoaded ? appointments.length : "—"}
                        </span>
                    </button>
                )}
            </nav>

            {activeTab === "applications" && canReviewApplications && (
                <section className={styles.contentCard}>
                    <div className={styles.sectionHeading}>
                        <div>
                            <span className={styles.eyebrow}>
                                MEMBERSHIP APPROVAL
                            </span>
                            <h2>Applications awaiting review</h2>
                            <p>
                                Review applicant information before making a
                                membership decision.
                            </p>
                        </div>
                    </div>

                    {applications.length === 0 ? (
                        <div className={styles.emptyState}>
                            <span className={styles.emptyIcon}>✓</span>
                            <h3>No applications awaiting review</h3>
                            <p>
                                Applications assigned to your review authority
                                will appear here.
                            </p>
                        </div>
                    ) : (
                        <div className={styles.applicationList}>
                            {applications.map((item) => (
                                <article
                                    className={styles.applicationRecord}
                                    key={item.id}
                                >
                                    <div className={styles.applicationTop}>
                                        <div>
                                            <h3>
                                                {item.applicant_first_name}{" "}
                                                {item.applicant_last_name}
                                            </h3>
                                            <span className={styles.muted}>
                                                {item.applicant_email}
                                            </span>
                                        </div>

                                        <span className={styles.statusReview}>
                                            {item.status?.replaceAll("_", " ")}
                                        </span>
                                    </div>

                                    <div className={styles.detailGrid}>
                                        <div>
                                            <span>Requested affiliation</span>
                                            <strong>
                                                {formatAffiliation(
                                                    item.requested_affiliation
                                                )}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Member category</span>
                                            <strong>
                                                {item.gender_category || "—"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Church campus</span>
                                            <strong>
                                                {item.church_campus_name || "—"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Study campus</span>
                                            <strong>
                                                {item.study_campus_name || "—"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Requested Year Group</span>
                                            <strong>
                                                {item.requested_year_group_name ||
                                                    "Not specified"}
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Phone number</span>
                                            <strong>
                                                {item.applicant_phone || "—"}
                                            </strong>
                                        </div>
                                    </div>

                                    {item.additional_information && (
                                        <div className={styles.applicantNote}>
                                            <strong>
                                                Additional information
                                            </strong>
                                            <p>{item.additional_information}</p>
                                        </div>
                                    )}

                                    <div className={styles.applicationActions}>
                                        <button
                                            type="button"
                                            className={styles.primaryButton}
                                            onClick={() =>
                                                openApplication(item, "approve")
                                            }
                                        >
                                            Review & approve
                                        </button>

                                        <button
                                            type="button"
                                            className={styles.dangerButton}
                                            onClick={() =>
                                                openApplication(item, "decline")
                                            }
                                        >
                                            Decline
                                        </button>
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {activeTab === "appointments" && canManageLeadership && (
                <>
                    <section className={styles.contentCard}>
                        <div className={styles.sectionHeading}>
                            <div>
                                <span className={styles.eyebrow}>
                                    LEADERSHIP RECORDS
                                </span>
                                <h2>Leadership appointments</h2>
                                <p>
                                    View and manage overall and campus
                                    leadership appointments.
                                </p>
                            </div>

                            <button
                                type="button"
                                className={styles.primaryButton}
                                onClick={startNewAppointment}
                            >
                                + New appointment
                            </button>
                        </div>

                        {loadingAppointments ? (
                            <div className={styles.loading}>
                                <span className={styles.spinner} />
                                Loading appointments...
                            </div>
                        ) : appointments.length === 0 ? (
                            <div className={styles.emptyState}>
                                <span className={styles.emptyIcon}>♙</span>
                                <h3>No appointments available</h3>
                                <p>
                                    Leadership appointments will appear here
                                    once they have been created.
                                </p>
                            </div>
                        ) : (
                            <div className={styles.appointmentList}>
                                {appointments.map((item) => (
                                    <article
                                        className={styles.appointmentRecord}
                                        key={item.id}
                                    >
                                        <div className={styles.applicationTop}>
                                            <div>
                                                <h3>
                                                    {item.user_full_name ||
                                                        item.user_email}
                                                </h3>
                                                <span className={styles.muted}>
                                                    {item.user_email}
                                                </span>
                                            </div>

                                            <span
                                                className={
                                                    item.is_current
                                                        ? styles.statusCurrent
                                                        : item.is_active
                                                            ? styles.statusUpcoming
                                                            : styles.statusEnded
                                                }
                                            >
                                                {getAppointmentStatus(item)}
                                            </span>
                                        </div>

                                        <div className={styles.detailGrid}>
                                            <div>
                                                <span>Leadership role</span>
                                                <strong>
                                                    {formatRole(item.role)}
                                                </strong>
                                            </div>

                                            <div>
                                                <span>Scope</span>
                                                <strong>{item.scope}</strong>
                                            </div>

                                            <div>
                                                <span>Campus</span>
                                                <strong>
                                                    {item.campus
                                                        ? campuses.find(
                                                            (campus) =>
                                                                campus.id === item.campus
                                                        )?.name || "Campus"
                                                        : "Overall"}
                                                </strong>
                                            </div>

                                            <div>
                                                <span>Serving from</span>
                                                <strong>
                                                    {formatDate(item.starts_on)}
                                                </strong>
                                            </div>

                                            <div>
                                                <span>Serving until</span>
                                                <strong>
                                                    {formatDate(item.ends_on)}
                                                </strong>
                                            </div>
                                        </div>

                                        {item.notes && (
                                            <p className={styles.appointmentNote}>
                                                {item.notes}
                                            </p>
                                        )}

                                        <div className={styles.applicationActions}>
                                            <button
                                                type="button"
                                                className={styles.secondaryButton}
                                                onClick={() =>
                                                    startEditingAppointment(item)
                                                }
                                            >
                                                Edit appointment
                                            </button>

                                            {item.is_active && (
                                                <button
                                                    type="button"
                                                    className={styles.dangerButton}
                                                    onClick={() =>
                                                        endAppointment(item)
                                                    }
                                                    disabled={
                                                        endingAppointment === item.id
                                                    }
                                                >
                                                    {endingAppointment === item.id
                                                        ? "Ending..."
                                                        : "End appointment"}
                                                </button>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>

                    {showAppointmentForm && (
                        <section className={styles.formCard}>
                            <div className={styles.sectionHeading}>
                                <div>
                                    <span className={styles.eyebrow}>
                                        APPOINTMENT MANAGEMENT
                                    </span>
                                    <h2>
                                        {editingAppointment
                                            ? "Edit appointment"
                                            : "Create leadership appointment"}
                                    </h2>
                                    <p>
                                        Enter the member&apos;s account ID and
                                        appointment details.
                                    </p>
                                </div>
                            </div>

                            <form onSubmit={submitAppointment}>
                                <div className={styles.formGrid}>
                                    <div className={styles.field}>
                                        <label htmlFor="user">
                                            Member account ID *
                                        </label>
                                        <input
                                            id="user"
                                            name="user"
                                            type="number"
                                            min="1"
                                            value={appointmentForm.user}
                                            onChange={updateAppointmentField}
                                            required
                                            disabled={savingAppointment}
                                            placeholder="Enter the member's user ID"
                                        />
                                    </div>

                                    <div className={styles.field}>
                                        <label htmlFor="role">
                                            Leadership role *
                                        </label>
                                        <select
                                            id="role"
                                            name="role"
                                            value={appointmentForm.role}
                                            onChange={updateAppointmentField}
                                            required
                                            disabled={savingAppointment}
                                        >
                                            <option value="">
                                                Select role
                                            </option>
                                            {ROLES.map(([value, label]) => (
                                                <option
                                                    key={value}
                                                    value={value}
                                                >
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className={styles.field}>
                                        <label htmlFor="scope">Scope</label>
                                        <select
                                            id="scope"
                                            name="scope"
                                            value={appointmentForm.scope}
                                            onChange={updateAppointmentField}
                                            disabled={
                                                savingAppointment ||
                                                appointmentForm.role.startsWith(
                                                    "OVERALL_"
                                                )
                                            }
                                        >
                                            <option value="OVERALL">
                                                Overall
                                            </option>
                                            <option value="CAMPUS">
                                                Campus
                                            </option>
                                        </select>
                                    </div>

                                    {appointmentForm.scope === "CAMPUS" && (
                                        <div className={styles.field}>
                                            <label htmlFor="campus">
                                                Campus *
                                            </label>
                                            <select
                                                id="campus"
                                                name="campus"
                                                value={appointmentForm.campus}
                                                onChange={updateAppointmentField}
                                                required
                                                disabled={savingAppointment}
                                            >
                                                <option value="">
                                                    Select campus
                                                </option>
                                                {campuses.map((campus) => (
                                                    <option
                                                        key={campus.id}
                                                        value={campus.id}
                                                    >
                                                        {campus.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}

                                    <div className={styles.field}>
                                        <label htmlFor="starts_on">
                                            Start date *
                                        </label>
                                        <input
                                            id="starts_on"
                                            name="starts_on"
                                            type="date"
                                            value={appointmentForm.starts_on}
                                            onChange={updateAppointmentField}
                                            required
                                            disabled={savingAppointment}
                                        />
                                    </div>

                                    <div className={styles.field}>
                                        <label htmlFor="ends_on">
                                            End date
                                        </label>
                                        <input
                                            id="ends_on"
                                            name="ends_on"
                                            type="date"
                                            value={appointmentForm.ends_on}
                                            onChange={updateAppointmentField}
                                            disabled={savingAppointment}
                                        />
                                    </div>

                                    <div
                                        className={`${styles.field} ${styles.fullWidth}`}
                                    >
                                        <label htmlFor="notes">Notes</label>
                                        <textarea
                                            id="notes"
                                            name="notes"
                                            rows="3"
                                            value={appointmentForm.notes}
                                            onChange={updateAppointmentField}
                                            disabled={savingAppointment}
                                            placeholder="Optional appointment notes"
                                        />
                                    </div>
                                </div>

                                <div className={styles.formActions}>
                                    <button
                                        type="button"
                                        className={styles.secondaryButton}
                                        onClick={() => {
                                            setShowAppointmentForm(false);
                                            setEditingAppointment(null);
                                            setAppointmentForm(EMPTY_APPOINTMENT);
                                        }}
                                        disabled={savingAppointment}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        className={styles.primaryButton}
                                        disabled={savingAppointment}
                                    >
                                        {savingAppointment
                                            ? "Saving..."
                                            : editingAppointment
                                                ? "Save changes"
                                                : "Create appointment"}
                                    </button>
                                </div>
                            </form>
                        </section>
                    )}
                </>
            )}

            {selectedApplication && canReviewApplications && (
                <div className={styles.modalBackdrop}>
                    <section className={styles.decisionPanel}>
                        <div className={styles.sectionHeading}>
                            <div>
                                <span className={styles.eyebrow}>
                                    APPLICATION DECISION
                                </span>
                                <h2>
                                    {decision === "approve"
                                        ? "Approve application"
                                        : "Decline application"}
                                </h2>
                                <p>
                                    {selectedApplication.applicant_first_name}{" "}
                                    {selectedApplication.applicant_last_name}
                                    {" — "}
                                    {formatAffiliation(
                                        selectedApplication.requested_affiliation
                                    )}
                                </p>
                            </div>

                            <button
                                type="button"
                                className={styles.closeButton}
                                onClick={() => setSelectedApplication(null)}
                                disabled={processingApplication}
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={submitDecision}>
                            {decision === "approve" &&
                                selectedApplication.requested_affiliation ===
                                    "STUDENT" && (
                                    <div className={styles.field}>
                                        <label htmlFor="selectedYearGroup">
                                            Assign Year Group *
                                        </label>
                                        <select
                                            id="selectedYearGroup"
                                            value={selectedYearGroup}
                                            onChange={(event) =>
                                                setSelectedYearGroup(
                                                    event.target.value
                                                )
                                            }
                                            required
                                            disabled={processingApplication}
                                        >
                                            <option value="">
                                                Select Year Group
                                            </option>
                                            {yearGroups.map((group) => (
                                                <option
                                                    key={group.id}
                                                    value={group.id}
                                                >
                                                    {group.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                            <div className={styles.field}>
                                <label htmlFor="decisionNote">
                                    Decision note{" "}
                                    {decision === "decline"
                                        ? "*"
                                        : "(optional)"}
                                </label>
                                <textarea
                                    id="decisionNote"
                                    rows="4"
                                    value={decisionNote}
                                    onChange={(event) =>
                                        setDecisionNote(event.target.value)
                                    }
                                    required={decision === "decline"}
                                    maxLength={2000}
                                    disabled={processingApplication}
                                    placeholder={
                                        decision === "decline"
                                            ? "Explain the reason for declining this application."
                                            : "Add an optional note for the applicant."
                                    }
                                />
                            </div>

                            <div className={styles.formActions}>
                                <button
                                    type="button"
                                    className={styles.secondaryButton}
                                    onClick={() => setSelectedApplication(null)}
                                    disabled={processingApplication}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className={
                                        decision === "approve"
                                            ? styles.primaryButton
                                            : styles.dangerButton
                                    }
                                    disabled={processingApplication}
                                >
                                    {processingApplication
                                        ? "Processing..."
                                        : decision === "approve"
                                            ? "Confirm approval"
                                            : "Confirm decline"}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </main>
    );
}
