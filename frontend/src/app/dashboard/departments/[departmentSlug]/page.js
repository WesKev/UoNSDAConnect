"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useDashboard } from "../../dashboard-context";
import {
    departmentAPI,
    departmentList,
} from "../department-api";

const TABS = [
    { id: "overview", label: "Overview", icon: "bi-grid" },
    { id: "leadership", label: "Leadership", icon: "bi-people" },
    { id: "programmes", label: "Programmes", icon: "bi-calendar-event" },
    { id: "announcements", label: "Announcements", icon: "bi-megaphone" },
    { id: "suggestions", label: "Suggestions & Recommendations", icon: "bi-lightbulb" },
];

function objectId(value) {
    if (value && typeof value === "object") return value.id;
    return value;
}

function departmentIdOf(item) {
    return objectId(
        item?.department_unit?.department ??
        item?.department_unit?.department_id ??
        item?.department ??
        item?.department_id
    );
}

function unitIdOf(item) {
    return objectId(item?.department_unit);
}

function scopeOf(unit) {
    return unit?.scope || "CAMPUS";
}

function roleLabel(role) {
    const labels = {
        HEAD: "Head",
        ASSISTANT: "Assistant",
        ELDER_IN_CHARGE: "Elder in Charge",
    };

    return labels[role] || String(role || "").replaceAll("_", " ");
}

function personName(person) {
    if (!person) return "Department leader";

    if (typeof person === "string") return person;

    return (
        person.full_name ||
        person.name ||
        person.user?.full_name ||
        person.user?.name ||
        person.user?.username ||
        person.username ||
        person.email ||
        "Department leader"
    );
}

function personPhoto(person) {
    if (!person || typeof person !== "object") return null;

    return (
        person.photo ||
        person.profile_photo ||
        person.profile_picture ||
        person.user?.photo ||
        person.user?.profile_photo ||
        null
    );
}

function appointmentPerson(appointment) {
    return appointment?.user || appointment?.member || appointment?.person;
}

function campusLabel(unit) {
    return (
        unit?.campus_name ||
        unit?.campus?.name ||
        unit?.campus?.campus_name ||
        (typeof unit?.campus === "string" ? unit.campus : null) ||
        (scopeOf(unit) === "OVERALL" ? "Overall Church" : "Campus")
    );
}

