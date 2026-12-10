
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../dashboard-context";
import styles from "./page.module.css";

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

// Illustrative frontend data. Replace with API data during integration.
const INITIAL_DEPARTMENTS = [
    {
        id: 1,
        name: "Music Department",
        description: "Coordinates music ministry, worship teams and musical development across the church.",
        category: "Worship & Music",
        units: [
            { id: 11, scope: "OVERALL", campus: null, description: "Coordinates music activities across UoNSDA." },
            { id: 12, scope: "CAMPUS", campus: "Main", description: "Coordinates music activities at Main Campus." },
        ],
        leaders: [],
        active: true,
    },
    {
        id: 2,
        name: "Evangelism Department",
        description: "Coordinates outreach, evangelism, Bible studies and community engagement.",
        category: "Mission & Outreach",
        units: [
            { id: 21, scope: "OVERALL", campus: null, description: "Coordinates outreach across all campuses." },
        ],
        leaders: [],
        active: true,
    },
    {
        id: 3,
        name: "Communication Department",
        description: "Supports church communication, media, publicity and digital engagement.",
        category: "Communication",
        units: [
            { id: 31, scope: "OVERALL", campus: null, description: "Coordinates communication across UoNSDA." },
        ],
        leaders: [],
        active: true,
    },
    {
        id: 4,
        name: "Welfare Department",
        description: "Coordinates member care, welfare initiatives and practical support.",
        category: "Member Care",
        units: [
            { id: 41, scope: "OVERALL", campus: null, description: "Coordinates welfare initiatives." },
        ],
        leaders: [],
        active: true,
    },
    {
        id: 5,
        name: "Sabbath School Department",
        description: "Supports Bible study, Sabbath School programmes and spiritual growth.",
        category: "Spiritual Growth",
        units: [
            { id: 51, scope: "OVERALL", campus: null, description: "Coordinates Sabbath School activities." },
        ],
        leaders: [],
        active: true,
    },
    {
        id: 6,
        name: "Youth Department",
        description: "Coordinates youth-focused programmes, development and participation.",
        category: "Youth Development",
        units: [
            { id: 61, scope: "OVERALL", campus: null, description: "Coordinates youth programmes across campuses." },
        ],
        leaders: [],
        active: true,
    },
];

const EMPTY_FORM = {
    name: "",
    description: "",
    category: "",
};

