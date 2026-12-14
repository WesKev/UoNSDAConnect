"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useDashboard } from "../../dashboard-context";
import styles from "./page.module.css";

const DEPARTMENTS = {
    "prayer-and-fellowship": {
        name: "Prayer and Fellowship",
        description: "Coordinates prayer initiatives, encourages fellowship and supports spiritual growth across the church.",
    },
    music: {
        name: "Music Department",
        description: "Coordinates music activities, worship teams and musical development across the church.",
    },
    evangelism: {
        name: "Evangelism Department",
        description: "Coordinates outreach, evangelism, Bible studies and community engagement.",
    },
    communication: {
        name: "Communication Department",
        description: "Supports church communication, media, publicity and digital engagement.",
    },
    welfare: {
        name: "Welfare Department",
        description: "Coordinates member care, welfare initiatives and practical support.",
    },
    "sabbath-school": {
        name: "Sabbath School Department",
        description: "Supports Bible study, Sabbath School programmes and spiritual growth.",
    },
    youth: {
        name: "Youth Department",
        description: "Coordinates youth-focused programmes, development and participation.",
    },
};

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

const CONTENT_PREFIX = "uonsda-department-management-";
const SUGGESTION_PREFIX = "uonsda-department-suggestions-";

const normalise = value => String(value || "").toLowerCase()
    .replace(/ department$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const departmentName = item =>
    item.department_name || item.department?.name ||
    item.department?.title || "";

const campusName = item =>
    item.campus_name || item.campus?.name ||
    (typeof item.campus === "string" ? item.campus : "") ||
    item.department_unit?.campus_name || "";

function active(item) {
    if (item.is_current === false || item.is_active === false) return false;
    if (["ENDED", "EXPIRED", "INACTIVE", "REVOKED"].includes(
        String(item.status || "").toUpperCase()
    )) return false;

    if (item.ends_on) {
        const end = new Date(`${item.ends_on}T00:00:00`);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (!Number.isNaN(end.getTime()) && end < today) return false;
    }

    return true;
}

function scopeOf(item) {
    const value = String(
        item.scope || item.department_scope ||
        item.unit_scope || item.department_unit?.scope || ""
    ).toUpperCase();

    if (value.includes("OVERALL")) return "OVERALL";
    if (value.includes("CAMPUS")) return "CAMPUS";
    return campusName(item) ? "CAMPUS" : "OVERALL";
}

function roleLabel(item) {
    return item.role_name || String(item.role || "Department leader")
        .replaceAll("_", " ").toLowerCase()
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function leaderName(item) {
    return item.member_label || item.member_name ||
        item.member?.full_name || item.member?.name ||
        [item.member?.first_name, item.member?.last_name]
            .filter(Boolean).join(" ") ||
        "Department leader";
}

function personName(item) {
    return item.addedBy || item.author || item.created_by_name ||
        item.created_by?.full_name || item.created_by?.name ||
        "Author not recorded";
}

function personPhoto(item) {
    return item.addedByPhoto || item.authorPhoto ||
        item.profile_photo || item.created_by?.profile_photo ||
        item.created_by?.photo || "";
}

function read(key, fallback) {
    try {
        const saved = localStorage.getItem(key);
        return saved ? JSON.parse(saved) : fallback;
    } catch {
        return fallback;
    }
}

function SearchBox({ value, onChange, placeholder }) {
    return (
        <input
            type="search"
            value={value}
            onChange={event => onChange(event.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            style={{
                width: "100%",
                maxWidth: 420,
                padding: "11px 13px",
                marginBottom: 18,
                border: "1px solid #dce4e8",
                borderRadius: 8,
                fontSize: 13,
                outlineColor: "#007681",
            }}
        />
    );
}

function Author({ item }) {
    const name = personName(item);
    const photo = personPhoto(item);

    return (
        <div style={{
            display: "flex",
            alignItems: "center",
            gap: 9,
            marginTop: 12,
        }}>
            {photo ? (
                <img
                    src={photo}
                    alt=""
                    width="34"
                    height="34"
                    style={{
                        borderRadius: "50%",
                        objectFit: "cover",
                    }}
                />
            ) : (
                <span style={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    display: "grid",
                    placeItems: "center",
                    background: "#eaf3f5",
                    color: "#007681",
                    fontWeight: 700,
                }}>
                    {name.charAt(0).toUpperCase()}
                </span>
            )}
            <span style={{ fontSize: 12, color: "#63727d" }}>
                {name}
            </span>
        </div>
    );
}

export default function DepartmentWorkspacePage() {
    const router = useRouter();
    const { departmentSlug: slug } = useParams();
    const department = DEPARTMENTS[slug];

    const {
        account,
        profile,
        departmentAppointments = [],
        leadershipAppointments = [],
    } = useDashboard();

    const appointments = useMemo(() => {
        const unique = new Map();

        [...departmentAppointments, ...leadershipAppointments].forEach(item => {
            const area = String(item.area || "").toUpperCase();

            if (
                !(area.includes("DEPARTMENT") || item.department || item.department_name) ||
                !active(item) ||
                normalise(departmentName(item)) !== slug
            ) return;

            const key = item.id || [
                departmentName(item),
                item.role,
                scopeOf(item),
                campusName(item),
            ].join(":");

            unique.set(key, item);
        });

        return [...unique.values()];
    }, [departmentAppointments, leadershipAppointments, slug]);

    const [activeTab, setActiveTab] = useState("Overview");
    const [publicContent, setPublicContent] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [programmeSearch, setProgrammeSearch] = useState("");
    const [announcementSearch, setAnnouncementSearch] = useState("");
    const [suggestionForm, setSuggestionForm] = useState({
        type: "SUGGESTION",
        subject: "",
        message: "",
    });
    const [suggestionNotice, setSuggestionNotice] = useState("");

    const tabs = [
        "Overview",
        "Leadership team",
        "Programmes",
        "Announcements",
        "Suggestions & Recommendations",
    ];

    useEffect(() => {
        if (!department) return;

        setLoaded(false);

        const keys = [
            `${CONTENT_PREFIX}${slug}-overall`,
            ...CAMPUSES.map(campus =>
                `${CONTENT_PREFIX}${slug}-campus-${normalise(campus)}`
            ),
        ];

        setPublicContent(keys.map(key => read(key, {})));
        setSuggestions(read(`${SUGGESTION_PREFIX}${slug}`, []));
        setLoaded(true);
    }, [slug, department]);

    useEffect(() => {
        if (!loaded || !department) return;

        try {
            localStorage.setItem(
                `${SUGGESTION_PREFIX}${slug}`,
                JSON.stringify(suggestions)
            );
        } catch {}
    }, [suggestions, loaded, slug, department]);

    const overview =
        publicContent.find(item => item.overview?.trim())?.overview ||
        department?.description || "";

    const programmes = publicContent.flatMap(item =>
        item.programmes || []
    );

    const announcements = publicContent.flatMap(item =>
        item.announcements || []
    );

    const filteredProgrammes = programmes.filter(item =>
        [
            item.title,
            item.description,
            item.date,
            item.venue,
            personName(item),
        ].join(" ").toLowerCase().includes(programmeSearch.toLowerCase())
    );

    const filteredAnnouncements = announcements.filter(item =>
        [
            item.title,
            item.message,
            personName(item),
        ].join(" ").toLowerCase().includes(announcementSearch.toLowerCase())
    );

    function submitSuggestion(event) {
        event.preventDefault();

        if (!suggestionForm.subject.trim() || !suggestionForm.message.trim()) {
            setSuggestionNotice("Please complete the subject and message fields.");
            return;
        }

        const author =
            profile?.full_name || profile?.name ||
            account?.full_name || account?.name ||
            "Department member";

        const photo =
            profile?.profile_photo_url || profile?.profile_photo ||
            profile?.photo_url || profile?.photo ||
            account?.profile_photo_url || account?.avatar_url || "";

        setSuggestions(items => [{
            id: crypto.randomUUID(),
            ...suggestionForm,
            subject: suggestionForm.subject.trim(),
            message: suggestionForm.message.trim(),
            submittedBy: author,
            submittedByPhoto: photo,
            submittedAt: new Date().toISOString(),
            status: "PENDING",
            response: "",
        }, ...items]);

        setSuggestionForm({
            type: "SUGGESTION",
            subject: "",
            message: "",
        });

        setSuggestionNotice(
            "Your submission has been saved in this browser preview."
        );
    }

    if (!department) {
        return (
            <main className={styles.page}>
                <section className={styles.mainPanel}>
                    <h2>Department not found</h2>
                    <button
                        className={styles.primaryButton}
                        onClick={() => router.push("/dashboard/departments")}
                    >
                        Back to departments
                    </button>
                </section>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <button
                className={styles.backButton}
                onClick={() => router.push("/dashboard/departments")}
            >
                ← Back to department directory
            </button>

            <header className={styles.header}>
                <div>
                    <span className={styles.eyebrow}>UoNSDA DEPARTMENTS</span>
                    <h1>{department.name}</h1>
                    <p>{department.description}</p>
                </div>
            </header>

            <div className={styles.workspace}>
                <aside className={styles.sidebar}>
                    <span className={styles.sidebarLabel}>DEPARTMENT</span>
                    <nav className={styles.navigation}>
                        {tabs.map(tab => (
                            <button
                                key={tab}
                                className={
                                    activeTab === tab
                                        ? styles.activeTab
                                        : styles.tab
                                }
                                onClick={() => setActiveTab(tab)}
                            >
                                {tab}
                            </button>
                        ))}
                    </nav>
                </aside>

                <section className={styles.mainPanel}>
                    {!loaded ? (
                        <p>Loading department information...</p>
                    ) : (
                        <>
                            {activeTab === "Overview" && (
                                <section className={styles.section}>
                                    <div className={styles.sectionHeader}>
                                        <div>
                                            <span className={styles.eyebrow}>
                                                ABOUT THIS DEPARTMENT
                                            </span>
                                            <h2>Overview</h2>
                                        </div>
                                    </div>
                                    <p style={{
                                        color: "#536571",
                                        fontSize: 14,
                                        lineHeight: 1.8,
                                        whiteSpace: "pre-wrap",
                                    }}>
                                        {overview}
                                    </p>
                                </section>
                            )}

                            {activeTab === "Leadership team" && (
                                <section className={styles.section}>
                                    <div className={styles.sectionHeader}>
                                        <div>
                                            <span className={styles.eyebrow}>
                                                PEOPLE WHO SERVE
                                            </span>
                                            <h2>Leadership team</h2>
                                            <p>
                                                Official department leadership
                                                appointments.
                                            </p>
                                        </div>
                                    </div>

                                    {appointments.length ? (
                                        <div className={styles.recordList}>
                                            {appointments.map((item, index) => {
                                                const name = leaderName(item);
                                                const photo =
                                                    item.profile_photo ||
                                                    item.member?.profile_photo ||
                                                    item.member?.photo;

                                                return (
                                                    <article
                                                        className={styles.record}
                                                        key={item.id || index}
                                                    >
                                                        <div style={{
                                                            display: "flex",
                                                            alignItems: "center",
                                                            gap: 13,
                                                        }}>
                                                            {photo ? (
                                                                <img
                                                                    src={photo}
                                                                    alt=""
                                                                    width="48"
                                                                    height="48"
                                                                    style={{
                                                                        borderRadius: "50%",
                                                                        objectFit: "cover",
                                                                    }}
                                                                />
                                                            ) : (
                                                                <span style={{
                                                                    width: 48,
                                                                    height: 48,
                                                                    borderRadius: "50%",
                                                                    display: "grid",
                                                                    placeItems: "center",
                                                                    background: "#eaf3f5",
                                                                    color: "#007681",
                                                                    fontWeight: 700,
                                                                }}>
                                                                    {name.charAt(0).toUpperCase()}
                                                                </span>
                                                            )}
                                                            <div>
                                                                <strong>{name}</strong>
                                                                <span>{roleLabel(item)}</span>
                                                                <span>
                                                                    {scopeOf(item) === "OVERALL"
                                                                        ? "Overall department"
                                                                        : `${campusName(item)} Campus`}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </article>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        <div className={styles.emptyState}>
                                            <h3>No leadership records available</h3>
                                            <p>Department leadership appointments will appear here.</p>
                                        </div>
                                    )}
                                </section>
                            )}

                            {activeTab === "Programmes" && (
                                <section className={styles.section}>
                                    <div className={styles.sectionHeader}>
                                        <div>
                                            <span className={styles.eyebrow}>
                                                DEPARTMENT ACTIVITIES
                                            </span>
                                            <h2>Programmes</h2>
                                            <p>
                                                Programmes and activities organised
                                                by this department.
                                            </p>
                                        </div>
                                    </div>

                                    <SearchBox
                                        value={programmeSearch}
                                        onChange={setProgrammeSearch}
                                        placeholder="Search programmes..."
                                    />

                                    {filteredProgrammes.length ? (
                                        <div className={styles.recordList}>
                                            {filteredProgrammes.map((item, index) => (
                                                <article
                                                    className={styles.record}
                                                    key={item.id || index}
                                                >
                                                    <div>
                                                        <strong>{item.title}</strong>
                                                        {item.date && <span>{item.date}</span>}
                                                        {item.venue && <span>{item.venue}</span>}
                                                        {item.description && <p>{item.description}</p>}
                                                        <Author item={item} />
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className={styles.emptyState}>
                                            <h3>
                                                {programmeSearch
                                                    ? "No matching programmes"
                                                    : "No programmes published yet"}
                                            </h3>
                                        </div>
                                    )}
                                </section>
                            )}

                            {activeTab === "Announcements" && (
                                <section className={styles.section}>
                                    <div className={styles.sectionHeader}>
                                        <div>
                                            <span className={styles.eyebrow}>
                                                DEPARTMENT UPDATES
                                            </span>
                                            <h2>Announcements</h2>
                                            <p>
                                                Notices, volunteer opportunities,
                                                recruitment and other updates.
                                            </p>
                                        </div>
                                    </div>

                                    <SearchBox
                                        value={announcementSearch}
                                        onChange={setAnnouncementSearch}
                                        placeholder="Search announcements..."
                                    />

                                    {filteredAnnouncements.length ? (
                                        <div className={styles.recordList}>
                                            {filteredAnnouncements.map((item, index) => (
                                                <article
                                                    className={styles.record}
                                                    key={item.id || index}
                                                >
                                                    <div>
                                                        <strong>{item.title}</strong>
                                                        {item.createdAt && (
                                                            <span>
                                                                {new Date(item.createdAt).toLocaleDateString("en-KE")}
                                                            </span>
                                                        )}
                                                        <p>{item.message}</p>
                                                        <Author item={item} />
                                                    </div>
                                                </article>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className={styles.emptyState}>
                                            <h3>
                                                {announcementSearch
                                                    ? "No matching announcements"
                                                    : "No announcements yet"}
                                            </h3>
                                        </div>
                                    )}
                                </section>
                            )}

                            {activeTab === "Suggestions & Recommendations" && (
                                <section className={styles.section}>
                                    <div className={styles.sectionHeader}>
                                        <div>
                                            <span className={styles.eyebrow}>
                                                YOUR VOICE MATTERS
                                            </span>
                                            <h2>Suggestions & Recommendations</h2>
                                            <p>
                                                Share an idea directly with this
                                                department's leadership.
                                            </p>
                                        </div>
                                    </div>

                                    <form
                                        className={styles.form}
                                        onSubmit={submitSuggestion}
                                    >
                                        <label>Submission type</label>
                                        <select
                                            value={suggestionForm.type}
                                            onChange={event => setSuggestionForm(s => ({
                                                ...s,
                                                type: event.target.value,
                                            }))}
                                        >
                                            <option value="SUGGESTION">Suggestion</option>
                                            <option value="RECOMMENDATION">Recommendation</option>
                                        </select>

                                        <label>Subject</label>
                                        <input
                                            value={suggestionForm.subject}
                                            maxLength={150}
                                            required
                                            onChange={event => setSuggestionForm(s => ({
                                                ...s,
                                                subject: event.target.value,
                                            }))}
                                        />

                                        <label>Your message</label>
                                        <textarea
                                            rows={5}
                                            required
                                            value={suggestionForm.message}
                                            onChange={event => setSuggestionForm(s => ({
                                                ...s,
                                                message: event.target.value,
                                            }))}
                                        />

                                        {suggestionNotice && (
                                            <p role="status">{suggestionNotice}</p>
                                        )}

                                        <button className={styles.primaryButton}>
                                            Submit to department
                                        </button>
                                    </form>
                                </section>
                            )}
                        </>
                    )}
                </section>
            </div>
        </main>
    );
}