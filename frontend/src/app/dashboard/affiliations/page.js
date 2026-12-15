"use client";

import { useCallback, useEffect, useState } from "react";
import styles from "./page.module.css";

const API = "/backend-api/v1";
const OTHER_STUDY_CAMPUS = "OTHER";

const AFFILIATION_TYPES = [
    { value: "STUDENT", label: "Student" },
    { value: "ASSOCIATE", label: "Associate" },
    { value: "PATRON", label: "Patron" },
    { value: "MATRON", label: "Matron" },
    { value: "PASTOR", label: "Pastor" },
];

const STATUS_LABELS = {
    DRAFT: "Draft",
    SUBMITTED: "Submitted",
    UNDER_REVIEW: "Under review",
    APPROVED: "Approved",
    DECLINED: "Declined",
    WITHDRAWN: "Withdrawn",
};

const INITIAL_FORM = {
    requested_affiliation: "",
    church_campus: "",
    study_campus: "",
    other_study_campus: "",
    requested_year_group: "",
    previous_campus: "",
    graduation_year: "",
    additional_information: "",
};

const getResults = (data) =>
    Array.isArray(data) ? data : data?.results || data?.data || [];

function getErrorMessage(data) {
    if (typeof data?.detail === "string") return data.detail;
    if (typeof data?.message === "string") return data.message;

    if (data && typeof data === "object") {
        for (const value of Object.values(data)) {
            if (typeof value === "string") return value;

            if (Array.isArray(value) && value.length) {
                return (
                    value.find((item) => typeof item === "string") ||
                    "Please check the information you entered."
                );
            }
        }
    }

    return "The request could not be completed.";
}