export default function DepartmentsPage() {
    const { access = {}, activeAffiliation } = useDashboard();

    const canManage = access.can_manage_departments === true;

    const [departments, setDepartments] = useState(INITIAL_DEPARTMENTS);
    const [search, setSearch] = useState("");
    const [scope, setScope] = useState("ALL");
    const [campus, setCampus] = useState("ALL");
    const [selectedDepartment, setSelectedDepartment] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [formError, setFormError] = useState("");
    const [activeTab, setActiveTab] = useState("directory");

    const filteredDepartments = useMemo(() => {
        return departments.filter((department) => {
            const matchesSearch =
                department.name.toLowerCase().includes(search.toLowerCase()) ||
                department.description.toLowerCase().includes(search.toLowerCase()) ||
                department.category.toLowerCase().includes(search.toLowerCase());

            const matchesScope =
                scope === "ALL" ||
                department.units.some((unit) => unit.scope === scope);

            const matchesCampus =
                campus === "ALL" ||
                department.units.some(
                    (unit) =>
                        unit.scope === "OVERALL" ||
                        unit.campus === campus
                );

            return department.active && matchesSearch && matchesScope && matchesCampus;
        });
    }, [departments, search, scope, campus]);

    const totalUnits = departments.reduce(
        (total, department) => total + department.units.length,
        0
    );

    function updateForm(event) {
        const { name, value } = event.target;
        setForm((previous) => ({ ...previous, [name]: value }));
    }

    function createDepartment(event) {
        event.preventDefault();
        setFormError("");

        if (!form.name.trim() || !form.description.trim()) {
            setFormError("Please provide a department name and description.");
            return;
        }

        const department = {
            id: Date.now(),
            name: form.name.trim(),
            description: form.description.trim(),
            category: form.category.trim() || "General",
            units: [],
            leaders: [],
            active: true,
        };

        setDepartments((previous) => [...previous, department]);
        setForm(EMPTY_FORM);
        setShowForm(false);
        setSelectedDepartment(department);
    }

    function addUnit(departmentId, unitScope, selectedCampus) {
        const newUnit = {
            id: Date.now(),
            scope: unitScope,
            campus: unitScope === "CAMPUS" ? selectedCampus : null,
            description:
                unitScope === "OVERALL"
                    ? "Overall department unit."
                    : `${selectedCampus} department unit.`,
        };

        setDepartments((previous) =>
            previous.map((department) =>
                department.id === departmentId
                    ? { ...department, units: [...department.units, newUnit] }
                    : department
            )
        );

        setSelectedDepartment((previous) =>
            previous?.id === departmentId
                ? { ...previous, units: [...previous.units, newUnit] }
                : previous
        );
    }

    function archiveDepartment(departmentId) {
        if (!window.confirm("Archive this department in this frontend preview?")) {
            return;
        }

        setDepartments((previous) =>
            previous.map((department) =>
                department.id === departmentId
                    ? { ...department, active: false }
                    : department
            )
        );

        setSelectedDepartment(null);
    }

    return (
        <div className={styles.page}>
            <section className={styles.hero}>
                <div>
                    <span className={styles.eyebrow}>CHURCH LIFE</span>
                    <h1>Departments</h1>
                    <p>
                        Discover where you can serve, grow and contribute to
                        the life and mission of UoNSDA.
                    </p>
                </div>

                {canManage && (
                    <button
                        className={styles.primaryButton}
                        onClick={() => setShowForm(true)}
                    >
                        <span>＋</span> Add department
                    </button>
                )}
            </section>

            <div className={styles.previewNotice}>
                <span className={styles.noticeIcon}>i</span>
                <div>
                    <strong>Frontend preview data</strong>
                    <p>
                        The departments displayed here are illustrative.
                        Changes made in this preview are not yet saved to the server.
                    </p>
                </div>
            </div>

            <section className={styles.stats}>
                <article className={styles.statCard}>
                    <span>ACTIVE DEPARTMENTS</span>
                    <strong>{departments.filter((item) => item.active).length}</strong>
                </article>
                <article className={styles.statCard}>
                    <span>DEPARTMENT UNITS</span>
                    <strong>{totalUnits}</strong>
                </article>
                <article className={styles.statCard}>
                    <span>YOUR CAMPUS</span>
                    <strong className={styles.campusStat}>
                        {activeAffiliation?.campus_name || "Not assigned"}
                    </strong>
                </article>
            </section>

            <div className={styles.tabs}>
                <button
                    className={activeTab === "directory" ? styles.activeTab : ""}
                    onClick={() => setActiveTab("directory")}
                >
                    Department directory
                </button>

                {canManage && (
                    <button
                        className={activeTab === "management" ? styles.activeTab : ""}
                        onClick={() => setActiveTab("management")}
                    >
                        Management
                    </button>
                )}
            </div>

            {activeTab === "directory" && (
                <>
                    <section className={styles.filters}>
                        <div className={styles.searchBox}>
                            <span>⌕</span>
                            <input
                                type="search"
                                placeholder="Search departments..."
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </div>

                        <select
                            value={scope}
                            onChange={(event) => setScope(event.target.value)}
                            aria-label="Filter by department scope"
                        >
                            <option value="ALL">All scopes</option>
                            <option value="OVERALL">Overall departments</option>
                            <option value="CAMPUS">Campus departments</option>
                        </select>

                        <select
                            value={campus}
                            onChange={(event) => setCampus(event.target.value)}
                            aria-label="Filter by campus"
                        >
                            <option value="ALL">All campuses</option>
                            {CAMPUSES.map((item) => (
                                <option key={item} value={item}>{item}</option>
                            ))}
                        </select>
                    </section>

                    <div className={styles.resultsHeading}>
                        <div>
                            <h2>Explore departments</h2>
                            <p>{filteredDepartments.length} departments found</p>
                        </div>
                    </div>

                    {filteredDepartments.length > 0 ? (
                        <div className={styles.departmentGrid}>
                            {filteredDepartments.map((department) => (
                                <article className={styles.departmentCard} key={department.id}>
                                    <div className={styles.departmentTop}>
                                        <span className={styles.departmentIcon}>✧</span>
                                        <span className={styles.category}>{department.category}</span>
                                    </div>

                                    <h3>{department.name}</h3>
                                    <p>{department.description}</p>

                                    <div className={styles.departmentMeta}>
                                        <span>
                                            {department.units.length} unit
                                            {department.units.length === 1 ? "" : "s"}
                                        </span>
                                        <span>
                                            {department.units.some((unit) => unit.scope === "OVERALL")
                                                ? "Overall"
                                                : "Campus"}
                                        </span>
                                    </div>

                                    <button
                                        className={styles.viewButton}
                                        onClick={() => setSelectedDepartment(department)}
                                    >
                                        Explore department <span>→</span>
                                    </button>
                                </article>
                            ))}
                        </div>
                    ) : (
                        <div className={styles.emptyState}>
                            <span>⌕</span>
                            <h3>No departments found</h3>
                            <p>Try another search term or change your filters.</p>
                            <button
                                onClick={() => {
                                    setSearch("");
                                    setScope("ALL");
                                    setCampus("ALL");
                                }}
                            >
                                Clear filters
                            </button>
                        </div>
                    )}
                </>
            )}

            {activeTab === "management" && canManage && (
                <section className={styles.management}>
                    <div className={styles.resultsHeading}>
                        <div>
                            <h2>Department management</h2>
                            <p>Manage department records and their organisational units.</p>
                        </div>
                        <button
                            className={styles.primaryButton}
                            onClick={() => setShowForm(true)}
                        >
                            ＋ Add department
                        </button>
                    </div>

                    <div className={styles.managementList}>
                        {departments.filter((item) => item.active).map((department) => (
                            <article key={department.id} className={styles.managementItem}>
                                <div>
                                    <strong>{department.name}</strong>
                                    <p>{department.units.length} organisational units</p>
                                </div>
                                <button onClick={() => setSelectedDepartment(department)}>
                                    Manage →
                                </button>
                            </article>
                        ))}
                    </div>
                </section>
            )}

            {selectedDepartment && (
                <div className={styles.modalBackdrop} onClick={() => setSelectedDepartment(null)}>
                    <section
                        className={styles.modal}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            className={styles.closeButton}
                            onClick={() => setSelectedDepartment(null)}
                            aria-label="Close department details"
                        >
                            ×
                        </button>

                        <span className={styles.eyebrow}>DEPARTMENT DETAILS</span>
                        <h2>{selectedDepartment.name}</h2>
                        <p className={styles.modalDescription}>
                            {selectedDepartment.description}
                        </p>

                        <div className={styles.modalSection}>
                            <h3>Organisational units</h3>

                            {selectedDepartment.units.length > 0 ? (
                                selectedDepartment.units.map((unit) => (
                                    <div className={styles.unitItem} key={unit.id}>
                                        <div>
                                            <strong>
                                                {unit.scope === "OVERALL"
                                                    ? "Overall unit"
                                                    : `${unit.campus} unit`}
                                            </strong>
                                            <p>{unit.description}</p>
                                        </div>
                                        <span>{unit.scope}</span>
                                    </div>
                                ))
                            ) : (
                                <p className={styles.muted}>
                                    No organisational units have been added yet.
                                </p>
                            )}
                        </div>

                        <div className={styles.modalSection}>
                            <h3>Department leadership</h3>
                            {selectedDepartment.leaders.length > 0 ? (
                                selectedDepartment.leaders.map((leader, index) => (
                                    <div key={index} className={styles.unitItem}>
                                        <strong>{leader.name}</strong>
                                        <span>{leader.role}</span>
                                    </div>
                                ))
                            ) : (
                                <p className={styles.muted}>
                                    Leadership appointments will appear here when connected.
                                </p>
                            )}
                        </div>

                        {canManage && (
                            <div className={styles.modalSection}>
                                <h3>Add an organisational unit</h3>
                                <div className={styles.unitActions}>
                                    <button
                                        onClick={() =>
                                            addUnit(selectedDepartment.id, "OVERALL", null)
                                        }
                                    >
                                        ＋ Overall unit
                                    </button>

                                    <select
                                        defaultValue=""
                                        onChange={(event) => {
                                            if (event.target.value) {
                                                addUnit(
                                                    selectedDepartment.id,
                                                    "CAMPUS",
                                                    event.target.value
                                                );
                                                event.target.value = "";
                                            }
                                        }}
                                    >
                                        <option value="">＋ Add campus unit</option>
                                        {CAMPUSES.map((item) => (
                                            <option key={item} value={item}>{item}</option>
                                        ))}
                                    </select>
                                </div>

                                <button
                                    className={styles.archiveButton}
                                    onClick={() => archiveDepartment(selectedDepartment.id)}
                                >
                                    Archive department
                                </button>
                            </div>
                        )}
                    </section>
                </div>
            )}

            {showForm && canManage && (
                <div className={styles.modalBackdrop} onClick={() => setShowForm(false)}>
                    <form
                        className={styles.modal}
                        onSubmit={createDepartment}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className={styles.closeButton}
                            onClick={() => setShowForm(false)}
                        >
                            ×
                        </button>

                        <span className={styles.eyebrow}>DEPARTMENT MANAGEMENT</span>
                        <h2>Create a department</h2>
                        <p className={styles.modalDescription}>
                            Add a department to the directory.
                        </p>

                        <label htmlFor="department-name">Department name</label>
                        <input
                            id="department-name"
                            name="name"
                            value={form.name}
                            onChange={updateForm}
                            placeholder="e.g. Music Department"
                            required
                        />

                        <label htmlFor="department-category">Category</label>
                        <input
                            id="department-category"
                            name="category"
                            value={form.category}
                            onChange={updateForm}
                            placeholder="e.g. Worship & Music"
                        />

                        <label htmlFor="department-description">Description</label>
                        <textarea
                            id="department-description"
                            name="description"
                            value={form.description}
                            onChange={updateForm}
                            rows={4}
                            placeholder="Describe the department's purpose..."
                            required
                        />

                        {formError && <p className={styles.formError}>{formError}</p>}

                        <button className={styles.primaryButton} type="submit">
                            Create department
                        </button>
                    </form>
                </div>
            )}

            <div className={styles.backLink}>
                <Link href="/dashboard">← Back to dashboard</Link>
            </div>
        </div>
    );
}