function formatDate(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    return date.toLocaleDateString("en-KE", {
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

function isCurrentAppointment(appointment) {
    if (appointment?.is_active === false) return false;

    const today = new Date().toISOString().slice(0, 10);

    if (appointment?.starts_on && appointment.starts_on > today) {
        return false;
    }

    if (appointment?.ends_on && appointment.ends_on < today) {
        return false;
    }

    return true;
}

function EmptyState({ icon, title, description }) {
    return (
        <div className="text-center py-5">
            <i
                className={`bi ${icon} fs-1 mb-3 d-block`}
                style={{ color: "#8A9BA5" }}
            />
            <h6 className="fw-bold">{title}</h6>
            <p className="text-muted small mb-0">{description}</p>
        </div>
    );
}

export default function DepartmentPage() {
    const params = useParams();
    const dashboard = useDashboard();

    const departmentId = params?.departmentSlug;

    const {
        departmentAppointments = [],
        leadershipAppointments = [],
    } = dashboard || {};

    const [department, setDepartment] = useState(null);
    const [units, setUnits] = useState([]);
    const [appointments, setAppointments] = useState([]);
    const [programmes, setProgrammes] = useState([]);
    const [announcements, setAnnouncements] = useState([]);
    const [suggestions, setSuggestions] = useState([]);

    const [activeTab, setActiveTab] = useState("overview");
    const [selectedUnit, setSelectedUnit] = useState("ALL");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [notice, setNotice] = useState("");
    const [formError, setFormError] = useState("");

    const [suggestionForm, setSuggestionForm] = useState({
        type: "SUGGESTION",
        subject: "",
        message: "",
    });

    const loadDepartment = useCallback(async () => {
        if (!departmentId) return;

        setLoading(true);
        setError("");

        try {
            const [
                departmentData,
                unitData,
                programmeData,
                announcementData,
                suggestionData,
                appointmentData,
            ] = await Promise.all([
                departmentAPI.getDepartment(departmentId),
                departmentAPI.getUnits({ department: departmentId }),
                departmentAPI.getProgrammes({ department: departmentId }),
                departmentAPI.getAnnouncements({ department: departmentId }),
                departmentAPI.getSuggestions({ department: departmentId }),
                departmentAPI.getAppointments({ department: departmentId }),
            ]);

            const loadedUnits = departmentList(unitData);
            const loadedAppointments = departmentList(appointmentData);

            setDepartment(departmentData);
            setUnits(loadedUnits);
            setAppointments(loadedAppointments);
            setProgrammes(departmentList(programmeData));
            setAnnouncements(departmentList(announcementData));
            setSuggestions(departmentList(suggestionData));

            if (
                selectedUnit !== "ALL" &&
                !loadedUnits.some(
                    (unit) => String(unit.id) === String(selectedUnit)
                )
            ) {
                setSelectedUnit("ALL");
            }
        } catch (err) {
            setError(
                err.message ||
                "We could not load this department."
            );
        } finally {
            setLoading(false);
        }
    }, [departmentId]);

    useEffect(() => {
        loadDepartment();
    }, [loadDepartment]);

    const activeAppointments = useMemo(() => {
        const combined = [
            ...appointments,
            ...departmentAppointments,
        ];

        const seen = new Set();

        return combined.filter((appointment) => {
            const unit = appointment.department_unit;

            const belongsToDepartment =
                String(departmentIdOf(appointment)) === String(departmentId) ||
                (
                    unit &&
                    String(
                        objectId(unit.department)
                    ) === String(departmentId)
                );

            if (!belongsToDepartment || !isCurrentAppointment(appointment)) {
                return false;
            }

            const key = appointment.id ??
                `${appointment.user?.id}-${appointment.role}-${unitIdOf(appointment)}`;

            if (seen.has(key)) return false;

            seen.add(key);
            return true;
        });
    }, [appointments, departmentAppointments, departmentId]);

    const visibleUnits = useMemo(() => {
        if (selectedUnit === "ALL") return units;

        return units.filter(
            (unit) => String(unit.id) === String(selectedUnit)
        );
    }, [units, selectedUnit]);

    const visibleUnitIds = useMemo(
        () => new Set(visibleUnits.map((unit) => String(unit.id))),
        [visibleUnits]
    );

    const visibleAppointments = useMemo(
        () =>
            activeAppointments.filter((appointment) =>
                visibleUnitIds.has(String(unitIdOf(appointment)))
            ),
        [activeAppointments, visibleUnitIds]
    );

    const visibleProgrammes = useMemo(
        () =>
            programmes.filter((programme) =>
                visibleUnitIds.has(String(unitIdOf(programme)))
            ),
        [programmes, visibleUnitIds]
    );

    const visibleAnnouncements = useMemo(
        () =>
            announcements.filter((announcement) =>
                visibleUnitIds.has(String(unitIdOf(announcement)))
            ),
        [announcements, visibleUnitIds]
    );

    const visibleSuggestions = useMemo(
        () =>
            suggestions.filter(
                (suggestion) =>
                    String(departmentIdOf(suggestion)) ===
                    String(departmentId)
            ),
        [suggestions, departmentId]
    );

    const currentDepartmentName =
        department?.name ||
        department?.department_name ||
        "Department";

    async function submitSuggestion(event) {
        event.preventDefault();

        setFormError("");
        setNotice("");

        if (
            !suggestionForm.subject.trim() ||
            !suggestionForm.message.trim()
        ) {
            setFormError("Please complete both the subject and message.");
            return;
        }

        setSubmitting(true);

        try {
            await departmentAPI.createSuggestion({
                department: Number(departmentId),
                type: suggestionForm.type,
                subject: suggestionForm.subject.trim(),
                message: suggestionForm.message.trim(),
            });

            setSuggestionForm({
                type: "SUGGESTION",
                subject: "",
                message: "",
            });

            setNotice("Your submission has been received successfully.");

            const updated = await departmentAPI.getSuggestions({
                department: departmentId,
            });

            setSuggestions(departmentList(updated));
        } catch (err) {
            setFormError(
                err.message || "Your submission could not be sent."
            );
        } finally {
            setSubmitting(false);
        }
    }

    if (loading) {
        return (
            <main className="container py-5 text-center">
                <div
                    className="spinner-border"
                    style={{ color: "#007681" }}
                />
                <p className="text-muted mt-3">
                    Loading department...
                </p>
            </main>
        );
    }

    if (error || !department) {
        return (
            <main className="container py-5">
                <div className="alert alert-danger">
                    {error || "Department not found."}
                </div>

                <Link
                    href="/dashboard/departments"
                    className="btn btn-outline-primary"
                >
                    <i className="bi bi-arrow-left me-2" />
                    Back to Departments
                </Link>
            </main>
        );
    }

    return (
        <main className="container-fluid px-3 px-lg-4 py-4">
            <div className="mb-3">
                <Link
                    href="/dashboard/departments"
                    className="text-decoration-none small"
                    style={{ color: "#007681" }}
                >
                    <i className="bi bi-arrow-left me-2" />
                    All Departments
                </Link>
            </div>

            <section
                className="rounded-4 p-4 p-lg-5 mb-4"
                style={{
                    background:
                        "linear-gradient(120deg, #003B5C 0%, #007681 100%)",
                    color: "#FFFFFF",
                }}
            >
                <div className="row align-items-center g-4">
                    <div className="col-lg-8">
                        <span
                            className="badge rounded-pill mb-3"
                            style={{
                                backgroundColor: "rgba(255,255,255,.16)",
                                color: "#FFFFFF",
                            }}
                        >
                            UoNSDA CONNECT
                        </span>

                        <h1 className="fw-bold mb-3">
                            {currentDepartmentName}
                        </h1>

                        <p
                            className="mb-0"
                            style={{
                                maxWidth: "700px",
                                lineHeight: 1.8,
                                opacity: 0.9,
                            }}
                        >
                            {department.description ||
                                "Discover the people, programmes and activities of this department."}
                        </p>
                    </div>

                    <div className="col-lg-4 text-lg-end">
                        <div
                            className="d-inline-block rounded-3 px-4 py-3 text-start"
                            style={{
                                backgroundColor: "rgba(255,255,255,.12)",
                            }}
                        >
                            <div className="small opacity-75">
                                Department units
                            </div>
                            <div className="fs-2 fw-bold">
                                {units.length}
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <div className="d-flex flex-wrap gap-2 mb-4">
                {TABS.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className="btn btn-sm rounded-pill px-3 py-2"
                        style={{
                            backgroundColor:
                                activeTab === tab.id
                                    ? "#003B5C"
                                    : "#F0F4F6",
                            color:
                                activeTab === tab.id
                                    ? "#FFFFFF"
                                    : "#52636D",
                            border: "none",
                        }}
                    >
                        <i className={`bi ${tab.icon} me-2`} />
                        {tab.label}
                    </button>
                ))}
            </div>

            <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
                <div>
                    <h5 className="fw-bold mb-1">
                        {TABS.find((tab) => tab.id === activeTab)?.label}
                    </h5>
                    <p className="text-muted small mb-0">
                        Explore {currentDepartmentName}.
                    </p>
                </div>

                {activeTab !== "suggestions" && units.length > 0 && (
                    <div style={{ minWidth: "220px" }}>
                        <select
                            className="form-select form-select-sm"
                            value={selectedUnit}
                            onChange={(event) =>
                                setSelectedUnit(event.target.value)
                            }
                        >
                            <option value="ALL">
                                Overall and all campuses
                            </option>

                            {units.map((unit) => (
                                <option
                                    key={unit.id}
                                    value={unit.id}
                                >
                                    {scopeOf(unit) === "OVERALL"
                                        ? "Overall Department"
                                        : campusLabel(unit)}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>

            {activeTab === "overview" && (
                <div className="row g-3">
                    <div className="col-12 col-md-4">
                        <div className="card border-0 shadow-sm rounded-3 h-100">
                            <div className="card-body p-4">
                                <i className="bi bi-diagram-3 fs-3 mb-3 d-block"
                                    style={{ color: "#007681" }}
                                />
                                <h3 className="fw-bold mb-1">
                                    {visibleUnits.length}
                                </h3>
                                <p className="text-muted small mb-0">
                                    Department units
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="col-12 col-md-4">
                        <div className="card border-0 shadow-sm rounded-3 h-100">
                            <div className="card-body p-4">
                                <i className="bi bi-people fs-3 mb-3 d-block"
                                    style={{ color: "#582C83" }}
                                />
                                <h3 className="fw-bold mb-1">
                                    {visibleAppointments.length}
                                </h3>
                                <p className="text-muted small mb-0">
                                    Leadership appointments
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="col-12 col-md-4">
                        <div className="card border-0 shadow-sm rounded-3 h-100">
                            <div className="card-body p-4">
                                <i className="bi bi-calendar-event fs-3 mb-3 d-block"
                                    style={{ color: "#D86018" }}
                                />
                                <h3 className="fw-bold mb-1">
                                    {visibleProgrammes.length}
                                </h3>
                                <p className="text-muted small mb-0">
                                    Programmes
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="col-12">
                        <div className="card border-0 shadow-sm rounded-3">
                            <div className="card-body p-4">
                                <h5 className="fw-bold mb-3">
                                    About this department
                                </h5>

                                <p className="text-muted mb-0"
                                    style={{ lineHeight: 1.8 }}
                                >
                                    {department.description ||
                                        "More information about this department will be provided by its leadership."}
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="col-12">
                        <div className="card border-0 shadow-sm rounded-3">
                            <div className="card-body p-4">
                                <h5 className="fw-bold mb-3">
                                    Department units
                                </h5>

                                {visibleUnits.length === 0 ? (
                                    <EmptyState
                                        icon="bi-diagram-3"
                                        title="No department units"
                                        description="There are currently no active units to display."
                                    />
                                ) : (
                                    <div className="row g-3">
                                        {visibleUnits.map((unit) => (
                                            <div
                                                className="col-12 col-md-6 col-xl-4"
                                                key={unit.id}
                                            >
                                                <div
                                                    className="rounded-3 p-3 h-100"
                                                    style={{
                                                        backgroundColor: "#F5F8FA",
                                                    }}
                                                >
                                                    <span className="badge mb-2"
                                                        style={{
                                                            backgroundColor:
                                                                scopeOf(unit) === "OVERALL"
                                                                    ? "#EDE8F5"
                                                                    : "#E5F2F2",
                                                            color:
                                                                scopeOf(unit) === "OVERALL"
                                                                    ? "#582C83"
                                                                    : "#007681",
                                                        }}
                                                    >
                                                        {scopeOf(unit) === "OVERALL"
                                                            ? "Overall"
                                                            : "Campus"}
                                                    </span>

                                                    <h6 className="fw-bold mb-1">
                                                        {scopeOf(unit) === "OVERALL"
                                                            ? "Overall Department"
                                                            : campusLabel(unit)}
                                                    </h6>

                                                    <p className="small text-muted mb-0">
                                                        {unit.description ||
                                                            "Department unit"}
                                                    </p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeTab === "leadership" && (
                <div className="card border-0 shadow-sm rounded-3">
                    <div className="card-body p-4">
                        {visibleAppointments.length === 0 ? (
                            <EmptyState
                                icon="bi-people"
                                title="No leadership appointments"
                                description="There are currently no active appointments to display for this selection."
                            />
                        ) : (
                            <div className="row g-3">
                                {visibleAppointments.map((appointment, index) => {
                                    const person = appointmentPerson(appointment);
                                    const name = personName(person);
                                    const photo = personPhoto(person);
                                    const unit = units.find(
                                        (item) =>
                                            String(item.id) ===
                                            String(unitIdOf(appointment))
                                    );

                                    return (
                                        <div
                                            className="col-12 col-md-6 col-xl-4"
                                            key={appointment.id || index}
                                        >
                                            <div className="border rounded-3 p-3 h-100">
                                                <div className="d-flex align-items-center gap-3">
                                                    {photo ? (
                                                        <img
                                                            src={photo}
                                                            alt={name}
                                                            className="rounded-circle"
                                                            style={{
                                                                width: "54px",
                                                                height: "54px",
                                                                objectFit: "cover",
                                                            }}
                                                        />
                                                    ) : (
                                                        <div
                                                            className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                                                            style={{
                                                                width: "54px",
                                                                height: "54px",
                                                                flexShrink: 0,
                                                                backgroundColor: "#E8F1F5",
                                                                color: "#003B5C",
                                                            }}
                                                        >
                                                            {name.slice(0, 1).toUpperCase()}
                                                        </div>
                                                    )}

                                                    <div className="min-w-0">
                                                        <h6 className="fw-bold mb-1">
                                                            {name}
                                                        </h6>

                                                        <span
                                                            className="badge"
                                                            style={{
                                                                backgroundColor: "#E8F1F5",
                                                                color: "#003B5C",
                                                            }}
                                                        >
                                                            {roleLabel(appointment.role)}
                                                        </span>
                                                    </div>
                                                </div>

                                                <hr />

                                                <div className="small text-muted">
                                                    <i className="bi bi-geo-alt me-2" />
                                                    {unit
                                                        ? campusLabel(unit)
                                                        : "Department unit"}
                                                </div>

                                                {appointment.starts_on && (
                                                    <div className="small text-muted mt-2">
                                                        <i className="bi bi-calendar3 me-2" />
                                                        Since {formatDate(appointment.starts_on)}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === "programmes" && (
                <div className="row g-3">
                    {visibleProgrammes.length === 0 ? (
                        <div className="col-12">
                            <EmptyState
                                icon="bi-calendar-event"
                                title="No programmes available"
                                description="Programmes published by this department will appear here."
                            />
                        </div>
                    ) : (
                        visibleProgrammes.map((programme) => (
                            <div
                                className="col-12 col-md-6 col-xl-4"
                                key={programme.id}
                            >
                                <article className="card border-0 shadow-sm rounded-3 h-100">
                                    <div className="card-body p-4">
                                        <span className="badge mb-3"
                                            style={{
                                                backgroundColor: "#E5F2F2",
                                                color: "#007681",
                                            }}
                                        >
                                            Programme
                                        </span>

                                        <h5 className="fw-bold">
                                            {programme.title || programme.name}
                                        </h5>

                                        <p className="text-muted small"
                                            style={{ lineHeight: 1.7 }}
                                        >
                                            {programme.description ||
                                                "No additional description provided."}
                                        </p>

                                        {(programme.starts_at || programme.start_date) && (
                                            <div className="small text-muted mb-2">
                                                <i className="bi bi-calendar3 me-2" />
                                                {formatDate(
                                                    programme.starts_at ||
                                                    programme.start_date
                                                )}
                                            </div>
                                        )}

                                        {(programme.location || programme.venue) && (
                                            <div className="small text-muted">
                                                <i className="bi bi-geo-alt me-2" />
                                                {programme.location || programme.venue}
                                            </div>
                                        )}
                                    </div>
                                </article>
                            </div>
                        ))
                    )}
                </div>
            )}

            {activeTab === "announcements" && (
                <div className="d-flex flex-column gap-3">
                    {visibleAnnouncements.length === 0 ? (
                        <EmptyState
                            icon="bi-megaphone"
                            title="No announcements yet"
                            description="New department announcements will appear here."
                        />
                    ) : (
                        visibleAnnouncements.map((announcement) => (
                            <article
                                key={announcement.id}
                                className="card border-0 shadow-sm rounded-3"
                            >
                                <div className="card-body p-4">
                                    <div className="d-flex justify-content-between flex-wrap gap-2 mb-2">
                                        <h5 className="fw-bold mb-0">
                                            {announcement.title}
                                        </h5>

                                        {announcement.created_at && (
                                            <small className="text-muted">
                                                {formatDate(announcement.created_at)}
                                            </small>
                                        )}
                                    </div>

                                    <p className="text-muted mb-0"
                                        style={{ lineHeight: 1.8 }}
                                    >
                                        {announcement.content ||
                                            announcement.message ||
                                            announcement.body}
                                    </p>
                                </div>
                            </article>
                        ))
                    )}
                </div>
            )}

            {activeTab === "suggestions" && (
                <div className="row g-4">
                    <div className="col-12 col-lg-5">
                        <div className="card border-0 shadow-sm rounded-3">
                            <div className="card-body p-4">
                                <h5 className="fw-bold mb-2">
                                    Share your thoughts
                                </h5>

                                <p className="text-muted small mb-4">
                                    Submit a suggestion or recommendation
                                    to {currentDepartmentName}.
                                </p>

                                {notice && (
                                    <div className="alert alert-success">
                                        {notice}
                                    </div>
                                )}

                                {formError && (
                                    <div className="alert alert-danger">
                                        {formError}
                                    </div>
                                )}

                                <form onSubmit={submitSuggestion}>
                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Submission type
                                        </label>

                                        <select
                                            className="form-select"
                                            value={suggestionForm.type}
                                            onChange={(event) =>
                                                setSuggestionForm((previous) => ({
                                                    ...previous,
                                                    type: event.target.value,
                                                }))
                                            }
                                        >
                                            <option value="SUGGESTION">
                                                Suggestion
                                            </option>
                                            <option value="RECOMMENDATION">
                                                Recommendation
                                            </option>
                                        </select>
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Subject
                                        </label>

                                        <input
                                            type="text"
                                            className="form-control"
                                            maxLength={200}
                                            value={suggestionForm.subject}
                                            onChange={(event) =>
                                                setSuggestionForm((previous) => ({
                                                    ...previous,
                                                    subject: event.target.value,
                                                }))
                                            }
                                            placeholder="What would you like to suggest?"
                                            required
                                        />
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Message
                                        </label>

                                        <textarea
                                            className="form-control"
                                            rows="5"
                                            value={suggestionForm.message}
                                            onChange={(event) =>
                                                setSuggestionForm((previous) => ({
                                                    ...previous,
                                                    message: event.target.value,
                                                }))
                                            }
                                            placeholder="Explain your suggestion or recommendation..."
                                            required
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        className="btn w-100 fw-semibold"
                                        disabled={submitting}
                                        style={{
                                            backgroundColor: "#D86018",
                                            color: "#FFFFFF",
                                        }}
                                    >
                                        {submitting ? (
                                            <>
                                                <span className="spinner-border spinner-border-sm me-2" />
                                                Submitting...
                                            </>
                                        ) : (
                                            <>
                                                Submit
                                                <i className="bi bi-send ms-2" />
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        </div>
                    </div>

                    <div className="col-12 col-lg-7">
                        <div className="card border-0 shadow-sm rounded-3">
                            <div className="card-body p-4">
                                <h5 className="fw-bold mb-3">
                                    Your department's suggestions
                                </h5>

                                {visibleSuggestions.length === 0 ? (
                                    <EmptyState
                                        icon="bi-lightbulb"
                                        title="No submissions to display"
                                        description="Suggestions and recommendations will appear here."
                                    />
                                ) : (
                                    <div className="d-flex flex-column gap-3">
                                        {visibleSuggestions.map((suggestion) => (
                                            <div
                                                key={suggestion.id}
                                                className="border rounded-3 p-3"
                                            >
                                                <div className="d-flex justify-content-between flex-wrap gap-2 mb-2">
                                                    <h6 className="fw-bold mb-0">
                                                        {suggestion.subject}
                                                    </h6>

                                                    <span className="badge"
                                                        style={{
                                                            backgroundColor:
                                                                suggestion.status === "RESOLVED"
                                                                    ? "#E4F4E9"
                                                                    : "#FFF1E8",
                                                            color:
                                                                suggestion.status === "RESOLVED"
                                                                    ? "#287A45"
                                                                    : "#B65A1C",
                                                        }}
                                                    >
                                                        {suggestion.status || "SUBMITTED"}
                                                    </span>
                                                </div>

                                                <p className="small text-muted mb-2">
                                                    {suggestion.message}
                                                </p>

                                                <div className="small text-muted">
                                                    {suggestion.type || "SUGGESTION"}
                                                    {suggestion.submitted_at
                                                        ? ` · ${formatDate(suggestion.submitted_at)}`
                                                        : ""}
                                                </div>

                                                {suggestion.response && (
                                                    <div className="mt-3 rounded-3 p-3"
                                                        style={{
                                                            backgroundColor: "#F0F6F8",
                                                        }}
                                                    >
                                                        <strong className="small">
                                                            Department response
                                                        </strong>
                                                        <p className="small mb-0 mt-1">
                                                            {suggestion.response}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}