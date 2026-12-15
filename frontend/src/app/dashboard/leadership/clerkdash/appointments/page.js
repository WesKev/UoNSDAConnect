"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import styles from "./appointments.module.css";

const API = "/backend-api/v1";

const EMPTY_FORM = {
    department_unit: "",
    user: "",
    role: "HEAD",
    spiritual_year: new Date().getFullYear(),
    starts_on: new Date().toISOString().slice(0, 10),
    ends_on: "",
    notes: "",
    reason: "",
};

async function apiRequest(path, options = {}) {
    const token =
        typeof window !== "undefined"
            ? sessionStorage.getItem("authToken")
            : null;

    const response = await fetch(`${API}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Token ${token}` } : {}),
            ...options.headers,
        },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        const message =
            data.detail ||
            Object.entries(data)
                .map(([key, value]) => {
                    const text = Array.isArray(value)
                        ? value.join(", ")
                        : typeof value === "string"
                            ? value
                            : JSON.stringify(value);

                    return `${key}: ${text}`;
                })
                .join("\n") ||
            "The request could not be completed.";

        throw new Error(message);
    }

    return data;
}

function formatDate(value) {
    if (!value) return "—";

    return new Date(`${value}T00:00:00`).toLocaleDateString(
        undefined,
        {
            day: "numeric",
            month: "short",
            year: "numeric",
        }
    );
}

function formatDateTime(value) {
    if (!value) return "—";

    return new Date(value).toLocaleString(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
    });
}

function getErrorMessage(error) {
    return error?.message || "Something went wrong.";
}

