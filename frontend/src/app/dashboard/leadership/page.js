
"use client";

import { useContext, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardContext } from "../dashboard-context";
import styles from "./page.module.css";

const isDevelopment = process.env.NODE_ENV === "development";

const previewAppointment = {
    id: "dev-prayer-fellowship-head",
    area: "DEPARTMENT",
    department_name: "Prayer and Fellowship",
    department_slug: "prayer-and-fellowship",
    role: "DEPARTMENT_HEAD",
    role_name: "Department Head",
    starts_on: new Date().toISOString().slice(0, 10),
    ends_on: "",
    is_current: true,
    is_active: true,
    is_preview: true,
    member_label: "You",
};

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

function getDepartmentSlug(item) {
    const existingSlug =
        item.department_slug ||
        item.department?.slug;

    if (existingSlug) {
        return existingSlug;
    }

    const knownSlugs = {
        "music department": "music",
        "evangelism department": "evangelism",
        "communication department": "communication",
        "welfare department": "welfare",
        "sabbath school department": "sabbath-school",
        "youth department": "youth",
        "prayer and fellowship": "prayer-and-fellowship",
        "prayer and fellowship department": "prayer-and-fellowship",
    };

    const name = getAreaName(item).trim().toLowerCase();

    return knownSlugs[name] ||
        name.replace(/\s+department$/, "").replace(/\s+/g, "-");
}

function getAreaLabel(area) {
    if (area === "YEAR_GROUP") return "Year Group leadership";
    if (area === "DEPARTMENT") return "Department leadership";
    return "Church leadership";
}

function isActiveAppointment(item) {
    if (item.is_current === false || item.is_active === false) return false;

    const status = String(item.status || "").toUpperCase();

    if (["ENDED", "EXPIRED", "INACTIVE", "REVOKED"].includes(status)) {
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

    const responsibilities = useMemo(() => {
        const active = leadershipAppointments.filter(isActiveAppointment);

        const alreadyHasPreviewTarget = active.some(item =>
            getArea(item) === "DEPARTMENT" &&
            getAreaName(item).toLowerCase() === "prayer and fellowship" &&
            String(item.role).toUpperCase() === "DEPARTMENT_HEAD"
        );

        if (isDevelopment && !alreadyHasPreviewTarget) {
            active.push(previewAppointment);
        }

        return active;
    }, [leadershipAppointments]);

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
            const slug = getDepartmentSlug(item);
            router.push(`/dashboard/departments/management/${slug}`);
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
                            <strong>{item.role_name || titleCase(item.role)}</strong>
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

            {isDevelopment && (
                <p className={styles.muted}>
                    Development preview: Prayer and Fellowship Department Head
                    is temporarily assigned to you for testing.
                </p>
            )}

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
                                                    {item.is_preview
                                                        ? "Development preview"
                                                        : "Active"}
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
