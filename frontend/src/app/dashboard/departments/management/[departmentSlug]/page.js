"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useDashboard } from "../../../dashboard-context";
import {
    departmentAPI,
    departmentList,
} from "../../department-api";

const ROLES = {
    HEAD: "Head",
    ASSISTANT: "Assistant",
    ELDER_IN_CHARGE: "Elder in Charge",
};

const TABS = [
    { id: "overview", label: "Overview", icon: "bi-grid" },
    { id: "leadership", label: "Leadership", icon: "bi-person-badge" },
    { id: "members", label: "Members", icon: "bi-people" },
    { id: "programmes", label: "Programmes", icon: "bi-calendar-event" },
    { id: "announcements", label: "Announcements", icon: "bi-megaphone" },
    { id: "suggestions", label: "Suggestions", icon: "bi-lightbulb" },
    { id: "chat", label: "Department chat", icon: "bi-chat-dots" },
];

const MANAGEMENT_ROLES = ["HEAD", "ASSISTANT"];

function getId(value) {
    if (value && typeof value === "object") return value.id;
    return value;
}

function getUnitId(item) {
    return getId(item?.department_unit);
}

function getDepartmentId(item) {
    return getId(
        item?.department_unit?.department ??
        item?.department ??
        item?.department_id
    );
}

function getUser(appointment) {
    return appointment?.user ||
        appointment?.member ||
        appointment?.person ||
        null;
}

function getUserId(appointment) {
    const user = getUser(appointment);
    return getId(user) ?? appointment?.user_id;
}

function getUserName(user) {
    if (!user) return "Department member";

    if (typeof user === "string") return user;

    return (
        user.full_name ||
        user.name ||
        user.user?.full_name ||
        user.user?.name ||
        user.username ||
        user.user?.username ||
        user.email ||
        "Department member"
    );
}

function getUserPhoto(user) {
    if (!user || typeof user !== "object") return null;

    return (
        user.photo ||
        user.profile_photo ||
        user.profile_picture ||
        user.user?.photo ||
        user.user?.profile_photo ||
        null
    );
}

function getRole(role) {
    return ROLES[role] || String(role || "").replaceAll("_", " ");
}

function getCampus(unit) {
    return (
        unit?.campus_name ||
        unit?.campus?.name ||
        unit?.campus?.campus_name ||
        (typeof unit?.campus === "string" ? unit.campus : null) ||
        "Campus"
    );
}