export default function ClerkAppointmentsPage() {
    const [activeTab, setActiveTab] = useState("appointments");

    const [appointments, setAppointments] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [units, setUnits] = useState([]);
    const [members, setMembers] = useState([]);
    const [auditEvents, setAuditEvents] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");
    const [memberSearch, setMemberSearch] = useState("");
    const [auditSearch, setAuditSearch] = useState("");

    const [statusFilter, setStatusFilter] = useState("ACTIVE");
    const [departmentFilter, setDepartmentFilter] = useState("");
    const [yearFilter, setYearFilter] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingAppointment, setEditingAppointment] = useState(null);
    const [selectedMember, setSelectedMember] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);

    const [actionTarget, setActionTarget] = useState(null);
    const [actionType, setActionType] = useState("");
    const [actionReason, setActionReason] = useState("");

    const loadAppointments = useCallback(async () => {
        const data = await apiRequest(
            "/church/department-appointments/"
        );

        setAppointments(Array.isArray(data) ? data : data.results || []);
    }, []);

    const loadStructure = useCallback(async () => {
        const [departmentData, unitData] = await Promise.all([
            apiRequest("/church/departments/"),
            apiRequest("/church/department-units/"),
        ]);

        setDepartments(
            Array.isArray(departmentData)
                ? departmentData
                : departmentData.results || []
        );

        setUnits(
            Array.isArray(unitData)
                ? unitData
                : unitData.results || []
        );
    }, []);

    const loadAudit = useCallback(async () => {
        const data = await apiRequest(
            "/church/department-appointment-audit/"
        );

        setAuditEvents(
            Array.isArray(data) ? data : data.results || []
        );
    }, []);

    const loadInitialData = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            await Promise.all([
                loadAppointments(),
                loadStructure(),
            ]);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [loadAppointments, loadStructure]);

    useEffect(() => {
        loadInitialData();
    }, [loadInitialData]);

    useEffect(() => {
        if (activeTab === "audit") {
            loadAudit().catch((err) => setError(getErrorMessage(err)));
        }
    }, [activeTab, loadAudit]);

    const loadMembers = useCallback(async (query) => {
        if (!query.trim()) {
            setMembers([]);
            return;
        }

        try {
            const data = await apiRequest(
                `/members/directory/?search=${encodeURIComponent(query)}&limit=30`
            );

            setMembers(data.results || []);
        } catch (err) {
            setError(getErrorMessage(err));
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadMembers(memberSearch);
        }, 350);

        return () => clearTimeout(timer);
    }, [memberSearch, loadMembers]);

    const selectedUnit = useMemo(
        () =>
            units.find(
                (unit) => String(unit.id) === String(form.department_unit)
            ),
        [units, form.department_unit]
    );

    const availableUnits = useMemo(() => {
        if (!departmentFilter) return units;

        return units.filter(
            (unit) =>
                String(unit.department) === String(departmentFilter)
        );
    }, [units, departmentFilter]);

    const filteredAppointments = useMemo(() => {
        return appointments.filter((appointment) => {
            const matchesSearch =
                !search ||
                [
                    appointment.user_full_name,
                    appointment.user_email,
                    appointment.department_name,
                    appointment.campus_name,
                ]
                    .filter(Boolean)
                    .some((value) =>
                        value.toLowerCase().includes(search.toLowerCase())
                    );

            const matchesStatus =
                statusFilter === "ALL" ||
                (statusFilter === "ACTIVE" && appointment.is_active) ||
                (statusFilter === "INACTIVE" && !appointment.is_active);

            const matchesDepartment =
                !departmentFilter ||
                String(
                    appointment.department_unit_details?.department ||
                    appointment.department_unit
                ) === String(departmentFilter) ||
                appointment.department_name ===
                departments.find(
                    (item) => String(item.id) === String(departmentFilter)
                )?.name;

            const matchesYear =
                !yearFilter ||
                String(appointment.spiritual_year) === String(yearFilter);

            return (
                matchesSearch &&
                matchesStatus &&
                matchesDepartment &&
                matchesYear
            );
        });
    }, [
        appointments,
        search,
        statusFilter,
        departmentFilter,
        yearFilter,
        departments,
    ]);

    const stats = useMemo(() => {
        const active = appointments.filter((item) => item.is_current);

        return {
            total: appointments.length,
            active: active.length,
            heads: active.filter(
                (item) => item.role === "HEAD"
            ).length,
            assistants: active.filter(
                (item) => item.role === "ASSISTANT"
            ).length,
            elders: active.filter(
                (item) => item.role === "ELDER_IN_CHARGE"
            ).length,
        };
    }, [appointments]);

    function updateField(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    function openCreateForm() {
        setEditingAppointment(null);
        setSelectedMember(null);
        setMemberSearch("");
        setMembers([]);
        setForm(EMPTY_FORM);
        setShowForm(true);
        setError("");
        setSuccess("");
    }

    function openEditForm(appointment) {
        setEditingAppointment(appointment);
        setSelectedMember({
            id: appointment.user,
            user_id: appointment.user,
            full_name: appointment.user_full_name,
            email: appointment.user_email,
        });

        setMemberSearch(appointment.user_full_name || "");

        setForm({
            department_unit: String(appointment.department_unit),
            user: String(appointment.user),
            role: appointment.role,
            spiritual_year: appointment.spiritual_year,
            starts_on: appointment.starts_on || "",
            ends_on: appointment.ends_on || "",
            notes: appointment.notes || "",
            reason: "",
        });

        setShowForm(true);
        setError("");
        setSuccess("");
    }

    async function saveAppointment(event) {
        event.preventDefault();

        if (!form.reason.trim()) {
            setError("An appointment reason is mandatory.");
            return;
        }

        if (!editingAppointment && !selectedMember) {
            setError("Select a member before recording the appointment.");
            return;
        }

        setSaving(true);
        setError("");
        setSuccess("");

        try {
            const payload = {
                department_unit: Number(form.department_unit),
                role: form.role,
                spiritual_year: Number(form.spiritual_year),
                starts_on: form.starts_on,
                ends_on: form.ends_on || null,
                notes: form.notes,
                reason: form.reason.trim(),
            };

            if (!editingAppointment) {
                payload.user = Number(selectedMember.user_id || selectedMember.id);
            }

            await apiRequest(
                editingAppointment
                    ? `/church/department-appointments/${editingAppointment.id}/`
                    : "/church/department-appointments/",
                {
                    method: editingAppointment ? "PATCH" : "POST",
                    body: JSON.stringify(payload),
                }
            );

            setShowForm(false);
            setSuccess(
                editingAppointment
                    ? "Appointment updated successfully."
                    : "Appointment recorded successfully."
            );

            await Promise.all([
                loadAppointments(),
                loadAudit(),
            ]);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    function openAction(appointment, action) {
        setActionTarget(appointment);
        setActionType(action);
        setActionReason("");
        setError("");
    }

    async function executeAction(event) {
        event.preventDefault();

        if (!actionReason.trim()) {
            setError("A reason is mandatory for this action.");
            return;
        }

        setSaving(true);
        setError("");

        const routes = {
            END: "end",
            REVERSED: "reverse",
            REINSTATED: "reinstate",
        };

        try {
            await apiRequest(
                `/church/department-appointments/${actionTarget.id}/${routes[actionType]}/`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        reason: actionReason.trim(),
                    }),
                }
            );

            setActionTarget(null);
            setActionType("");
            setSuccess("Appointment action completed successfully.");

            await Promise.all([
                loadAppointments(),
                loadAudit(),
            ]);
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    }

    const filteredAudit = auditEvents.filter((event) => {
        if (!auditSearch) return true;

        return [
            event.actor_name,
            event.appointee_name,
            event.department_name,
            event.reason,
            event.action,
        ]
            .filter(Boolean)
            .some((value) =>
                String(value).toLowerCase().includes(auditSearch.toLowerCase())
            );
    });

    return (
        <main className={styles.page}>
            <div className={styles.topBar}>
                <div>
                    <Link
                        href="/dashboard/leadership/clerkdash/"
                        className={styles.backLink}
                    >
                        ← Clerk Dashboard
                    </Link>

                    <p className={styles.eyebrow}>LEADERSHIP ADMINISTRATION</p>
                    <h1>Leadership Appointments</h1>
                    <p className={styles.subtitle}>
                        Record church appointments and manage leadership access.
                    </p>
                </div>

                <button
                    type="button"
                    className={styles.primaryButton}
                    onClick={openCreateForm}
                >
                    + Record Appointment
                </button>
            </div>

            {error && (
                <div className={styles.errorBanner}>
                    <span>{error}</span>
                    <button onClick={() => setError("")}>×</button>
                </div>
            )}

            {success && (
                <div className={styles.successBanner}>
                    <span>{success}</span>
                    <button onClick={() => setSuccess("")}>×</button>
                </div>
            )}

            <section className={styles.statsGrid}>
                <StatCard label="Total Records" value={stats.total} />
                <StatCard label="Current Appointments" value={stats.active} />
                <StatCard label="Department Heads" value={stats.heads} />
                <StatCard label="Assistants" value={stats.assistants} />
                <StatCard label="Elders in Charge" value={stats.elders} />
            </section>

            <div className={styles.tabs}>
                <button
                    className={activeTab === "appointments" ? styles.activeTab : ""}
                    onClick={() => setActiveTab("appointments")}
                >
                    Appointment Register
                </button>

                <button
                    className={activeTab === "audit" ? styles.activeTab : ""}
                    onClick={() => setActiveTab("audit")}
                >
                    Audit History
                </button>
            </div>

            {activeTab === "appointments" && (
                <section className={styles.panel}>
                    <div className={styles.panelHeading}>
                        <div>
                            <h2>Appointment Register</h2>
                            <p>View and manage recorded department appointments.</p>
                        </div>
                        <span className={styles.recordCount}>
                            {filteredAppointments.length} records
                        </span>
                    </div>

                    <div className={styles.filters}>
                        <input
                            type="search"
                            placeholder="Search member, department or campus..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />

                        <select
                            value={statusFilter}
                            onChange={(event) => setStatusFilter(event.target.value)}
                        >
                            <option value="ACTIVE">Current appointments</option>
                            <option value="INACTIVE">Inactive appointments</option>
                            <option value="ALL">All appointments</option>
                        </select>

                        <select
                            value={departmentFilter}
                            onChange={(event) => setDepartmentFilter(event.target.value)}
                        >
                            <option value="">All departments</option>
                            {departments.map((department) => (
                                <option key={department.id} value={department.id}>
                                    {department.name}
                                </option>
                            ))}
                        </select>

                        <input
                            type="number"
                            placeholder="Spiritual Year"
                            value={yearFilter}
                            onChange={(event) => setYearFilter(event.target.value)}
                        />
                    </div>

                    {loading ? (
                        <LoadingState />
                    ) : filteredAppointments.length === 0 ? (
                        <EmptyState message="No appointments match these filters." />
                    ) : (
                        <div className={styles.tableWrap}>
                            <table className={styles.table}>
                                <thead>
                                    <tr>
                                        <th>Member</th>
                                        <th>Department</th>
                                        <th>Unit</th>
                                        <th>Position</th>
                                        <th>Spiritual Year</th>
                                        <th>Term</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {filteredAppointments.map((appointment) => (
                                        <tr key={appointment.id}>
                                            <td>
                                                <strong>{appointment.user_full_name}</strong>
                                                <small>{appointment.user_email}</small>
                                            </td>

                                            <td>{appointment.department_name || "—"}</td>

                                            <td>
                                                <span className={styles.scopeBadge}>
                                                    {appointment.department_scope === "OVERALL"
                                                        ? "Overall"
                                                        : appointment.campus_name || "Campus"}
                                                </span>
                                            </td>

                                            <td>
                                                {appointment.role === "HEAD"
                                                    ? "Head"
                                                    : appointment.role === "ASSISTANT"
                                                        ? "Assistant"
                                                        : "Elder in Charge"}
                                            </td>

                                            <td>{appointment.spiritual_year}</td>

                                            <td>
                                                {formatDate(appointment.starts_on)}
                                                <small>
                                                    to {formatDate(appointment.ends_on)}
                                                </small>
                                            </td>

                                            <td>
                                                <span
                                                    className={
                                                        appointment.is_current
                                                            ? styles.activeBadge
                                                            : appointment.is_active
                                                                ? styles.pendingBadge
                                                                : styles.inactiveBadge
                                                    }
                                                >
                                                    {appointment.is_current
                                                        ? "Current"
                                                        : appointment.is_active
                                                            ? "Scheduled"
                                                            : "Inactive"}
                                                </span>
                                            </td>

                                            <td>
                                                <div className={styles.actionGroup}>
                                                    <button
                                                        className={styles.smallButton}
                                                        onClick={() => openEditForm(appointment)}
                                                    >
                                                        Edit
                                                    </button>

                                                    {appointment.is_active ? (
                                                        <>
                                                            <button
                                                                className={styles.smallButton}
                                                                onClick={() => openAction(appointment, "END")}
                                                            >
                                                                End
                                                            </button>

                                                            <button
                                                                className={styles.dangerButton}
                                                                onClick={() =>
                                                                    openAction(appointment, "REVERSED")
                                                                }
                                                            >
                                                                Reverse
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            className={styles.smallButton}
                                                            onClick={() =>
                                                                openAction(appointment, "REINSTATED")
                                                            }
                                                        >
                                                            Reinstate
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            )}

            {activeTab === "audit" && (
                <section className={styles.panel}>
                    <div className={styles.panelHeading}>
                        <div>
                            <h2>Appointment Audit History</h2>
                            <p>
                                A chronological record of appointment administration.
                            </p>
                        </div>
                        <span className={styles.recordCount}>
                            {filteredAudit.length} events
                        </span>
                    </div>

                    <input
                        className={styles.auditSearch}
                        type="search"
                        placeholder="Search actor, member, department or reason..."
                        value={auditSearch}
                        onChange={(event) => setAuditSearch(event.target.value)}
                    />

                    {filteredAudit.length === 0 ? (
                        <EmptyState message="No matching audit events were found." />
                    ) : (
                        <div className={styles.auditList}>
                            {filteredAudit.map((event) => (
                                <article
                                    className={styles.auditItem}
                                    key={event.id}
                                >
                                    <div className={styles.auditTop}>
                                        <div>
                                            <span className={styles.auditAction}>
                                                {(event.action || "").replaceAll("_", " ")}
                                            </span>
                                            <h3>
                                                {event.appointee_name ||
                                                    event.user_full_name ||
                                                    "Member"}
                                            </h3>
                                            <p>
                                                {event.department_name || "Department"} ·{" "}
                                                {event.role || "Position"} ·{" "}
                                                Spiritual Year {event.spiritual_year || "—"}
                                            </p>
                                        </div>

                                        <time>{formatDateTime(event.created_at)}</time>
                                    </div>

                                    <p className={styles.auditReason}>
                                        <strong>Reason:</strong>{" "}
                                        {event.reason || "No reason recorded."}
                                    </p>

                                    <p className={styles.auditActor}>
                                        Recorded by: {event.actor_name || "—"}
                                    </p>
                                </article>
                            ))}
                        </div>
                    )}
                </section>
            )}

            {showForm && (
                <div className={styles.modalOverlay}>
                    <form
                        className={styles.modal}
                        onSubmit={saveAppointment}
                    >
                        <div className={styles.modalHeader}>
                            <div>
                                <p className={styles.eyebrow}>APPOINTMENT RECORD</p>
                                <h2>
                                    {editingAppointment
                                        ? "Modify Appointment"
                                        : "Record Appointment"}
                                </h2>
                            </div>

                            <button
                                type="button"
                                className={styles.closeButton}
                                onClick={() => setShowForm(false)}
                            >
                                ×
                            </button>
                        </div>

                        {!editingAppointment && (
                            <div className={styles.field}>
                                <label>Find Member</label>
                                <input
                                    type="search"
                                    placeholder="Search by name, email or phone..."
                                    value={memberSearch}
                                    onChange={(event) => {
                                        setMemberSearch(event.target.value);
                                        setSelectedMember(null);
                                        updateField("user", "");
                                    }}
                                />

                                {members.length > 0 && !selectedMember && (
                                    <div className={styles.memberResults}>
                                        {members.map((member) => (
                                            <button
                                                type="button"
                                                key={member.id}
                                                onClick={() => {
                                                    setSelectedMember(member);
                                                    updateField("user", String(member.user_id));
                                                    setMemberSearch(member.full_name);
                                                    setMembers([]);
                                                }}
                                            >
                                                <strong>{member.full_name}</strong>
                                                <small>{member.email} · {member.phone}</small>
                                                <small>
                                                    {(member.affiliations || [])
                                                        .map((item) =>
                                                            `${item.affiliation_type} — ${item.campus_name || "Overall"}`
                                                        )
                                                        .join(" · ")}
                                                </small>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {selectedMember && (
                                    <div className={styles.selectedMember}>
                                        <strong>{selectedMember.full_name}</strong>
                                        <span>{selectedMember.email}</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSelectedMember(null);
                                                setMemberSearch("");
                                                updateField("user", "");
                                            }}
                                        >
                                            Change
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className={styles.field}>
                            <label>Department Unit</label>
                            <select
                                required
                                value={form.department_unit}
                                onChange={(event) =>
                                    updateField("department_unit", event.target.value)
                                }
                            >
                                <option value="">Select a department unit</option>

                                {units.map((unit) => (
                                    <option key={unit.id} value={unit.id}>
                                        {unit.department_name} —{" "}
                                        {unit.scope === "OVERALL"
                                            ? "Overall"
                                            : unit.campus_details?.name || "Campus"}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {selectedUnit && (
                            <div className={styles.unitInfo}>
                                Selected: <strong>{selectedUnit.department_name}</strong>
                                {" · "}
                                {selectedUnit.scope === "OVERALL"
                                    ? "Overall unit"
                                    : selectedUnit.campus_details?.name}
                            </div>
                        )}

                        <div className={styles.formGrid}>
                            <div className={styles.field}>
                                <label>Position</label>
                                <select
                                    value={form.role}
                                    onChange={(event) =>
                                        updateField("role", event.target.value)
                                    }
                                >
                                    <option value="HEAD">Department Head</option>
                                    <option value="ASSISTANT">Assistant Head</option>
                                    <option value="ELDER_IN_CHARGE">Elder in Charge</option>
                                </select>
                            </div>

                            <div className={styles.field}>
                                <label>Spiritual Year</label>
                                <input
                                    type="number"
                                    required
                                    min="2000"
                                    max="2200"
                                    value={form.spiritual_year}
                                    onChange={(event) =>
                                        updateField("spiritual_year", event.target.value)
                                    }
                                />
                            </div>

                            <div className={styles.field}>
                                <label>Start Date</label>
                                <input
                                    type="date"
                                    required
                                    value={form.starts_on}
                                    onChange={(event) =>
                                        updateField("starts_on", event.target.value)
                                    }
                                />
                            </div>

                            <div className={styles.field}>
                                <label>End Date</label>
                                <input
                                    type="date"
                                    value={form.ends_on}
                                    onChange={(event) =>
                                        updateField("ends_on", event.target.value)
                                    }
                                />
                            </div>
                        </div>

                        <div className={styles.field}>
                            <label>Additional Notes</label>
                            <textarea
                                rows="2"
                                value={form.notes}
                                onChange={(event) =>
                                    updateField("notes", event.target.value)
                                }
                                placeholder="Optional appointment notes..."
                            />
                        </div>

                        <div className={styles.field}>
                            <label>Reason for Recording / Modification *</label>
                            <textarea
                                rows="3"
                                required
                                value={form.reason}
                                onChange={(event) =>
                                    updateField("reason", event.target.value)
                                }
                                placeholder="Explain the physical appointment or authorised change..."
                            />
                        </div>

                        <div className={styles.modalActions}>
                            <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={() => setShowForm(false)}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className={styles.primaryButton}
                                disabled={saving}
                            >
                                {saving
                                    ? "Saving..."
                                    : editingAppointment
                                        ? "Save Changes"
                                        : "Record Appointment"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {actionTarget && (
                <div className={styles.modalOverlay}>
                    <form
                        className={styles.confirmModal}
                        onSubmit={executeAction}
                    >
                        <p className={styles.eyebrow}>APPOINTMENT CONTROL</p>

                        <h2>
                            {actionType === "END"
                                ? "End Appointment"
                                : actionType === "REVERSED"
                                    ? "Reverse Appointment"
                                    : "Reinstate Appointment"}
                        </h2>

                        <p>
                            {actionTarget.user_full_name} —{" "}
                            {actionTarget.department_name}
                        </p>

                        <div className={styles.field}>
                            <label>Reason *</label>
                            <textarea
                                rows="4"
                                required
                                value={actionReason}
                                onChange={(event) =>
                                    setActionReason(event.target.value)
                                }
                                placeholder="Provide the reason for this action..."
                            />
                        </div>

                        <div className={styles.modalActions}>
                            <button
                                type="button"
                                className={styles.secondaryButton}
                                onClick={() => setActionTarget(null)}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className={
                                    actionType === "REVERSED"
                                        ? styles.dangerButton
                                        : styles.primaryButton
                                }
                                disabled={saving}
                            >
                                {saving ? "Processing..." : "Confirm Action"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
}

function StatCard({ label, value }) {
    return (
        <article className={styles.statCard}>
            <span>{label}</span>
            <strong>{value}</strong>
        </article>
    );
}

function LoadingState() {
    return (
        <div className={styles.emptyState}>Loading records...</div>
    );
}

function EmptyState({ message }) {
    return (
        <div className={styles.emptyState}>{message}</div>
    );
}