
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

const DEPARTMENTS = [
    {
        id: 1,
        name: "Music Department",
        description: "Coordinates music activities, worship teams and musical development across the church.",
        slug: "music",
    },
    {
        id: 2,
        name: "Evangelism Department",
        description: "Coordinates outreach, evangelism, Bible studies and community engagement.",
        slug: "evangelism",
    },
    {
        id: 3,
        name: "Communication Department",
        description: "Supports church communication, media, publicity and digital engagement.",
        slug: "communication",
    },
    {
        id: 4,
        name: "Welfare Department",
        description: "Coordinates member care, welfare initiatives and practical support.",
        slug: "welfare",
    },
    {
        id: 5,
        name: "Sabbath School Department",
        description: "Supports Bible study, Sabbath School programmes and spiritual growth.",
        slug: "sabbath-school",
    },
    {
        id: 6,
        name: "Youth Department",
        description: "Coordinates youth-focused programmes, development and participation.",
        slug: "youth",
    },
    {
        id: 7,
        name: "Prayer and Fellowship",
        description: "Coordinates prayer initiatives, encourages fellowship and supports spiritual growth across the church.",
        slug: "prayer-and-fellowship",
    },
];

function isAppointmentActive(item) {
    if (item.is_current === false || item.is_active === false) {
        return false;
    }

    const status = String(item.status || "").toUpperCase();

    if (["ENDED", "EXPIRED", "INACTIVE", "REVOKED"].includes(status)) {
        return false;
    }

    if (item.ends_on) {
        const end = new Date(`${item.ends_on}T00:00:00`);
        const today = new Date();

        today.setHours(0, 0, 0, 0);

        if (!Number.isNaN(end.getTime()) && end < today) {
            return false;
        }
    }

    return true;
}

function getDepartmentName(item) {
    return (
        item.department_name ||
        item.department?.name ||
        item.department?.title ||
        ""
    );
}

function normalise(value = "") {
    return String(value)
        .toLowerCase()
        .replace(/ department$/, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

export default function DepartmentsPage() {
    const router = useRouter();

    const {
        departmentAppointments = [],
        leadershipAppointments = [],
    } = useDashboard();

    const [activeTab, setActiveTab] = useState("directory");
    const [search, setSearch] = useState("");

    const managedDepartments = useMemo(() => {
        const uniqueAppointments = new Map();

        [...departmentAppointments, ...leadershipAppointments].forEach(item => {
            if (!isAppointmentActive(item)) return;

            const area = String(item.area || "").toUpperCase();

            const isDepartmentAppointment =
                area.includes("DEPARTMENT") ||
                item.department ||
                item.department_name;

            if (!isDepartmentAppointment) return;

            const key = item.id ?? [
                getDepartmentName(item),
                item.role,
                item.starts_on,
            ].join(":");

            uniqueAppointments.set(key, item);
        });

        const departmentSlugs = new Set(
            [...uniqueAppointments.values()]
                .map(item => normalise(getDepartmentName(item)))
                .filter(Boolean)
        );

        return DEPARTMENTS.filter(department =>
            departmentSlugs.has(department.slug)
        );
    }, [departmentAppointments, leadershipAppointments]);

    const filteredDepartments = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) return DEPARTMENTS;

        return DEPARTMENTS.filter(department =>
            department.name.toLowerCase().includes(query) ||
            department.description.toLowerCase().includes(query)
        );
    }, [search]);

    function openDepartment(slug) {
        router.push(`/dashboard/departments/${slug}`);
    }

    function openDepartmentManagement(slug) {
        router.push(`/dashboard/departments/management/${slug}`);
    }

    return (
        <main className={styles.page}>
            <section className={styles.hero}>
                <div>
                    <span className={styles.eyebrow}>CHURCH LIFE</span>
                    <h1>Departments</h1>
                    <p>
                        Explore the departments of UoNSDA, discover their work
                        and find opportunities to participate and serve.
                    </p>
                </div>
            </section>

            <nav className={styles.tabs}>
                <button
                    type="button"
                    className={activeTab === "directory" ? styles.activeTab : ""}
                    onClick={() => setActiveTab("directory")}
                >
                    Departments
                </button>

                {managedDepartments.length > 0 && (
                    <button
                        type="button"
                        className={activeTab === "management" ? styles.activeTab : ""}
                        onClick={() => setActiveTab("management")}
                    >
                        Department Management
                    </button>
                )}
            </nav>

            {activeTab === "directory" && (
                <>
                    <section className={styles.filters}>
                        <div className={styles.searchBox}>
                            <span>⌕</span>
                            <input
                                type="search"
                                placeholder="Search departments..."
                                value={search}
                                onChange={event => setSearch(event.target.value)}
                            />
                        </div>
                    </section>

                    <div className={styles.resultsHeading}>
                        <div>
                            <h2>Explore departments</h2>
                            <p>
                                {filteredDepartments.length} departments
                            </p>
                        </div>
                    </div>

                    {filteredDepartments.length > 0 ? (
                        <div className={styles.departmentGrid}>
                            {filteredDepartments.map(department => (
                                <article
                                    className={styles.departmentCard}
                                    key={department.id}
                                >
                                    <div className={styles.departmentTop}>
                                        <span className={styles.departmentIcon}>
                                            ✧
                                        </span>
                                    </div>

                                    <h3>{department.name}</h3>
                                    <p>{department.description}</p>

                                    <button
                                        type="button"
                                        className={styles.viewButton}
                                        onClick={() => openDepartment(department.slug)}
                                    >
                                        View department <span>→</span>
                                    </button>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className={styles.emptyState}>
                            <h3>No departments found</h3>
                            <p>Try another search term.</p>

                            <button
                                type="button"
                                onClick={() => setSearch("")}
                            >
                                Clear search
                            </button>
                        </div>
                    )}
                </>
            )}

            {activeTab === "management" && managedDepartments.length > 0 && (
                <section className={styles.management}>
                    <div className={styles.resultsHeading}>
                        <div>
                            <h2>Department Management</h2>
                            <p>
                                Open a department where you hold an active
                                leadership appointment.
                            </p>
                        </div>
                    </div>

                    <div className={styles.managementList}>
                        {managedDepartments.map(department => (
                            <article
                                className={styles.managementItem}
                                key={department.id}
                            >
                                <div>
                                    <strong>{department.name}</strong>
                                    <p>
                                        Open your department responsibilities
                                        and management tools.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() =>
                                        openDepartmentManagement(department.slug)
                                    }
                                >
                                    Manage department →
                                </button>
                            </article>
                        ))}
                    </div>
                </section>
            )}
        </main>
    );
}
