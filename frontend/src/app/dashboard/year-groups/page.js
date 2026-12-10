
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

const INITIAL_GROUPS = [
    {
        id: "waldenses-1",
        name: "Waldenses I",
        description: "",
        overallLeaders: [],
        campusLeaders: [],
    },
    {
        id: "waldenses-2",
        name: "Waldenses II",
        description: "",
        overallLeaders: [],
        campusLeaders: [],
    },
    {
        id: "emeralds",
        name: "Emeralds",
        description: "",
        overallLeaders: [],
        campusLeaders: [],
    },
    {
        id: "waggoners",
        name: "Waggoners",
        description: "",
        overallLeaders: [],
        campusLeaders: [],
    },
    {
        id: "berean",
        name: "Berean",
        description: "",
        overallLeaders: [],
        campusLeaders: [],
    },
];

const CAMPUSES = [
    "Chiromo",
    "Kenya Science",
    "Kikuyu",
    "Lower Kabete",
    "Main",
    "Medical School",
    "Parklands",
    "PUEA",
    "Upper Kabete",
];

function getAssignedYearGroup(profile, account) {
    const values = [
        profile?.year_group_name,
        profile?.year_group?.name,
        typeof profile?.year_group === "string" ? profile.year_group : null,
        account?.year_group_name,
        account?.year_group?.name,
    ];

    return values.find(
        (value) => typeof value === "string" && value.trim()
    )?.trim() || null;
}

