"use client";

import { useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardContext } from "../dashboard-context";
import styles from "./page.module.css";

const titleCase = (value = "") =>
    String(value)
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, character => character.toUpperCase());

const dateLabel = value =>
    value
        ? new Date(`${value}T00:00:00`).toLocaleDateString("en-KE", {
              day: "numeric",
              month: "short",
              year: "numeric",
          })
        : "Not specified";

function getArea(item) {
    const area = String(item.area || "").toUpperCase();

    if (area.includes("YEAR_GROUP") || item.year_group || item.year_group_name) {
        return "YEAR_GROUP";
    }

    if (area.includes("DEPARTMENT") || item.department || item.department_name) {
        return "DEPARTMENT";
    }

    return "CHURCH";
}

function getAreaName(item) {
    const area = getArea(item);

    if (area === "YEAR_GROUP") {
        return item.year_group_name || item.year_group?.name || "Year Group";
    }

    if (area === "DEPARTMENT") {
        return item.department_name || item.department?.name || "Department";
    }

    return item.scope === "OVERALL"
        ? "Overall Church"
        : item.campus_name || item.campus?.name || "Campus";
}

function getDepartmentId(item) {
    return (
        item.department_id ||
        item.department?.id ||
        (typeof item.department === "number" ? item.department : null)
    );
}

function getAreaLabel(area) {
    if (area === "YEAR_GROUP") return "Year Group leadership";
    if (area === "DEPARTMENT") return "Department leadership";
    return "Church leadership";
}

function isActiveAppointment(item) {
    if (item.is_current === false || item.is_active === false) return false;

    const appointmentStatus = String(item.status || "").toUpperCase();

    if (
        ["ENDED", "EXPIRED", "INACTIVE", "REVOKED"].includes(
            appointmentStatus
        )
    ) {
        return false;
    }

    if (item.ends_on) {
        const endDate = new Date(`${item.ends_on}T00:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (!Number.isNaN(endDate.getTime()) && endDate < today) {
            return false;
        }
    }

    return true;
}

export default function LeadershipPage() {
    const router = useRouter();

    const { access, leadershipAppointments = [] } =
        useContext(DashboardContext);

    const canView = access?.can_view_leadership === true;
    const [selectedAppointment, setSelectedAppointment] = useState(null);

    const responsibilities = useMemo(
        () => leadershipAppointments.filter(isActiveAppointment),
        [leadershipAppointments]
    );

    const groupedResponsibilities = useMemo(() => {
        const groups = {};

        responsibilities.forEach(item => {
            const area = getArea(item);
            const name = getAreaName(item);
            const key = `${area}:${name}`;

            if (!groups[key]) {
                groups[key] = {
                    area,
                    name,
                    appointments: [],
                };
            }

            groups[key].appointments.push(item);
        });

        return Object.values(groups).sort((a, b) => {
            const order = { CHURCH: 1, DEPARTMENT: 2, YEAR_GROUP: 3 };

            return order[a.area] - order[b.area] ||
                a.name.localeCompare(b.name);
        });
    }, [responsibilities]);

    function openAppointment(item) {
        if (getArea(item) === "DEPARTMENT") {
            const departmentId = getDepartmentId(item);

            if (!departmentId) {
                return;
            }

            router.push(
                `/dashboard/departments/management/${departmentId}`
            );
            return;
        }

        setSelectedAppointment(item);
    }

    if (!canView) {
        return (
            <main className={styles.page}>
                <section className={styles.contentCard}>
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>♙</span>
                        <h3>Leadership access unavailable</h3>
                        <p>
                            Your account does not currently have permission
                            to view the Leadership area.
                        </p>
                    </div>
                </section>
            </main>
        );
    }

    if (selectedAppointment) {
        const item = selectedAppointment;

        return (
            <main className={styles.page}>
                <section className={styles.contentCard}>
                    <button
                        type="button"
                        className={styles.backLink}
                        onClick={() => setSelectedAppointment(null)}
                    >
                        ← My responsibilities
                    </button>

                    <div className={styles.sectionHeading}>
                        <div>
                            <span className={styles.eyebrow}>
                                {getAreaLabel(getArea(item)).toUpperCase()}
                            </span>
                            <h2>{item.role_name || titleCase(item.role)}</h2>
                            <p>{getAreaName(item)}</p>
                        </div>

                        <span className={styles.statusCurrent}>Active</span>
                    </div>

                    <div className={styles.detailGrid}>
                        <div>
                            <span>Position</span>
                            <strong>
                                {item.role_name || titleCase(item.role)}
                            </strong>
                        </div>

                        <div>
                            <span>Assigned area</span>
                            <strong>{getAreaName(item)}</strong>
                        </div>

                        <div>
                            <span>Start date</span>
                            <strong>{dateLabel(item.starts_on)}</strong>
                        </div>

                        <div>
                            <span>End date</span>
                            <strong>{dateLabel(item.ends_on)}</strong>
                        </div>
                    </div>
                </section>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <header className={styles.heading}>
                <div>
                    <span className={styles.eyebrow}>CHURCH GOVERNANCE</span>
                    <h1>Leadership</h1>
                    <p>
                        The areas where you serve and the responsibilities
                        entrusted to you.
                    </p>
                </div>
            </header>

            {responsibilities.length > 0 ? (
                <div className={styles.appointmentList}>
                    {groupedResponsibilities.map(group => (
                        <section
                            className={styles.contentCard}
                            key={`${group.area}:${group.name}`}
                        >
                            <div className={styles.sectionHeading}>
                                <div>
                                    <span className={styles.eyebrow}>
                                        {getAreaLabel(group.area).toUpperCase()}
                                    </span>
                                    <h2>{group.name}</h2>
                                </div>
                            </div>

                            <div className={styles.appointmentList}>
                                {group.appointments.map((item, index) => {
                                    const isDepartment =
                                        group.area === "DEPARTMENT";

                                    return (
                                        <article
                                            key={item.id ?? `${group.name}-${index}`}
                                            className={styles.appointmentRecord}
                                        >
                                            <div className={styles.applicationTop}>
                                                <div>
                                                    <h3>
                                                        {item.role_name ||
                                                            titleCase(item.role)}
                                                    </h3>

                                                    <span className={styles.muted}>
                                                        {getAreaLabel(group.area)}
                                                    </span>
                                                </div>

                                                <span className={styles.statusCurrent}>
                                                    Active
                                                </span>
                                            </div>

                                            <div className={styles.detailGrid}>
                                                <div>
                                                    <span>Started</span>
                                                    <strong>
                                                        {dateLabel(item.starts_on)}
                                                    </strong>
                                                </div>

                                                <div>
                                                    <span>Appointment ends</span>
                                                    <strong>
                                                        {dateLabel(item.ends_on)}
                                                    </strong>
                                                </div>
                                            </div>

                                            <div className={styles.applicationActions}>
                                                <button
                                                    type="button"
                                                    className={styles.primaryButton}
                                                    onClick={() => openAppointment(item)}
                                                >
                                                    {isDepartment
                                                        ? "Manage Department →"
                                                        : "View Responsibility →"}
                                                </button>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            ) : (
                <section className={styles.contentCard}>
                    <div className={styles.emptyState}>
                        <span className={styles.emptyIcon}>♙</span>
                        <h3>No active leadership appointments</h3>
                        <p>
                            Your current leadership responsibilities will
                            appear here when you receive an appointment.
                        </p>
                    </div>
                </section>
            )}
        </main>
    );
}