function isCurrent(appointment) {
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

function formatDate(value) {
    if (!value) return "Not specified";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Not specified";

    return date.toLocaleDateString("en-KE", {
        day: "numeric",
        month: "short",
        year: "numeric",
    });
}

function ErrorMessage({ children }) {
    if (!children) return null;

    return (
        <div className="alert alert-danger py-2 small">
            {children}
        </div>
    );
}

function EmptyState({ icon, title, description }) {
    return (
        <div className="text-center py-5">
            <i className={`bi ${icon} fs-1 d-block mb-3 text-muted`} />
            <h6 className="fw-bold">{title}</h6>
            <p className="small text-muted mb-0">{description}</p>
        </div>
    );
}

function SectionCard({ title, subtitle, children, action }) {
    return (
        <section className="card border-0 shadow-sm rounded-3">
            <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-3 mb-4">
                    <div>
                        <h5 className="fw-bold mb-1">{title}</h5>
                        {subtitle && (
                            <p className="text-muted small mb-0">
                                {subtitle}
                            </p>
                        )}
                    </div>
                    {action}
                </div>

                {children}
            </div>
        </section>
    );
}

export default function DepartmentManagementPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const dashboard = useDashboard();

    const departmentId = params?.departmentSlug;
    const requestedScope =
        searchParams.get("scope")?.toUpperCase() || "OVERALL";
    const requestedCampus = searchParams.get("campus");

    const {
        departmentAppointments = [],
        leadershipAppointments = [],
        account = {},
    } = dashboard || {};

    const [department, setDepartment] = useState(null);
    const [units, setUnits] = useState([]);
    const [unit, setUnit] = useState(null);
    const [appointments, setAppointments] = useState([]);
    const [programmes, setProgrammes] = useState([]);
    const [announcements, setAnnouncements] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [messages, setMessages] = useState([]);

    const [activeTab, setActiveTab] = useState("overview");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [programmeForm, setProgrammeForm] = useState({
        title: "",
        description: "",
        starts_at: "",
        ends_at: "",
        location: "",
    });

    const [announcementForm, setAnnouncementForm] = useState({
        title: "",
        content: "",
    });

    const [editingProgramme, setEditingProgramme] = useState(null);
    const [editingAnnouncement, setEditingAnnouncement] = useState(null);

    const [suggestionResponses, setSuggestionResponses] = useState({});
    const [chatMessage, setChatMessage] = useState("");

    const [submitting, setSubmitting] = useState(false);

    const isOverall = requestedScope === "OVERALL";

    const currentUserId =
        account?.user?.id ||
        account?.id ||
        dashboard?.profile?.user?.id ||
        dashboard?.profile?.id;

    const loadWorkspace = useCallback(async (showLoader = true) => {
        if (!departmentId) return;

        if (showLoader) setLoading(true);
        else setRefreshing(true);

        setError("");

        try {
            const [
                departmentData,
                unitData,
                appointmentData,
            ] = await Promise.all([
                departmentAPI.getDepartment(departmentId),
                departmentAPI.getUnits({ department: departmentId }),
                departmentAPI.getAppointments({ department: departmentId }),
            ]);

            const loadedUnits = departmentList(unitData);
            const loadedAppointments = departmentList(appointmentData);

            const matchingUnit = loadedUnits.find((item) => {
                if (isOverall) {
                    return item.scope === "OVERALL";
                }

                const campusId = getId(item.campus);

                return (
                    item.scope === "CAMPUS" &&
                    (
                        String(item.id) === String(requestedCampus) ||
                        String(campusId) === String(requestedCampus)
                    )
                );
            });

            setDepartment(departmentData);
            setUnits(loadedUnits);
            setAppointments(loadedAppointments);
            setUnit(matchingUnit || null);

            if (!matchingUnit) {
                setProgrammes([]);
                setAnnouncements([]);
                setSuggestions([]);
                setMessages([]);

                setError(
                    isOverall
                        ? "The overall department unit could not be found."
                        : "The requested campus department unit could not be found."
                );

                return;
            }

            const [
                programmeData,
                announcementData,
                suggestionData,
            ] = await Promise.all([
                departmentAPI.getProgrammes({
                    department_unit: matchingUnit.id,
                }),
                departmentAPI.getAnnouncements({
                    department_unit: matchingUnit.id,
                }),
                departmentAPI.getSuggestions({
                    department: departmentId,
                }),
            ]);

            setProgrammes(departmentList(programmeData));
            setAnnouncements(departmentList(announcementData));
            setSuggestions(departmentList(suggestionData));

            if (canUseChatFromAppointments(
                matchingUnit,
                loadedAppointments,
                departmentAppointments,
                currentUserId
            )) {
                const chatData = await departmentAPI.getChatMessages({
                    department_unit: matchingUnit.id,
                });

                setMessages(departmentList(chatData));
            } else {
                setMessages([]);
            }
        } catch (err) {
            setError(
                err.message ||
                "Unable to load the department workspace."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [
        departmentId,
        isOverall,
        requestedCampus,
        departmentAppointments,
        currentUserId,
    ]);

    useEffect(() => {
        loadWorkspace();
    }, [loadWorkspace]);

    const allAppointments = useMemo(() => {
        const combined = [
            ...appointments,
            ...departmentAppointments,
        ];

        const seen = new Set();

        return combined.filter((appointment) => {
            if (
                String(getDepartmentId(appointment)) !==
                    String(departmentId) ||
                !isCurrent(appointment)
            ) {
                return false;
            }

            const key =
                appointment.id ??
                `${getUserId(appointment)}-${appointment.role}-${getUnitId(appointment)}`;

            if (seen.has(key)) return false;

            seen.add(key);
            return true;
        });
    }, [
        appointments,
        departmentAppointments,
        departmentId,
    ]);

    const unitAppointments = useMemo(() => {
        if (!unit) return [];

        return allAppointments.filter(
            (appointment) =>
                String(getUnitId(appointment)) === String(unit.id)
        );
    }, [allAppointments, unit]);

    const overallMembership = useMemo(() => {
        return allAppointments.filter((appointment) => {
            const appointmentUnit = units.find(
                (item) =>
                    String(item.id) ===
                    String(getUnitId(appointment))
            );

            if (!appointmentUnit) return false;

            if (appointmentUnit.scope === "OVERALL") {
                return true;
            }

            return (
                appointmentUnit.scope === "CAMPUS" &&
                MANAGEMENT_ROLES.includes(appointment.role)
            );
        });
    }, [allAppointments, units]);

    const campusMembership = useMemo(
        () => unitAppointments,
        [unitAppointments]
    );

    const members = isOverall
        ? overallMembership
        : campusMembership;

    const isOHE =
        account?.can_manage_departments === true ||
        account?.canManageDepartments === true ||
        account?.can_manage_leadership === true ||
        account?.canManageLeadership === true;

    const canManageUnit =
        isOHE ||
        unitAppointments.some((appointment) =>
            MANAGEMENT_ROLES.includes(appointment.role)
        );

    const canManageSuggestions =
        isOHE ||
        (
            isOverall &&
            unitAppointments.some((appointment) =>
                MANAGEMENT_ROLES.includes(appointment.role)
            )
        );

    const canAccessChat =
        isOHE ||
        (
            isOverall
                ? overallMembership.some(
                    (appointment) =>
                        String(getUserId(appointment)) ===
                        String(currentUserId)
                )
                : campusMembership.some(
                    (appointment) =>
                        String(getUserId(appointment)) ===
                        String(currentUserId)
                )
        );

    const visibleTabs = TABS.filter((tab) => {
        if (tab.id === "suggestions" && !isOverall) return false;
        if (tab.id === "chat" && !canAccessChat) return false;

        return true;
    });

    useEffect(() => {
        if (
            !visibleTabs.some((tab) => tab.id === activeTab)
        ) {
            setActiveTab("overview");
        }
    }, [visibleTabs, activeTab]);

    function showSuccess(message) {
        setSuccess(message);
        setError("");

        window.setTimeout(() => {
            setSuccess("");
        }, 4500);
    }

    async function handleProgrammeSubmit(event) {
        event.preventDefault();

        if (!canManageUnit || !unit) return;

        setSubmitting(true);
        setError("");

        try {
            const payload = {
                department_unit: unit.id,
                title: programmeForm.title.trim(),
                description: programmeForm.description.trim(),
                starts_at: programmeForm.starts_at || null,
                ends_at: programmeForm.ends_at || null,
                location: programmeForm.location.trim(),
            };

            if (editingProgramme) {
                await departmentAPI.updateProgramme(
                    editingProgramme.id,
                    payload
                );
                showSuccess("Programme updated successfully.");
            } else {
                await departmentAPI.createProgramme(payload);
                showSuccess("Programme published successfully.");
            }

            setProgrammeForm({
                title: "",
                description: "",
                starts_at: "",
                ends_at: "",
                location: "",
            });

            setEditingProgramme(null);

            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to save programme.");
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteProgramme(id) {
        if (!canManageUnit) return;

        if (!window.confirm("Delete this programme?")) return;

        try {
            await departmentAPI.deleteProgramme(id);
            showSuccess("Programme deleted.");
            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to delete programme.");
        }
    }

    async function handleAnnouncementSubmit(event) {
        event.preventDefault();

        if (!canManageUnit || !unit) return;

        setSubmitting(true);
        setError("");

        try {
            const payload = {
                department_unit: unit.id,
                title: announcementForm.title.trim(),
                content: announcementForm.content.trim(),
            };

            if (editingAnnouncement) {
                await departmentAPI.updateAnnouncement(
                    editingAnnouncement.id,
                    payload
                );

                showSuccess("Announcement updated successfully.");
            } else {
                await departmentAPI.createAnnouncement(payload);
                showSuccess("Announcement published successfully.");
            }

            setAnnouncementForm({
                title: "",
                content: "",
            });

            setEditingAnnouncement(null);

            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to publish announcement.");
        } finally {
            setSubmitting(false);
        }
    }

    async function deleteAnnouncement(id) {
        if (!canManageUnit) return;

        if (!window.confirm("Delete this announcement?")) return;

        try {
            await departmentAPI.deleteAnnouncement(id);
            showSuccess("Announcement deleted.");
            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to delete announcement.");
        }
    }

    async function respondToSuggestion(id) {
        if (!canManageSuggestions) return;

        const response = suggestionResponses[id]?.trim();

        if (!response) {
            setError("Enter a response before submitting.");
            return;
        }

        setSubmitting(true);

        try {
            await departmentAPI.respondToSuggestion(id, {
                response,
            });

            setSuggestionResponses((previous) => ({
                ...previous,
                [id]: "",
            }));

            showSuccess("Suggestion response submitted.");
            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to respond to suggestion.");
        } finally {
            setSubmitting(false);
        }
    }

    async function reopenSuggestion(id) {
        if (!canManageSuggestions) return;

        try {
            await departmentAPI.reopenSuggestion(id);
            showSuccess("Suggestion reopened.");
            await loadWorkspace(false);
        } catch (err) {
            setError(err.message || "Unable to reopen suggestion.");
        }
    }

    async function sendMessage(event) {
        event.preventDefault();

        if (!canAccessChat || !unit || !chatMessage.trim()) return;

        setSubmitting(true);

        try {
            await departmentAPI.sendChatMessage({
                department_unit: unit.id,
                message: chatMessage.trim(),
            });

            setChatMessage("");

            const data = await departmentAPI.getChatMessages({
                department_unit: unit.id,
            });

            setMessages(departmentList(data));
        } catch (err) {
            setError(err.message || "Unable to send message.");
        } finally {
            setSubmitting(false);
        }
    }

    function editProgramme(programme) {
        setEditingProgramme(programme);

        setProgrammeForm({
            title: programme.title || "",
            description: programme.description || "",
            starts_at: programme.starts_at
                ? programme.starts_at.slice(0, 16)
                : "",
            ends_at: programme.ends_at
                ? programme.ends_at.slice(0, 16)
                : "",
            location: programme.location || "",
        });

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function editAnnouncement(announcement) {
        setEditingAnnouncement(announcement);

        setAnnouncementForm({
            title: announcement.title || "",
            content:
                announcement.content ||
                announcement.message ||
                announcement.body ||
                "",
        });

        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    if (loading) {
        return (
            <main className="container py-5 text-center">
                <div
                    className="spinner-border"
                    style={{ color: "#007681" }}
                />
                <p className="text-muted mt-3">
                    Loading department workspace...
                </p>
            </main>
        );
    }

    if (!department || !unit) {
        return (
            <main className="container py-5">
                <div className="alert alert-danger">
                    {error || "Department workspace unavailable."}
                </div>

                <Link
                    href="/dashboard/departments"
                    className="btn btn-outline-primary"
                >
                    Back to Departments
                </Link>
            </main>
        );
    }

    const departmentName =
        department.name ||
        department.department_name ||
        "Department";

    return (
        <main className="container-fluid px-3 px-lg-4 py-4">
            <div className="mb-3">
                <Link
                    href={`/dashboard/departments/${departmentId}`}
                    className="text-decoration-none small"
                    style={{ color: "#007681" }}
                >
                    <i className="bi bi-arrow-left me-2" />
                    Back to Department
                </Link>
            </div>

            <header
                className="rounded-4 p-4 p-lg-5 mb-4"
                style={{
                    background:
                        "linear-gradient(120deg, #003B5C, #007681)",
                    color: "#FFFFFF",
                }}
            >
                <div className="d-flex justify-content-between align-items-start flex-wrap gap-3">
                    <div>
                        <span
                            className="badge rounded-pill mb-3"
                            style={{
                                backgroundColor: "rgba(255,255,255,.17)",
                                color: "#FFFFFF",
                            }}
                        >
                            DEPARTMENT MANAGEMENT
                        </span>

                        <h2 className="fw-bold mb-2">
                            {departmentName}
                        </h2>

                        <p className="mb-2 opacity-75">
                            {isOverall
                                ? "Overall Department Unit"
                                : `${getCampus(unit)} Department Unit`}
                        </p>

                        <span className="small opacity-75">
                            {isOverall
                                ? "Organisation-wide department workspace"
                                : "Campus department workspace"}
                        </span>
                    </div>

                    <button
                        type="button"
                        className="btn btn-light btn-sm"
                        onClick={() => loadWorkspace(false)}
                        disabled={refreshing}
                    >
                        <i className="bi bi-arrow-clockwise me-2" />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>
                </div>
            </header>

            {success && (
                <div className="alert alert-success py-2">
                    <i className="bi bi-check-circle me-2" />
                    {success}
                </div>
            )}

            <ErrorMessage>{error}</ErrorMessage>

            {!canManageUnit && (
                <div className="alert alert-info">
                    <i className="bi bi-info-circle me-2" />
                    You have access to this department workspace, but
                    your appointment does not grant content-management
                    privileges.
                </div>
            )}

            <div className="d-flex flex-wrap gap-2 mb-4">
                {visibleTabs.map((tab) => (
                    <button
                        type="button"
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className="btn btn-sm rounded-pill px-3 py-2"
                        style={{
                            border: "none",
                            backgroundColor:
                                activeTab === tab.id
                                    ? "#003B5C"
                                    : "#F0F4F6",
                            color:
                                activeTab === tab.id
                                    ? "#FFFFFF"
                                    : "#52636D",
                        }}
                    >
                        <i className={`bi ${tab.icon} me-2`} />
                        {tab.label}
                    </button>
                ))}
            </div>

            {activeTab === "overview" && (
                <div className="row g-3">
                    {[
                        {
                            title: "Unit leadership",
                            value: unitAppointments.length,
                            icon: "bi-people",
                            color: "#007681",
                        },
                        {
                            title: "Department members",
                            value: members.length,
                            icon: "bi-person-lines-fill",
                            color: "#582C83",
                        },
                        {
                            title: "Programmes",
                            value: programmes.length,
                            icon: "bi-calendar-event",
                            color: "#D86018",
                        },
                        {
                            title: "Announcements",
                            value: announcements.length,
                            icon: "bi-megaphone",
                            color: "#7D2248",
                        },
                    ].map((item) => (
                        <div
                            className="col-12 col-sm-6 col-xl-3"
                            key={item.title}
                        >
                            <div className="card border-0 shadow-sm rounded-3 h-100">
                                <div className="card-body p-4">
                                    <i
                                        className={`bi ${item.icon} fs-3 d-block mb-3`}
                                        style={{ color: item.color }}
                                    />
                                    <h3 className="fw-bold mb-1">
                                        {item.value}
                                    </h3>
                                    <p className="text-muted small mb-0">
                                        {item.title}
                                    </p>
                                </div>
                            </div>
                        </div>
                    ))}

                    <div className="col-12">
                        <SectionCard
                            title="Workspace information"
                            subtitle="Current department unit and access scope"
                        >
                            <div className="row g-3">
                                <div className="col-md-6">
                                    <small className="text-muted d-block">
                                        Department
                                    </small>
                                    <strong>{departmentName}</strong>
                                </div>

                                <div className="col-md-6">
                                    <small className="text-muted d-block">
                                        Unit
                                    </small>
                                    <strong>
                                        {isOverall
                                            ? "Overall"
                                            : getCampus(unit)}
                                    </strong>
                                </div>

                                <div className="col-md-6">
                                    <small className="text-muted d-block">
                                        Scope
                                    </small>
                                    <strong>
                                        {isOverall
                                            ? "Organisation-wide"
                                            : "Campus"}
                                    </strong>
                                </div>

                                <div className="col-md-6">
                                    <small className="text-muted d-block">
                                        Management access
                                    </small>
                                    <strong>
                                        {canManageUnit
                                            ? "Enabled"
                                            : "Read only"}
                                    </strong>
                                </div>
                            </div>
                        </SectionCard>
                    </div>
                </div>
            )}

            {activeTab === "leadership" && (
                <SectionCard
                    title="Leadership appointments"
                    subtitle="Current appointments within this exact department unit"
                >
                    {unitAppointments.length === 0 ? (
                        <EmptyState
                            icon="bi-person-badge"
                            title="No active appointments"
                            description="No current department leadership appointments were found."
                        />
                    ) : (
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead>
                                    <tr>
                                        <th>Leader</th>
                                        <th>Role</th>
                                        <th>Appointment date</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {unitAppointments.map((appointment, index) => {
                                        const person = getUser(appointment);
                                        const name = getUserName(person);
                                        const photo = getUserPhoto(person);

                                        return (
                                            <tr key={appointment.id || index}>
                                                <td>
                                                    <div className="d-flex align-items-center gap-2">
                                                        {photo ? (
                                                            <img
                                                                src={photo}
                                                                alt={name}
                                                                className="rounded-circle"
                                                                style={{
                                                                    width: 38,
                                                                    height: 38,
                                                                    objectFit: "cover",
                                                                }}
                                                            />
                                                        ) : (
                                                            <div
                                                                className="rounded-circle d-flex align-items-center justify-content-center fw-bold"
                                                                style={{
                                                                    width: 38,
                                                                    height: 38,
                                                                    backgroundColor: "#E8F1F5",
                                                                    color: "#003B5C",
                                                                }}
                                                            >
                                                                {name[0]?.toUpperCase()}
                                                            </div>
                                                        )}

                                                        <strong>{name}</strong>
                                                    </div>
                                                </td>

                                                <td>{getRole(appointment.role)}</td>

                                                <td>
                                                    {formatDate(appointment.starts_on)}
                                                </td>

                                                <td>
                                                    <span className="badge bg-success">
                                                        Active
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    <div className="alert alert-light border small mb-0 mt-3">
                        Leadership appointments are managed through the
                        authorised appointment-management process. This
                        workspace does not create or alter appointments
                        without the required appointment-management
                        authority.
                    </div>
                </SectionCard>
            )}

            {activeTab === "members" && (
                <SectionCard
                    title="Department members"
                    subtitle={
                        isOverall
                            ? "Overall leaders and campus Heads and Assistants from this department."
                            : "All current leaders appointed to this campus department unit."
                    }
                >
                    {members.length === 0 ? (
                        <EmptyState
                            icon="bi-people"
                            title="No current members"
                            description="Members appear here when they hold active appointments."
                        />
                    ) : (
                        <div className="table-responsive">
                            <table className="table align-middle">
                                <thead>
                                    <tr>
                                        <th>Member</th>
                                        <th>Appointment</th>
                                        <th>Unit</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {members.map((appointment, index) => {
                                        const person = getUser(appointment);
                                        const associatedUnit = units.find(
                                            (item) =>
                                                String(item.id) ===
                                                String(getUnitId(appointment))
                                        );

                                        return (
                                            <tr key={appointment.id || index}>
                                                <td>
                                                    <strong>
                                                        {getUserName(person)}
                                                    </strong>
                                                </td>

                                                <td>
                                                    {getRole(appointment.role)}
                                                </td>

                                                <td>
                                                    {associatedUnit?.scope === "OVERALL"
                                                        ? "Overall Department"
                                                        : getCampus(associatedUnit || {})}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </SectionCard>
            )}

            {activeTab === "programmes" && (
                <div className="row g-4">
                    {canManageUnit && (
                        <div className="col-12 col-xl-5">
                            <SectionCard
                                title={
                                    editingProgramme
                                        ? "Edit programme"
                                        : "Publish a programme"
                                }
                                subtitle="Create a programme for this department unit."
                            >
                                <form onSubmit={handleProgrammeSubmit}>
                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Programme title
                                        </label>
                                        <input
                                            className="form-control"
                                            required
                                            maxLength={200}
                                            value={programmeForm.title}
                                            onChange={(event) =>
                                                setProgrammeForm((previous) => ({
                                                    ...previous,
                                                    title: event.target.value,
                                                }))
                                            }
                                        />
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Description
                                        </label>
                                        <textarea
                                            className="form-control"
                                            rows="4"
                                            value={programmeForm.description}
                                            onChange={(event) =>
                                                setProgrammeForm((previous) => ({
                                                    ...previous,
                                                    description: event.target.value,
                                                }))
                                            }
                                        />
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Location / Venue
                                        </label>
                                        <input
                                            className="form-control"
                                            value={programmeForm.location}
                                            onChange={(event) =>
                                                setProgrammeForm((previous) => ({
                                                    ...previous,
                                                    location: event.target.value,
                                                }))
                                            }
                                        />
                                    </div>

                                    <div className="row g-2 mb-3">
                                        <div className="col-12 col-md-6">
                                            <label className="form-label fw-semibold">
                                                Start
                                            </label>
                                            <input
                                                type="datetime-local"
                                                className="form-control"
                                                value={programmeForm.starts_at}
                                                onChange={(event) =>
                                                    setProgrammeForm((previous) => ({
                                                        ...previous,
                                                        starts_at: event.target.value,
                                                    }))
                                                }
                                            />
                                        </div>

                                        <div className="col-12 col-md-6">
                                            <label className="form-label fw-semibold">
                                                End
                                            </label>
                                            <input
                                                type="datetime-local"
                                                className="form-control"
                                                value={programmeForm.ends_at}
                                                onChange={(event) =>
                                                    setProgrammeForm((previous) => ({
                                                        ...previous,
                                                        ends_at: event.target.value,
                                                    }))
                                                }
                                            />
                                        </div>
                                    </div>

                                    <div className="d-flex gap-2">
                                        <button
                                            className="btn fw-semibold flex-grow-1"
                                            type="submit"
                                            disabled={submitting}
                                            style={{
                                                backgroundColor: "#003B5C",
                                                color: "#FFFFFF",
                                            }}
                                        >
                                            {submitting
                                                ? "Saving..."
                                                : editingProgramme
                                                    ? "Update programme"
                                                    : "Publish programme"}
                                        </button>

                                        {editingProgramme && (
                                            <button
                                                type="button"
                                                className="btn btn-outline-secondary"
                                                onClick={() => {
                                                    setEditingProgramme(null);
                                                    setProgrammeForm({
                                                        title: "",
                                                        description: "",
                                                        starts_at: "",
                                                        ends_at: "",
                                                        location: "",
                                                    });
                                                }}
                                            >
                                                Cancel
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </SectionCard>
                        </div>
                    )}

                    <div className={canManageUnit ? "col-12 col-xl-7" : "col-12"}>
                        <SectionCard
                            title="Published programmes"
                            subtitle="Programmes belonging to this department unit."
                        >
                            {programmes.length === 0 ? (
                                <EmptyState
                                    icon="bi-calendar-event"
                                    title="No programmes yet"
                                    description="Published programmes will appear here."
                                />
                            ) : (
                                <div className="d-flex flex-column gap-3">
                                    {programmes.map((programme) => (
                                        <article
                                            key={programme.id}
                                            className="border rounded-3 p-3"
                                        >
                                            <div className="d-flex justify-content-between gap-3">
                                                <div>
                                                    <h6 className="fw-bold mb-2">
                                                        {programme.title}
                                                    </h6>

                                                    <p className="small text-muted mb-2">
                                                        {programme.description}
                                                    </p>

                                                    {programme.starts_at && (
                                                        <div className="small text-muted">
                                                            <i className="bi bi-calendar3 me-2" />
                                                            {formatDate(programme.starts_at)}
                                                        </div>
                                                    )}

                                                    {programme.location && (
                                                        <div className="small text-muted mt-1">
                                                            <i className="bi bi-geo-alt me-2" />
                                                            {programme.location}
                                                        </div>
                                                    )}
                                                </div>

                                                {canManageUnit && (
                                                    <div className="d-flex gap-2 align-items-start">
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-primary"
                                                            onClick={() => editProgramme(programme)}
                                                            title="Edit"
                                                        >
                                                            <i className="bi bi-pencil" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-danger"
                                                            onClick={() => deleteProgramme(programme.id)}
                                                            title="Delete"
                                                        >
                                                            <i className="bi bi-trash" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </SectionCard>
                    </div>
                </div>
            )}

            {activeTab === "announcements" && (
                <div className="row g-4">
                    {canManageUnit && (
                        <div className="col-12 col-xl-5">
                            <SectionCard
                                title={
                                    editingAnnouncement
                                        ? "Edit announcement"
                                        : "Publish announcement"
                                }
                                subtitle="Communicate with this department unit."
                            >
                                <form onSubmit={handleAnnouncementSubmit}>
                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Title
                                        </label>
                                        <input
                                            className="form-control"
                                            required
                                            maxLength={200}
                                            value={announcementForm.title}
                                            onChange={(event) =>
                                                setAnnouncementForm((previous) => ({
                                                    ...previous,
                                                    title: event.target.value,
                                                }))
                                            }
                                        />
                                    </div>

                                    <div className="mb-3">
                                        <label className="form-label fw-semibold">
                                            Announcement
                                        </label>
                                        <textarea
                                            className="form-control"
                                            rows="6"
                                            required
                                            value={announcementForm.content}
                                            onChange={(event) =>
                                                setAnnouncementForm((previous) => ({
                                                    ...previous,
                                                    content: event.target.value,
                                                }))
                                            }
                                        />
                                    </div>

                                    <div className="d-flex gap-2">
                                        <button
                                            className="btn fw-semibold flex-grow-1"
                                            type="submit"
                                            disabled={submitting}
                                            style={{
                                                backgroundColor: "#D86018",
                                                color: "#FFFFFF",
                                            }}
                                        >
                                            {submitting
                                                ? "Saving..."
                                                : editingAnnouncement
                                                    ? "Update announcement"
                                                    : "Publish announcement"}
                                        </button>

                                        {editingAnnouncement && (
                                            <button
                                                type="button"
                                                className="btn btn-outline-secondary"
                                                onClick={() => {
                                                    setEditingAnnouncement(null);
                                                    setAnnouncementForm({
                                                        title: "",
                                                        content: "",
                                                    });
                                                }}
                                            >
                                                Cancel
                                            </button>
                                        )}
                                    </div>
                                </form>
                            </SectionCard>
                        </div>
                    )}

                    <div className={canManageUnit ? "col-12 col-xl-7" : "col-12"}>
                        <SectionCard
                            title="Announcements"
                            subtitle="Published department communications."
                        >
                            {announcements.length === 0 ? (
                                <EmptyState
                                    icon="bi-megaphone"
                                    title="No announcements"
                                    description="New announcements will appear here."
                                />
                            ) : (
                                <div className="d-flex flex-column gap-3">
                                    {announcements.map((announcement) => (
                                        <article
                                            className="border rounded-3 p-3"
                                            key={announcement.id}
                                        >
                                            <div className="d-flex justify-content-between gap-3">
                                                <div>
                                                    <h6 className="fw-bold mb-2">
                                                        {announcement.title}
                                                    </h6>

                                                    <p className="text-muted small mb-2"
                                                        style={{ whiteSpace: "pre-wrap" }}
                                                    >
                                                        {announcement.content ||
                                                            announcement.message ||
                                                            announcement.body}
                                                    </p>

                                                    <small className="text-muted">
                                                        {formatDate(announcement.created_at)}
                                                    </small>
                                                </div>

                                                {canManageUnit && (
                                                    <div className="d-flex gap-2 align-items-start">
                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-primary"
                                                            onClick={() => editAnnouncement(announcement)}
                                                        >
                                                            <i className="bi bi-pencil" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            className="btn btn-sm btn-outline-danger"
                                                            onClick={() => deleteAnnouncement(announcement.id)}
                                                        >
                                                            <i className="bi bi-trash" />
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </SectionCard>
                    </div>
                </div>
            )}

            {activeTab === "suggestions" && isOverall && (
                <SectionCard
                    title="Suggestions and recommendations"
                    subtitle="Department-wide submissions from the church community."
                >
                    {suggestions.length === 0 ? (
                        <EmptyState
                            icon="bi-lightbulb"
                            title="No submissions yet"
                            description="Suggestions and recommendations will appear here."
                        />
                    ) : (
                        <div className="d-flex flex-column gap-3">
                            {suggestions.map((suggestion) => (
                                <article
                                    key={suggestion.id}
                                    className="border rounded-3 p-3"
                                >
                                    <div className="d-flex justify-content-between flex-wrap gap-2 mb-2">
                                        <div>
                                            <h6 className="fw-bold mb-1">
                                                {suggestion.subject}
                                            </h6>

                                            <small className="text-muted">
                                                {suggestion.type || "SUGGESTION"}
                                                {" · "}
                                                {formatDate(suggestion.submitted_at)}
                                            </small>
                                        </div>

                                        <span className="badge bg-light text-dark">
                                            {suggestion.status || "SUBMITTED"}
                                        </span>
                                    </div>

                                    <p className="small text-muted mb-3"
                                        style={{ whiteSpace: "pre-wrap" }}
                                    >
                                        {suggestion.message}
                                    </p>

                                    {suggestion.response && (
                                        <div className="rounded-3 p-3 mb-3"
                                            style={{ backgroundColor: "#F0F6F8" }}
                                        >
                                            <strong className="small">
                                                Department response
                                            </strong>

                                            <p className="small mb-0 mt-1">
                                                {suggestion.response}
                                            </p>
                                        </div>
                                    )}

                                    {canManageSuggestions && (
                                        <div>
                                            <textarea
                                                className="form-control mb-2"
                                                rows="3"
                                                placeholder="Write a department response..."
                                                value={
                                                    suggestionResponses[suggestion.id] || ""
                                                }
                                                onChange={(event) =>
                                                    setSuggestionResponses((previous) => ({
                                                        ...previous,
                                                        [suggestion.id]: event.target.value,
                                                    }))
                                                }
                                            />

                                            <div className="d-flex flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm fw-semibold"
                                                    disabled={submitting}
                                                    onClick={() =>
                                                        respondToSuggestion(suggestion.id)
                                                    }
                                                    style={{
                                                        backgroundColor: "#003B5C",
                                                        color: "#FFFFFF",
                                                    }}
                                                >
                                                    Submit response
                                                </button>

                                                {suggestion.status === "RESOLVED" && (
                                                    <button
                                                        type="button"
                                                        className="btn btn-sm btn-outline-secondary"
                                                        onClick={() =>
                                                            reopenSuggestion(suggestion.id)
                                                        }
                                                    >
                                                        Reopen
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </article>
                            ))}
                        </div>
                    )}
                </SectionCard>
            )}

            {activeTab === "chat" && canAccessChat && (
                <SectionCard
                    title="Department member chat"
                    subtitle={
                        isOverall
                            ? "Communication for overall department members, including campus Heads and Assistants."
                            : "Internal communication for members of this campus department unit."
                    }
                >
                    <div
                        className="rounded-3 p-3 mb-3"
                        style={{
                            backgroundColor: "#F5F8FA",
                            minHeight: "350px",
                            maxHeight: "520px",
                            overflowY: "auto",
                        }}
                    >
                        {messages.length === 0 ? (
                            <EmptyState
                                icon="bi-chat-dots"
                                title="No messages yet"
                                description="Start the conversation with your department members."
                            />
                        ) : (
                            messages.map((message, index) => {
                                const sender =
                                    message.sender ||
                                    message.user ||
                                    message.member;

                                const senderId = getId(sender);
                                const mine =
                                    currentUserId &&
                                    String(senderId) === String(currentUserId);

                                return (
                                    <div
                                        key={message.id || index}
                                        className={`d-flex mb-3 ${
                                            mine
                                                ? "justify-content-end"
                                                : "justify-content-start"
                                        }`}
                                    >
                                        <div
                                            className="rounded-3 p-3"
                                            style={{
                                                maxWidth: "80%",
                                                backgroundColor: mine
                                                    ? "#E5F2F2"
                                                    : "#FFFFFF",
                                                border: "1px solid #E8ECEF",
                                            }}
                                        >
                                            {!mine && (
                                                <strong
                                                    className="small d-block mb-1"
                                                    style={{ color: "#003B5C" }}
                                                >
                                                    {getUserName(sender)}
                                                </strong>
                                            )}

                                            <p className="mb-1"
                                                style={{ whiteSpace: "pre-wrap" }}
                                            >
                                                {message.message}
                                            </p>

                                            <small className="text-muted">
                                                {formatDate(message.created_at)}
                                            </small>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <form
                        onSubmit={sendMessage}
                        className="d-flex gap-2 align-items-end"
                    >
                        <textarea
                            className="form-control"
                            rows="2"
                            placeholder="Write a message to department members..."
                            value={chatMessage}
                            onChange={(event) =>
                                setChatMessage(event.target.value)
                            }
                        />

                        <button
                            type="submit"
                            className="btn fw-semibold"
                            disabled={submitting || !chatMessage.trim()}
                            style={{
                                backgroundColor: "#003B5C",
                                color: "#FFFFFF",
                                minHeight: "48px",
                            }}
                        >
                            <i className="bi bi-send" />
                        </button>
                    </form>
                </SectionCard>
            )}
        </main>
    );
}

function canUseChatFromAppointments(
    unit,
    loadedAppointments,
    contextAppointments,
    currentUserId
) {
    if (!currentUserId) return false;

    const appointments = [
        ...loadedAppointments,
        ...contextAppointments,
    ];

    return appointments.some((appointment) => {
        if (!isCurrent(appointment)) return false;

        if (
            String(getUserId(appointment)) !==
            String(currentUserId)
        ) {
            return false;
        }

        if (unit.scope === "CAMPUS") {
            return (
                String(getUnitId(appointment)) ===
                String(unit.id)
            );
        }

        if (
            String(getUnitId(appointment)) ===
            String(unit.id)
        ) {
            return true;
        }

        const appointmentUnit = appointment.department_unit;

        return (
            appointmentUnit?.scope === "CAMPUS" &&
            MANAGEMENT_ROLES.includes(appointment.role)
        );
    });
}