export default function YearGroupsPage() {
    const { account, profile, access } = useDashboard();

    const [groups, setGroups] = useState(INITIAL_GROUPS);
    const [search, setSearch] = useState("");
    const [selectedGroup, setSelectedGroup] = useState(null);
    const [showManagement, setShowManagement] = useState(false);
    const [editingGroup, setEditingGroup] = useState(null);
    const [form, setForm] = useState({ name: "", description: "" });

    // The backend must provide this permission after integration.
    const canManage = access?.can_manage_year_groups === true;

    const assignedGroup = getAssignedYearGroup(profile, account);

    const filteredGroups = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) return groups;

        return groups.filter((group) =>
            `${group.name} ${group.description}`.toLowerCase().includes(query)
        );
    }, [groups, search]);

    function openCreateForm() {
        setEditingGroup(null);
        setForm({ name: "", description: "" });
        setShowManagement(true);
    }

    function openEditForm(group) {
        setEditingGroup(group);
        setForm({
            name: group.name,
            description: group.description,
        });
        setShowManagement(true);
    }

    function saveGroup(event) {
        event.preventDefault();

        const name = form.name.trim();

        if (!name) return;

        if (editingGroup) {
            setGroups((current) =>
                current.map((group) =>
                    group.id === editingGroup.id
                        ? { ...group, description: form.description.trim() }
                        : group
                )
            );

            setSelectedGroup((current) =>
                current?.id === editingGroup.id
                    ? { ...current, description: form.description.trim() }
                    : current
            );
        } else {
            const duplicate = groups.some(
                (group) => group.name.toLowerCase() === name.toLowerCase()
            );

            if (duplicate) {
                window.alert("That Year Group already exists.");
                return;
            }

            const newGroup = {
                id: `year-group-${Date.now()}`,
                name,
                description: form.description.trim(),
                overallLeaders: [],
                campusLeaders: [],
            };

            setGroups((current) => [...current, newGroup]);
        }

        setShowManagement(false);
        setEditingGroup(null);
        setForm({ name: "", description: "" });
    }

    return (
        <div className={styles.page}>
            <section className={styles.hero}>
                <div className={styles.heroContent}>
                    <span className={styles.eyebrow}>CHURCH COMMUNITY</span>
                    <h1>Year Groups</h1>
                    <p>
                        Permanent communities within our church family,
                        bringing members together through fellowship,
                        spiritual growth and service.
                    </p>

                    <a href="#year-group-directory" className={styles.heroButton}>
                        Explore Year Groups
                    </a>
                </div>
                <div className={styles.heroDecoration} aria-hidden="true">
                    YG
                </div>
            </section>

            <section className={styles.myGroup}>
                <div className={styles.myGroupIcon}>◎</div>
                <div className={styles.myGroupContent}>
                    <span className={styles.eyebrowDark}>YOUR YEAR GROUP</span>
                    <h2>{assignedGroup || "No Year Group displayed"}</h2>
                    <p>
                        {assignedGroup
                            ? "Your current Year Group affiliation."
                            : "Your Year Group affiliation is not available in the current account data."}
                    </p>
                </div>
                <Link href="/dashboard/affiliations" className={styles.link}>
                    My Affiliations →
                </Link>
            </section>

            <section className={styles.directory} id="year-group-directory">
                <div className={styles.heading}>
                    <div>
                        <span className={styles.eyebrowDark}>OUR COMMUNITY</span>
                        <h2>Explore Year Groups</h2>
                        <p>
                            Select a Year Group to view its description and
                            leadership structure.
                        </p>
                    </div>

                    {canManage && (
                        <button
                            type="button"
                            className={styles.manageButton}
                            onClick={openCreateForm}
                        >
                            + Add Year Group
                        </button>
                    )}
                </div>

                <div className={styles.search}>
                    <span>⌕</span>
                    <input
                        type="search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search Year Groups..."
                        aria-label="Search Year Groups"
                    />
                    {search && (
                        <button type="button" onClick={() => setSearch("")}>
                            Clear
                        </button>
                    )}
                </div>

                {filteredGroups.length ? (
                    <div className={styles.grid}>
                        {filteredGroups.map((group, index) => (
                            <article className={styles.card} key={group.id}>
                                <div className={styles.cardTop}>
                                    <div className={`${styles.avatar} ${styles[`color${index % 4}`]}`}>
                                        {group.name.charAt(0).toUpperCase()}
                                    </div>

                                    {assignedGroup?.toLowerCase() ===
                                        group.name.toLowerCase() && (
                                        <span className={styles.currentBadge}>
                                            Your Group
                                        </span>
                                    )}
                                </div>

                                <h3>{group.name}</h3>
                                <p>
                                    {group.description ||
                                        "A description for this Year Group has not yet been added."}
                                </p>

                                <div className={styles.cardFooter}>
                                    <span>Permanent Year Group</span>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedGroup(group)}
                                    >
                                        Explore →
                                    </button>
                                </div>
                            </article>
                        ))}
                    </div>
                ) : (
                    <div className={styles.empty}>
                        <h3>No Year Groups found</h3>
                        <p>Try a different search.</p>
                    </div>
                )}
            </section>

            <section className={styles.notice}>
                <strong>Year Group administration</strong>
                <p>
                    Year Groups are permanent cohorts. Their identities are
                    retained over time. Creation, descriptions and leadership
                    appointments are managed by authorised church leadership.
                </p>
            </section>

            {selectedGroup && (
                <div
                    className={styles.backdrop}
                    onClick={() => setSelectedGroup(null)}
                >
                    <section
                        className={styles.modal}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="group-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className={styles.close}
                            onClick={() => setSelectedGroup(null)}
                            aria-label="Close"
                        >
                            ×
                        </button>

                        <span className={styles.eyebrowDark}>YEAR GROUP</span>
                        <h2 id="group-title">{selectedGroup.name}</h2>

                        <p className={styles.description}>
                            {selectedGroup.description ||
                                "No description has been added yet."}
                        </p>

                        {canManage && (
                            <button
                                type="button"
                                className={styles.editButton}
                                onClick={() => openEditForm(selectedGroup)}
                            >
                                Edit description
                            </button>
                        )}

                        <div className={styles.leadershipSection}>
                            <h3>Overall Leadership</h3>

                            {selectedGroup.overallLeaders.length ? (
                                selectedGroup.overallLeaders.map((leader, index) => (
                                    <div className={styles.leader} key={index}>
                                        <div className={styles.leaderAvatar}>
                                            {leader.name?.charAt(0) || "L"}
                                        </div>
                                        <div>
                                            <strong>{leader.name}</strong>
                                            <span>{leader.role}</span>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className={styles.emptyLeadership}>
                                    Overall leadership appointments will appear here.
                                </p>
                            )}
                        </div>

                        <div className={styles.leadershipSection}>
                            <h3>Campus Leadership</h3>

                            {selectedGroup.campusLeaders.length ? (
                                selectedGroup.campusLeaders.map((leader, index) => (
                                    <div className={styles.leader} key={index}>
                                        <div className={styles.leaderAvatar}>
                                            {leader.name?.charAt(0) || "L"}
                                        </div>
                                        <div>
                                            <strong>{leader.name}</strong>
                                            <span>
                                                {leader.campus} · {leader.role}
                                            </span>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <p className={styles.emptyLeadership}>
                                    Campus-specific leadership appointments will appear here.
                                </p>
                            )}
                        </div>

                        <button
                            type="button"
                            className={styles.closeButton}
                            onClick={() => setSelectedGroup(null)}
                        >
                            Close
                        </button>
                    </section>
                </div>
            )}

            {showManagement && canManage && (
                <div
                    className={styles.backdrop}
                    onClick={() => setShowManagement(false)}
                >
                    <section
                        className={styles.modal}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="management-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className={styles.close}
                            onClick={() => setShowManagement(false)}
                            aria-label="Close"
                        >
                            ×
                        </button>

                        <span className={styles.eyebrowDark}>
                            YEAR GROUP MANAGEMENT
                        </span>
                        <h2 id="management-title">
                            {editingGroup ? "Edit Year Group" : "Create Year Group"}
                        </h2>

                        <form className={styles.form} onSubmit={saveGroup}>
                            <label htmlFor="year-group-name">
                                Year Group name
                            </label>
                            <input
                                id="year-group-name"
                                value={form.name}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        name: event.target.value,
                                    }))
                                }
                                placeholder="e.g. Waldenses III"
                                required
                                disabled={Boolean(editingGroup)}
                            />

                            {editingGroup && (
                                <p className={styles.helper}>
                                    The identity of an existing permanent cohort
                                    cannot be changed here.
                                </p>
                            )}

                            <label htmlFor="year-group-description">
                                Description
                            </label>
                            <textarea
                                id="year-group-description"
                                value={form.description}
                                onChange={(event) =>
                                    setForm((current) => ({
                                        ...current,
                                        description: event.target.value,
                                    }))
                                }
                                rows={5}
                                placeholder="Describe this Year Group..."
                            />

                            <button type="submit" className={styles.closeButton}>
                                Save
                            </button>
                        </form>
                    </section>
                </div>
            )}

            <p className={styles.prototypeNote}>
                Frontend preview: changes made here are temporary and will not
                persist after refreshing. Backend integration is pending.
            </p>
        </div>
    );
}