function formatDate(value) {
    if (!value) return "—";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "—"
        : date.toLocaleDateString("en-GB", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
}

function formatType(value) {
    return (
        AFFILIATION_TYPES.find((item) => item.value === value)?.label ||
        value?.replaceAll("_", " ") ||
        "Membership"
    );
}

function getStatusClass(status) {
    return (
        {
            APPROVED: styles.statusApproved,
            SUBMITTED: styles.statusSubmitted,
            UNDER_REVIEW: styles.statusReview,
            DECLINED: styles.statusDeclined,
            WITHDRAWN: styles.statusWithdrawn,
            DRAFT: styles.statusDraft,
        }[status] || styles.statusDefault
    );
}

export default function AffiliationsPage() {
    const [affiliations, setAffiliations] = useState([]);
    const [applications, setApplications] = useState([]);
    const [campuses, setCampuses] = useState([]);
    const [yearGroups, setYearGroups] = useState([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ ...INITIAL_FORM });

    const request = useCallback(async (url, options = {}) => {
        const token = sessionStorage.getItem("authToken");

        if (!token) {
            throw new Error("Your session has expired. Please sign in again.");
        }

        const response = await fetch(url, {
            ...options,
            headers: {
                Authorization: `Token ${token}`,
                ...(options.body instanceof FormData
                    ? {}
                    : { "Content-Type": "application/json" }),
                ...options.headers,
            },
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) throw new Error(getErrorMessage(data));

        return data;
    }, []);

    // Public reference lists load independently, so one failure
    // cannot prevent the other dropdown from receiving its data.
    const loadData = useCallback(async () => {
        const results = await Promise.allSettled([
            request(`${API}/membership/affiliations/`),
            request(`${API}/membership/applications/`),
            request(`${API}/public/campuses/`),
            request(`${API}/public/year-groups/`),
        ]);

        const membershipErrors = results
            .slice(0, 2)
            .filter((result) => result.status === "rejected")
            .map(
                (result) =>
                    result.reason?.message ||
                    "Unable to load membership information."
            );

        if (membershipErrors.length) {
            throw new Error(membershipErrors.join(" "));
        }

        const publicLabels = ["Campus list", "Year Groups"];

        const loadErrors = results.slice(2).flatMap((result, index) =>
            result.status === "rejected"
                ? [
                    `${publicLabels[index]}: ${
                        result.reason?.message || "Unable to load."
                    }`,
                ]
                : []
        );

        return {
            affiliations: getResults(results[0].value),
            applications: getResults(results[1].value),
            campuses:
                results[2].status === "fulfilled"
                    ? getResults(results[2].value)
                    : [],
            yearGroups:
                results[3].status === "fulfilled"
                    ? getResults(results[3].value)
                    : [],
            loadErrors,
        };
    }, [request]);

    const applyData = useCallback((data) => {
        setAffiliations(data.affiliations);
        setApplications(data.applications);
        setCampuses(data.campuses);
        setYearGroups(data.yearGroups);
    }, []);

    useEffect(() => {
        let cancelled = false;

        async function initialize() {
            try {
                const data = await loadData();

                if (!cancelled) {
                    applyData(data);
                    setError(data.loadErrors.join(" "));
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err.message ||
                        "Unable to load your membership information."
                    );
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        initialize();

        return () => {
            cancelled = true;
        };
    }, [loadData, applyData]);

    function updateField(event) {
        const { name, value } = event.target;

        setForm((previous) => {
            if (name === "requested_affiliation") {
                return {
                    ...INITIAL_FORM,
                    requested_affiliation: value,
                };
            }

            if (name === "study_campus") {
                return {
                    ...previous,
                    study_campus: value,
                    other_study_campus:
                        value === OTHER_STUDY_CAMPUS
                            ? previous.other_study_campus
                            : "",
                };
            }

            return { ...previous, [name]: value };
        });

        setError("");
    }

    function resetForm() {
        setForm({ ...INITIAL_FORM });
    }

    async function refreshMembership() {
        if (refreshing || submitting) return;

        setRefreshing(true);
        setError("");
        setSuccess("");

        try {
            const data = await loadData();
            applyData(data);
            setError(data.loadErrors.join(" "));
        } catch (err) {
            setError(
                err.message ||
                "Unable to refresh your membership information."
            );
        } finally {
            setRefreshing(false);
        }
    }

    async function submitApplication(event) {
        event.preventDefault();

        if (submitting) return;

        setError("");
        setSuccess("");

        const type = form.requested_affiliation;

        if (!type) {
            setError("Please select an affiliation type.");
            return;
        }

        if (
            ["STUDENT", "PATRON", "MATRON"].includes(type) &&
            !form.church_campus
        ) {
            setError("Please select your associated church campus.");
            return;
        }

        if (type === "STUDENT" && !form.study_campus) {
            setError("Please select your study campus.");
            return;
        }

        if (type === "STUDENT" && campuses.length === 0) {
            setError(
                "The campus list is unavailable. Please refresh your membership information and try again."
            );
            return;
        }

        if (
            type === "STUDENT" &&
            form.study_campus === OTHER_STUDY_CAMPUS &&
            !form.other_study_campus.trim()
        ) {
            setError("Please enter the name of your institution.");
            return;
        }

        if (type === "ASSOCIATE" && !form.previous_campus) {
            setError("Please select your former UoN church campus.");
            return;
        }

        const payload = {
            requested_affiliation: type,
            additional_information: form.additional_information.trim(),
        };

        if (type === "STUDENT") {
            payload.church_campus = Number(form.church_campus);

            if (form.study_campus === OTHER_STUDY_CAMPUS) {
                payload.other_study_campus =
                    form.other_study_campus.trim();
            } else {
                payload.study_campus = Number(form.study_campus);
            }

            if (form.requested_year_group) {
                payload.requested_year_group =
                    Number(form.requested_year_group);
            }
        }

        if (type === "ASSOCIATE") {
            payload.previous_campus = Number(form.previous_campus);

            if (form.graduation_year) {
                payload.graduation_year = Number(form.graduation_year);
            }
        }

        if (["PATRON", "MATRON"].includes(type)) {
            payload.church_campus = Number(form.church_campus);
        }

        setSubmitting(true);

        try {
            await request(`${API}/membership/applications/`, {
                method: "POST",
                body: JSON.stringify(payload),
            });

            setSuccess(
                "Your affiliation application has been submitted successfully."
            );

            setShowForm(false);
            resetForm();

            // Submission has succeeded; a refresh failure must not undo it.
            try {
                const data = await loadData();
                applyData(data);
                setError(data.loadErrors.join(" "));
            } catch {
                setError(
                    "Your application was submitted, but the page could not refresh your membership records. Use Refresh membership information to update them."
                );
            }
        } catch (err) {
            setError(
                err.message ||
                "Unable to submit your affiliation application."
            );
        } finally {
            setSubmitting(false);
        }
    }

    const activeAffiliations = affiliations.filter(
        (item) => item.is_active
    );

    const pendingApplications = applications.filter((item) =>
        ["DRAFT", "SUBMITTED", "UNDER_REVIEW"].includes(item.status)
    );

    const selectedType = form.requested_affiliation;
    const isOtherStudyCampus =
        form.study_campus === OTHER_STUDY_CAMPUS;

    function campusName(id) {
        return (
            campuses.find(
                (campus) => String(campus.id) === String(id)
            )?.name || "—"
        );
    }

    function studyCampusName(id) {
        const campus = campuses.find(
            (item) => String(item.id) === String(id)
        );

        return campus?.study_campus_name || campus?.name || "—";
    }

    if (loading) {
        return (
            <main className={styles.page}>
                <div className={styles.loading}>
                    <span className={styles.spinner} />
                    <p>Loading your membership information...</p>
                </div>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <header className={styles.heading}>
                <div>
                    <span className={styles.eyebrow}>
                        YOUR CHURCH MEMBERSHIP
                    </span>

                    <h1>My Affiliations</h1>

                    <p>
                        View your membership, track applications and manage
                        your connection to the UoN church family.
                    </p>
                </div>

                <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={() => {
                        setShowForm((previous) => !previous);
                        setError("");
                        setSuccess("");

                        if (showForm) resetForm();
                    }}
                    disabled={submitting}
                >
                    {showForm ? "Close application" : "+ New application"}
                </button>
            </header>

            {error && (
                <div className={styles.error} role="alert">
                    <span>{error}</span>

                    <button
                        type="button"
                        aria-label="Dismiss error"
                        onClick={() => setError("")}
                    >
                        ×
                    </button>
                </div>
            )}

            {success && (
                <div className={styles.success} role="status">
                    {success}
                </div>
            )}

            <section className={styles.summaryGrid}>
                <article className={styles.summaryCard}>
                    <span>ACTIVE AFFILIATIONS</span>
                    <strong>{activeAffiliations.length}</strong>
                    <small>Current membership records</small>
                </article>

                <article className={styles.summaryCard}>
                    <span>PENDING APPLICATIONS</span>
                    <strong>{pendingApplications.length}</strong>
                    <small>Awaiting a decision</small>
                </article>
            </section>

            {showForm && (
                <section className={styles.formCard}>
                    <div className={styles.sectionHeading}>
                        <div>
                            <span className={styles.eyebrow}>
                                MEMBERSHIP
                            </span>

                            <h2>New affiliation application</h2>

                            <p>
                                Complete the information below. Your application
                                will be reviewed by the appropriate church
                                leadership.
                            </p>
                        </div>
                    </div>

                    <form onSubmit={submitApplication}>
                        <div className={styles.formGrid}>
                            <div className={styles.field}>
                                <label htmlFor="requested_affiliation">
                                    Affiliation type *
                                </label>

                                <select
                                    id="requested_affiliation"
                                    name="requested_affiliation"
                                    value={form.requested_affiliation}
                                    onChange={updateField}
                                    required
                                    disabled={submitting}
                                >
                                    <option value="">
                                        Select affiliation
                                    </option>

                                    {AFFILIATION_TYPES.map((type) => (
                                        <option
                                            key={type.value}
                                            value={type.value}
                                        >
                                            {type.label}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {["STUDENT", "PATRON", "MATRON"].includes(
                                selectedType
                            ) && (
                                <div className={styles.field}>
                                    <label htmlFor="church_campus">
                                        {selectedType === "STUDENT"
                                            ? "UoNSDA church campus *"
                                            : "Associated church campus *"}
                                    </label>

                                    <select
                                        id="church_campus"
                                        name="church_campus"
                                        value={form.church_campus}
                                        onChange={updateField}
                                        required
                                        disabled={
                                            submitting ||
                                            campuses.length === 0
                                        }
                                    >
                                        <option value="">
                                            {campuses.length
                                                ? "Select campus"
                                                : "Campus list unavailable"}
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

                            {selectedType === "STUDENT" && (
                                <>
                                    <div className={styles.field}>
                                        <label htmlFor="study_campus">
                                            Study campus *
                                        </label>

                                        <select
                                            id="study_campus"
                                            name="study_campus"
                                            value={form.study_campus}
                                            onChange={updateField}
                                            required
                                            disabled={
                                                submitting ||
                                                campuses.length === 0
                                            }
                                        >
                                            <option value="">
                                                {campuses.length
                                                    ? "Select study campus"
                                                    : "Campus list unavailable"}
                                            </option>

                                            {campuses.map((campus) => (
                                                <option
                                                    key={campus.id}
                                                    value={campus.id}
                                                >
                                                    {campus.study_campus_name ||
                                                        campus.name}
                                                </option>
                                            ))}

                                            <option value={OTHER_STUDY_CAMPUS}>
                                                Other
                                            </option>
                                        </select>
                                    </div>

                                    {isOtherStudyCampus && (
                                        <div className={styles.field}>
                                            <label htmlFor="other_study_campus">
                                                Name of your institution *
                                            </label>

                                            <input
                                                id="other_study_campus"
                                                name="other_study_campus"
                                                type="text"
                                                value={
                                                    form.other_study_campus
                                                }
                                                onChange={updateField}
                                                placeholder="Enter your institution"
                                                maxLength={150}
                                                required
                                                disabled={submitting}
                                            />

                                            <small>
                                                Enter the name of the institution
                                                where you are currently studying.
                                            </small>
                                        </div>
                                    )}

                                    <div className={styles.field}>
                                        <label htmlFor="requested_year_group">
                                            Requested Year Group
                                        </label>

                                        <select
                                            id="requested_year_group"
                                            name="requested_year_group"
                                            value={form.requested_year_group}
                                            onChange={updateField}
                                            disabled={
                                                submitting ||
                                                yearGroups.length === 0
                                            }
                                        >
                                            <option value="">
                                                {yearGroups.length
                                                    ? "No preference"
                                                    : "Year Groups unavailable"}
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

                                        <small>
                                            Your Year Group is assigned once
                                            and does not change.
                                        </small>
                                    </div>
                                </>
                            )}

                            {selectedType === "ASSOCIATE" && (
                                <>
                                    <div className={styles.field}>
                                        <label htmlFor="previous_campus">
                                            Former UoN church campus *
                                        </label>

                                        <select
                                            id="previous_campus"
                                            name="previous_campus"
                                            value={form.previous_campus}
                                            onChange={updateField}
                                            required
                                            disabled={
                                                submitting ||
                                                campuses.length === 0
                                            }
                                        >
                                            <option value="">
                                                Select former campus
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

                                    <div className={styles.field}>
                                        <label htmlFor="graduation_year">
                                            Graduation year
                                        </label>

                                        <input
                                            id="graduation_year"
                                            name="graduation_year"
                                            type="number"
                                            min="1950"
                                            max="2100"
                                            value={form.graduation_year}
                                            onChange={updateField}
                                            disabled={submitting}
                                        />
                                    </div>
                                </>
                            )}

                            <div
                                className={`${styles.field} ${styles.fullWidth}`}
                            >
                                <label htmlFor="additional_information">
                                    Additional information
                                </label>

                                <textarea
                                    id="additional_information"
                                    name="additional_information"
                                    rows="4"
                                    value={form.additional_information}
                                    onChange={updateField}
                                    placeholder="Share any information that may help the reviewing leadership."
                                    disabled={submitting}
                                />
                            </div>
                        </div>

                        <div className={styles.formActions}>
                            <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={() => {
                                    setShowForm(false);
                                    resetForm();
                                    setError("");
                                }}
                                disabled={submitting}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className={styles.primaryButton}
                                disabled={submitting || !selectedType}
                            >
                                {submitting
                                    ? "Submitting..."
                                    : "Submit application"}
                            </button>
                        </div>
                    </form>
                </section>
            )}

            <section className={styles.contentCard}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.eyebrow}>
                            MEMBERSHIP RECORDS
                        </span>

                        <h2>My affiliations</h2>

                        <p>
                            Your current and previous church affiliations.
                        </p>
                    </div>
                </div>

                {affiliations.length === 0 ? (
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>◎</span>
                        <h3>No affiliation records yet</h3>

                        <p>
                            Once your application is approved, your affiliation
                            will appear here.
                        </p>
                    </div>
                ) : (
                    <div className={styles.recordList}>
                        {affiliations.map((item) => (
                            <article
                                className={styles.affiliationRecord}
                                key={item.id}
                            >
                                <div className={styles.recordIcon}>✦</div>

                                <div className={styles.recordBody}>
                                    <div className={styles.recordTitle}>
                                        <h3>
                                            {item.affiliation_type_display ||
                                                formatType(
                                                    item.affiliation_type
                                                )}
                                        </h3>

                                        <span
                                            className={`${styles.status} ${
                                                item.is_active
                                                    ? styles.statusApproved
                                                    : styles.statusWithdrawn
                                            }`}
                                        >
                                            {item.is_active
                                                ? "Active"
                                                : "Inactive"}
                                        </span>
                                    </div>

                                    <p>
                                        {item.campus_name ||
                                            "Overall affiliation"}
                                    </p>

                                    <div className={styles.recordMeta}>
                                        <span>
                                            Started {formatDate(item.start_date)}
                                        </span>

                                        {item.end_date && (
                                            <span>
                                                Ended {formatDate(item.end_date)}
                                            </span>
                                        )}
                                    </div>

                                    {item.notes && (
                                        <p className={styles.recordNote}>
                                            {item.notes}
                                        </p>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <section className={styles.contentCard}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.eyebrow}>
                            APPLICATION TRACKING
                        </span>

                        <h2>My applications</h2>

                        <p>
                            Follow the progress and decisions on your
                            applications.
                        </p>
                    </div>
                </div>

                {applications.length === 0 ? (
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>▤</span>
                        <h3>No applications found</h3>

                        <p>
                            Your submitted affiliation applications will
                            appear here.
                        </p>
                    </div>
                ) : (
                    <div className={styles.applicationList}>
                        {applications.map((application) => (
                            <article
                                className={styles.applicationRecord}
                                key={application.id}
                            >
                                <div className={styles.applicationTop}>
                                    <div>
                                        <h3>
                                            {formatType(
                                                application.requested_affiliation
                                            )}
                                        </h3>

                                        <span
                                            className={styles.applicationDate}
                                        >
                                            Applied{" "}
                                            {formatDate(
                                                application.submitted_at ||
                                                    application.created_at
                                            )}
                                        </span>
                                    </div>

                                    <span
                                        className={`${styles.status} ${getStatusClass(
                                            application.status
                                        )}`}
                                    >
                                        {STATUS_LABELS[application.status] ||
                                            application.status}
                                    </span>
                                </div>

                                <div className={styles.applicationDetails}>
                                    {application.church_campus && (
                                        <span>
                                            Church campus:{" "}
                                            {application.church_campus_name ||
                                                campusName(
                                                    application.church_campus
                                                )}
                                        </span>
                                    )}

                                    {application.study_campus && (
                                        <span>
                                            Study campus:{" "}
                                            {application.study_campus_name ||
                                                studyCampusName(
                                                    application.study_campus
                                                )}
                                        </span>
                                    )}

                                    {application.other_study_campus && (
                                        <span>
                                            Institution:{" "}
                                            {application.other_study_campus}
                                        </span>
                                    )}

                                    {application.previous_campus && (
                                        <span>
                                            Former campus:{" "}
                                            {application.previous_campus_name ||
                                                campusName(
                                                    application.previous_campus
                                                )}
                                        </span>
                                    )}

                                    {application.requested_year_group_name && (
                                        <span>
                                            Requested Year Group:{" "}
                                            {
                                                application.requested_year_group_name
                                            }
                                        </span>
                                    )}
                                </div>

                                {application.decision_note && (
                                    <div className={styles.decisionNote}>
                                        <strong>
                                            Leadership decision note
                                        </strong>
                                        <p>{application.decision_note}</p>
                                    </div>
                                )}

                                {application.additional_information && (
                                    <p className={styles.additionalInfo}>
                                        Your information:{" "}
                                        {application.additional_information}
                                    </p>
                                )}
                            </article>
                        ))}
                    </div>
                )}
            </section>

            <div className={styles.refreshArea}>
                <button
                    type="button"
                    className={styles.secondaryButton}
                    onClick={refreshMembership}
                    disabled={refreshing || submitting}
                >
                    {refreshing
                        ? "Refreshing..."
                        : "↻ Refresh membership information"}
                </button>
            </div>
        </main>
    );
}