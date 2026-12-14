
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useDashboard } from "../../../dashboard-context";
import styles from "./page.module.css";

const DEPARTMENTS = {
    "prayer-and-fellowship": "Prayer and Fellowship",
    music: "Music Department",
    evangelism: "Evangelism Department",
    communication: "Communication Department",
    welfare: "Welfare Department",
    "sabbath-school": "Sabbath School Department",
    youth: "Youth Department",
};

const CONTENT_PREFIX = "uonsda-department-management-";
const SUGGESTION_PREFIX = "uonsda-department-suggestions-";
const EMPTY = { overview: "", programmes: [], announcements: [], messages: [] };

const TABS = [
    ["overview", "Overview", "⌂"],
    ["leadership", "Leadership Team", "♙"],
    ["members", "Members", "♧", true],
    ["programmes", "Programmes", "▦"],
    ["announcements", "Announcements", "⚑"],
    ["suggestions", "Suggestions & Recommendations", "✉"],
    ["chat", "Department Chat", "☷"],
];

const CAMPUSES = [
    "Chiromo", "Kenya Science", "Kikuyu", "Lower Kabete", "Main",
    "Medical School", "Parklands", "PUEA", "Upper Kabete",
];

const normalise = value => String(value || "").toLowerCase()
    .replace(/ department$/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const departmentOf = item =>
    item?.department_name || item?.department?.name ||
    item?.department?.title || item?.area_name || "";

const campusOf = item =>
    item?.campus_name || item?.campus?.name ||
    (typeof item?.campus === "string" ? item.campus : "") ||
    item?.department_unit?.campus_name || "";

function scopeOf(item) {
    const value = String(
        item?.scope || item?.department_scope ||
        item?.unit_scope || item?.department_unit?.scope || ""
    ).toUpperCase();

    if (value.includes("OVERALL")) return "OVERALL";
    if (value.includes("CAMPUS")) return "CAMPUS";
    return campusOf(item) ? "CAMPUS" : "OVERALL";
}

function active(item) {
    if (!item || item.is_current === false || item.is_active === false) return false;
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

function read(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
}

function titleCase(value = "") {
    return String(value).replaceAll("_", " ").toLowerCase()
        .replace(/\b\w/g, letter => letter.toUpperCase());
}

function personName(profile, account) {
    return profile?.full_name || profile?.name ||
        [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
        account?.full_name || account?.name ||
        [account?.first_name, account?.last_name].filter(Boolean).join(" ") ||
        account?.username || account?.email || "Unknown member";
}

function personPhoto(profile, account) {
    return profile?.profile_photo_url || profile?.profile_photo ||
        profile?.photo_url || profile?.photo || profile?.avatar ||
        account?.profile_photo_url || account?.profile_photo ||
        account?.avatar_url || account?.avatar || "";
}

function Author({ name, photo, small = false }) {
    const initials = String(name || "?").split(" ").filter(Boolean)
        .slice(0, 2).map(word => word[0]).join("").toUpperCase();

    return (
        <div className={`${styles.author} ${small ? styles.authorSmall : ""}`}>
            {photo ? (
                <img src={photo} alt="" className={styles.authorPhoto} />
            ) : (
                <span className={styles.authorInitial}>{initials}</span>
            )}
            <span className={styles.authorName}>{name || "Unknown member"}</span>
        </div>
    );
}

function RecordForm({ type, initial, onSave, onCancel }) {
    const [values, setValues] = useState(initial || {
        title: "", description: "", date: "", venue: "", message: "",
    });

    const announcement = type === "announcements";

    function change(key, value) {
        setValues(current => ({ ...current, [key]: value }));
    }

    function submit(event) {
        event.preventDefault();
        if (!values.title.trim()) return;
        if (announcement && !values.message.trim()) return;
        onSave(values);
    }

    return (
        <form className={styles.form} onSubmit={submit}>
            <label>
                {announcement ? "Announcement title" : "Programme title"}
                <input value={values.title}
                    onChange={e => change("title", e.target.value)} required />
            </label>

            {announcement ? (
                <label>
                    Announcement details
                    <textarea rows={4} value={values.message}
                        onChange={e => change("message", e.target.value)} required />
                </label>
            ) : (
                <>
                    <label>
                        Description
                        <textarea rows={3} value={values.description}
                            onChange={e => change("description", e.target.value)} />
                    </label>
                    <label>
                        Date
                        <input type="date" value={values.date}
                            onChange={e => change("date", e.target.value)} />
                    </label>
                    <label>
                        Venue
                        <input value={values.venue}
                            onChange={e => change("venue", e.target.value)} />
                    </label>
                </>
            )}

            <div className={styles.actions}>
                <button className={styles.primaryButton}>
                    {initial ? "Save changes" : announcement ? "Publish announcement" : "Add programme"}
                </button>
                <button type="button" className={styles.secondaryButton} onClick={onCancel}>
                    Cancel
                </button>
            </div>
        </form>
    );
}

function SectionTitle({ title, text }) {
    return (
        <div className={styles.sectionTitle}>
            <h2>{title}</h2>
            <p>{text}</p>
        </div>
    );
}

function SearchBox({ value, onChange, placeholder }) {
    return (
        <input
            type="search"
            className={styles.searchInput}
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
        />
    );
}

function RecordList({ items, onEdit, onDelete, emptyText, showAuthor = false }) {
    if (!items.length) return <p className={styles.empty}>{emptyText}</p>;

    return (
        <div className={styles.records}>
            {items.map(item => (
                <article className={styles.record} key={item.id}>
                    <div>
                        <strong>{item.title}</strong>
                        {item.role && <span>{item.role}</span>}
                        {item.date && <span>{item.date}</span>}
                        {item.venue && <span>{item.venue}</span>}
                        {item.description && <p>{item.description}</p>}
                        {item.message && <p>{item.message}</p>}
                        {showAuthor && (
                            <Author
                                name={item.addedBy || "Author not recorded"}
                                photo={item.addedByPhoto}
                                small
                            />
                        )}
                    </div>

                    {onEdit && (
                        <div className={styles.actions}>
                            <button className={styles.secondaryButton}
                                onClick={() => onEdit(item)}>
                                Edit
                            </button>
                            <button className={styles.deleteButton}
                                onClick={() => onDelete(item.id)}>
                                Delete
                            </button>
                        </div>
                    )}
                </article>
            ))}
        </div>
    );
}

export default function DepartmentManagementPage() {
    const { departmentSlug: slug } = useParams();
    const search = useSearchParams();
    const router = useRouter();
    const chatEndRef = useRef(null);
    const departmentName = DEPARTMENTS[slug];

    const {
        account,
        profile,
        departmentAppointments = [],
        leadershipAppointments = [],
        isLeadershipPreview,
    } = useDashboard();

    const author = personName(profile, account);
    const authorPhoto = personPhoto(profile, account);

    const appointments = useMemo(() => {
        const unique = new Map();

        [...departmentAppointments, ...leadershipAppointments].forEach(item => {
            if (!active(item) || normalise(departmentOf(item)) !== slug) return;

            const key = item.id || [
                departmentOf(item), item.role, scopeOf(item), campusOf(item),
            ].join(":");

            unique.set(key, item);
        });

        return [...unique.values()];
    }, [departmentAppointments, leadershipAppointments, slug]);

    const requestedScope = search.get("scope")?.toUpperCase();
    const requestedCampus = search.get("campus") || "";

    const appointment = appointments.find(item =>
        (!requestedScope || scopeOf(item) === requestedScope) &&
        (!requestedCampus ||
            campusOf(item).toLowerCase() === requestedCampus.toLowerCase())
    ) || (!requestedScope && !requestedCampus ? appointments[0] : null);

    const preview = isLeadershipPreview &&
        slug === "prayer-and-fellowship" && appointments.length === 0;

    const hasAccess = Boolean(appointment) || preview;
    const overall = !appointment || scopeOf(appointment) === "OVERALL";
    const campus = campusOf(appointment);
    const role = String(appointment?.role || "DEPARTMENT_HEAD").toUpperCase();

    const canEditOverview = preview ||
        role.includes("DEPARTMENT_HEAD") ||
        role.includes("ASSISTANT_HEAD");

    const scopeKey = overall ? "overall" : `campus-${normalise(campus)}`;
    const contentKey = `${CONTENT_PREFIX}${slug}-${scopeKey}`;
    const suggestionKey = `${SUGGESTION_PREFIX}${slug}`;

    const [tab, setTab] = useState("overview");
    const [content, setContent] = useState(EMPTY);
    const [suggestions, setSuggestions] = useState([]);
    const [loadedKey, setLoadedKey] = useState(null);
    const [overviewDraft, setOverviewDraft] = useState("");
    const [editingOverview, setEditingOverview] = useState(false);
    const [editor, setEditor] = useState(null);
    const [responseDrafts, setResponseDrafts] = useState({});
    const [filter, setFilter] = useState("ALL");
    const [suggestionSearch, setSuggestionSearch] = useState("");
    const [chatDraft, setChatDraft] = useState("");
    const [programmeSearch, setProgrammeSearch] = useState("");
    const [announcementSearch, setAnnouncementSearch] = useState("");

    const loaded = loadedKey === contentKey;
    const visibleTabs = TABS.filter(item => !item[3] || overall);

    useEffect(() => {
        if (!visibleTabs.some(item => item[0] === tab)) setTab("overview");
    }, [overall, tab]);

    useEffect(() => {
        if (!hasAccess) return;

        setLoadedKey(null);
        const saved = read(contentKey, EMPTY);
        const feedback = read(suggestionKey, []);

        const safe = {
            ...EMPTY,
            ...saved,
            programmes: Array.isArray(saved?.programmes) ? saved.programmes : [],
            announcements: Array.isArray(saved?.announcements) ? saved.announcements : [],
            messages: Array.isArray(saved?.messages) ? saved.messages : [],
        };

        setContent(safe);
        setOverviewDraft(safe.overview || "");
        setEditingOverview(false);
        setSuggestions(Array.isArray(feedback) ? feedback : []);
        setLoadedKey(contentKey);
    }, [hasAccess, contentKey, suggestionKey]);

    useEffect(() => {
        if (!loaded || !hasAccess) return;

        try {
            localStorage.setItem(contentKey, JSON.stringify(content));
            localStorage.setItem(suggestionKey, JSON.stringify(suggestions));
        } catch {}
    }, [content, suggestions, contentKey, suggestionKey, loaded, hasAccess]);

    // Keep the newest chat message visible inside the chat history.
    useEffect(() => {
        if (tab === "chat" && loaded) {
            chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
        }
    }, [content.messages, tab, loaded]);

    function update(section, value) {
        setContent(current => ({ ...current, [section]: value }));
    }

    function saveOverview(event) {
        event.preventDefault();
        update("overview", overviewDraft.trim());
        setEditingOverview(false);
    }

    function deleteOverview() {
        if (!window.confirm("Delete this department introduction?")) return;
        update("overview", "");
        setOverviewDraft("");
        setEditingOverview(false);
    }

    function saveRecord(values) {
        const section = editor.section;
        const records = content[section] || [];
        const old = editor.item;

        const record = {
            ...values,
            id: old?.id || crypto.randomUUID(),
            createdAt: old?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            addedBy: old?.addedBy || author,
            addedByPhoto: old?.addedByPhoto || authorPhoto,
        };

        update(section, old
            ? records.map(item => item.id === record.id ? record : item)
            : [record, ...records]
        );

        setEditor(null);
    }

    function deleteRecord(section, id) {
        if (!window.confirm("Delete this record?")) return;
        update(section, (content[section] || []).filter(item => item.id !== id));
    }

    function matchesSearch(item, query) {
        if (!query.trim()) return true;

        const searchable = [
            item.title, item.description, item.message,
            item.date, item.venue, item.addedBy,
        ].join(" ").toLowerCase();

        return searchable.includes(query.trim().toLowerCase());
    }

    function respond(item) {
        const response = (responseDrafts[item.id] || "").trim();
        if (!response) return;

        setSuggestions(items => items.map(s => s.id === item.id
            ? {
                ...s,
                response,
                status: "RESPONDED",
                respondedAt: new Date().toISOString(),
                respondedBy: author,
                respondedByPhoto: authorPhoto,
            }
            : s
        ));

        setResponseDrafts(current => ({ ...current, [item.id]: "" }));
    }

    function reopenSuggestion(item) {
        setSuggestions(items => items.map(s => s.id === item.id
            ? {
                ...s,
                status: "PENDING",
                response: "",
                respondedAt: null,
                respondedBy: "",
                respondedByPhoto: "",
            }
            : s
        ));
    }

    function sendMessage(event) {
        event.preventDefault();
        if (!chatDraft.trim()) return;

        update("messages", [
            ...(content.messages || []),
            {
                id: crypto.randomUUID(),
                message: chatDraft.trim(),
                sender: author,
                senderPhoto: authorPhoto,
                createdAt: new Date().toISOString(),
            },
        ]);

        setChatDraft("");
    }

    if (!departmentName || !hasAccess) {
        return (
            <main className={styles.page}>
                <button className={styles.backButton}
                    onClick={() => router.push("/dashboard/leadership")}>
                    ← Back to Leadership
                </button>
                <section className={styles.panel}>
                    <h2>{departmentName ? "Management access unavailable" : "Department not found"}</h2>
                    <p>No active appointment was found for this department and scope.</p>
                </section>
            </main>
        );
    }

    const pending = suggestions.filter(item => item.status !== "RESPONDED").length;

    const filteredSuggestions = suggestions.filter(item => {
        const matchesFilter = filter === "ALL" ||
            (filter === "PENDING"
                ? item.status !== "RESPONDED"
                : item.status === "RESPONDED");

        const query = suggestionSearch.trim().toLowerCase();
        const searchable = [
            item.subject, item.message, item.type, item.status,
            item.submittedBy, item.response, item.respondedBy,
        ].join(" ").toLowerCase();

        return matchesFilter && (!query || searchable.includes(query));
    });

    const programmes = (content.programmes || []).filter(item =>
        matchesSearch(item, programmeSearch)
    );

    const announcements = (content.announcements || []).filter(item =>
        matchesSearch(item, announcementSearch)
    );

    const recordSections = {
        programmes: [
            "Programmes",
            "Manage activities displayed on the public department page.",
            "Add programme",
        ],
        announcements: [
            "Announcements",
            "Publish and manage public department notices.",
            "Add announcement",
        ],
    };

    // Messages are stored oldest first, as in a normal chat conversation.
    const messages = content.messages || [];

    return (
        <main className={styles.page}>
            <button className={styles.backButton}
                onClick={() => router.push("/dashboard/leadership")}>
                ← Back to Leadership
            </button>

            <header className={styles.header}>
                <div>
                    <span className={styles.eyebrow}>DEPARTMENT MANAGEMENT</span>
                    <h1>{departmentName}</h1>
                    <p>Manage public information, activities and internal communication.</p>
                </div>
                <span className={styles.scope}>
                    {overall ? "Overall department" : `${campus} Campus`}
                </span>
            </header>

            {preview && (
                <p className={styles.notice}>
                    Development preview — changes are stored in this browser only.
                </p>
            )}

            <div className={styles.workspace}>
                <nav className={styles.sidebar}>
                    {visibleTabs.map(([id, label, icon]) => (
                        <button key={id}
                            className={tab === id ? styles.activeTab : styles.tab}
                            onClick={() => { setTab(id); setEditor(null); }}>
                            <span>{icon}</span>
                            {label}
                            {id === "suggestions" && pending > 0 && <b>{pending}</b>}
                        </button>
                    ))}
                </nav>

                <section className={styles.panel}>
                    {!loaded ? <p>Loading workspace...</p> : <>
                        {tab === "overview" && <>
                            <SectionTitle title="Department Overview"
                                text="This introduction appears on the public department page." />

                            {!editingOverview ? (
                                <>
                                    <div className={styles.record}>
                                        <p style={{ whiteSpace: "pre-wrap" }}>
                                            {content.overview || "No department introduction has been added yet."}
                                        </p>
                                    </div>

                                    {canEditOverview && (
                                        <div className={styles.actions}>
                                            <button className={styles.primaryButton}
                                                onClick={() => {
                                                    setOverviewDraft(content.overview || "");
                                                    setEditingOverview(true);
                                                }}>
                                                Edit overview
                                            </button>
                                            {content.overview && (
                                                <button className={styles.deleteButton}
                                                    onClick={deleteOverview}>
                                                    Delete overview
                                                </button>
                                            )}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <form className={styles.form} onSubmit={saveOverview}>
                                    <label>
                                        Department introduction
                                        <textarea rows={6} value={overviewDraft}
                                            onChange={e => setOverviewDraft(e.target.value)} />
                                    </label>
                                    <div className={styles.actions}>
                                        <button className={styles.primaryButton}>Save overview</button>
                                        <button type="button" className={styles.secondaryButton}
                                            onClick={() => {
                                                setOverviewDraft(content.overview || "");
                                                setEditingOverview(false);
                                            }}>
                                            Cancel
                                        </button>
                                    </div>
                                </form>
                            )}

                            {!canEditOverview && (
                                <p className={styles.notice}>
                                    Only the Department Head and Assistant Head can edit the overview.
                                </p>
                            )}
                        </>}

                        {tab === "leadership" && <>
                            <SectionTitle title="Leadership Team"
                                text="Official department appointments for this management scope." />
                            <RecordList
                                items={appointments.filter(item =>
                                    scopeOf(item) === (overall ? "OVERALL" : "CAMPUS") &&
                                    (overall || campusOf(item).toLowerCase() === campus.toLowerCase())
                                ).map(item => ({
                                    id: item.id || `${item.role}-${campusOf(item)}`,
                                    title: item.member_label || item.member_name ||
                                        item.member?.full_name || item.member?.name ||
                                        "Appointed leader",
                                    role: item.role_name || titleCase(item.role),
                                    date: item.starts_on || "",
                                }))}
                                emptyText="No appointment records are available."
                            />
                        </>}

                        {tab === "members" && overall && <>
                            <SectionTitle title="Department Members"
                                text="The department roster will be supplied by verified membership records." />
                            <p className={styles.empty}>
                                Membership records will appear here when backend integration is connected.
                            </p>
                        </>}

                        {recordSections[tab] && <>
                            <SectionTitle
                                title={recordSections[tab][0]}
                                text={recordSections[tab][1]}
                            />

                            <div className={styles.searchActions}>
                                <SearchBox
                                    value={tab === "programmes" ? programmeSearch : announcementSearch}
                                    onChange={tab === "programmes" ? setProgrammeSearch : setAnnouncementSearch}
                                    placeholder={tab === "programmes"
                                        ? "Search programmes..."
                                        : "Search announcements..."}
                                />
                                <button className={styles.primaryButton}
                                    onClick={() => setEditor({ section: tab, item: null })}>
                                    + {recordSections[tab][2]}
                                </button>
                            </div>

                            {editor?.section === tab && (
                                <RecordForm type={tab} initial={editor.item}
                                    onSave={saveRecord}
                                    onCancel={() => setEditor(null)} />
                            )}

                            <RecordList
                                items={tab === "programmes" ? programmes : announcements}
                                onEdit={item => setEditor({ section: tab, item })}
                                onDelete={id => deleteRecord(tab, id)}
                                emptyText={tab === "programmes"
                                    ? "No matching programmes found."
                                    : "No matching announcements found."}
                                showAuthor
                            />
                        </>}

                        {tab === "suggestions" && <>
                            <SectionTitle
                                title="Suggestions & Recommendations"
                                text="Review submissions from the public department page."
                            />

                            <div className={styles.stats}>
                                <div><span>Total</span><strong>{suggestions.length}</strong></div>
                                <div><span>Awaiting response</span><strong>{pending}</strong></div>
                                <div><span>Responded</span><strong>{suggestions.length - pending}</strong></div>
                            </div>

                            <div className={styles.suggestionTools}>
                                <SearchBox
                                    value={suggestionSearch}
                                    onChange={setSuggestionSearch}
                                    placeholder="Search submissions, senders or responses..."
                                />
                                <div className={styles.filters}>
                                    {[["ALL", "All"], ["PENDING", "Awaiting response"], ["RESPONDED", "Responded"]].map(([value, label]) => (
                                        <button key={value}
                                            className={filter === value ? styles.activeFilter : styles.filter}
                                            onClick={() => setFilter(value)}>
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className={styles.records}>
                                {filteredSuggestions.map(item => (
                                    <article className={styles.feedback} key={item.id}>
                                        <div className={styles.feedbackHeading}>
                                            <span className={styles.feedbackType}>
                                                {item.type === "RECOMMENDATION" ? "Recommendation" : "Suggestion"}
                                            </span>
                                            <span className={item.status === "RESPONDED"
                                                ? styles.respondedStatus : styles.pendingStatus}>
                                                {item.status === "RESPONDED" ? "Responded" : "Awaiting response"}
                                            </span>
                                        </div>

                                        <h3>{item.subject || "Untitled submission"}</h3>

                                        <div className={styles.feedbackAuthor}>
                                            <Author
                                                name={item.submittedBy || "Sender not recorded"}
                                                photo={item.submittedByPhoto}
                                                small
                                            />
                                            <small>
                                                {item.submittedAt
                                                    ? new Date(item.submittedAt).toLocaleString()
                                                    : "Date not recorded"}
                                            </small>
                                        </div>

                                        <p className={styles.feedbackMessage}>{item.message}</p>

                                        {item.response && (
                                            <div className={styles.response}>
                                                <strong>Department response</strong>
                                                <p>{item.response}</p>
                                                <div className={styles.feedbackAuthor}>
                                                    <Author
                                                        name={item.respondedBy || "Responder not recorded"}
                                                        photo={item.respondedByPhoto}
                                                        small
                                                    />
                                                    <small>
                                                        {item.respondedAt
                                                            ? new Date(item.respondedAt).toLocaleString()
                                                            : ""}
                                                    </small>
                                                </div>
                                            </div>
                                        )}

                                        {item.status === "RESPONDED" ? (
                                            <button className={styles.secondaryButton}
                                                onClick={() => reopenSuggestion(item)}>
                                                Reopen
                                            </button>
                                        ) : (
                                            <form className={styles.form}
                                                onSubmit={e => { e.preventDefault(); respond(item); }}>
                                                <label>
                                                    Write a response
                                                    <textarea rows={3}
                                                        value={responseDrafts[item.id] || ""}
                                                        onChange={e => setResponseDrafts(current => ({
                                                            ...current,
                                                            [item.id]: e.target.value,
                                                        }))} />
                                                </label>
                                                <button className={styles.primaryButton}
                                                    disabled={!(responseDrafts[item.id] || "").trim()}>
                                                    Save response
                                                </button>
                                            </form>
                                        )}
                                    </article>
                                ))}

                                {!filteredSuggestions.length && (
                                    <p className={styles.empty}>No matching submissions found.</p>
                                )}
                            </div>
                        </>}

                        {tab === "chat" && (
                            <div className={styles.chatWorkspace}>
                                <SectionTitle
                                    title="Department Chat"
                                    text="Internal communication for appointed department leaders."
                                />

                                <div className={styles.chat}>
                                    {!messages.length ? (
                                        <p className={styles.empty}>No messages yet. Start the conversation.</p>
                                    ) : (
                                        messages.map(item => {
                                            const ownMessage = item.sender === author;

                                            return (
                                                <div key={item.id}
                                                    className={`${styles.messageRow} ${ownMessage ? styles.ownMessageRow : styles.otherMessageRow}`}>
                                                    <article className={`${styles.message} ${ownMessage ? styles.ownMessage : styles.otherMessage}`}>
                                                        {!ownMessage && (
                                                            <Author
                                                                name={item.sender || "Unknown member"}
                                                                photo={item.senderPhoto}
                                                                small
                                                            />
                                                        )}
                                                        <p>{item.message}</p>
                                                        <small>
                                                            {item.createdAt
                                                                ? new Date(item.createdAt).toLocaleString([], {
                                                                    hour: "2-digit",
                                                                    minute: "2-digit",
                                                                    day: "numeric",
                                                                    month: "short",
                                                                })
                                                                : ""}
                                                        </small>
                                                    </article>
                                                </div>
                                            );
                                        })
                                    )}
                                    <div ref={chatEndRef} />
                                </div>

                                <form className={styles.chatForm} onSubmit={sendMessage}>
                                    <textarea rows={2} value={chatDraft}
                                        onChange={e => setChatDraft(e.target.value)}
                                        placeholder="Write a message..." />
                                    <button className={styles.primaryButton}
                                        disabled={!chatDraft.trim()}>
                                        Send
                                    </button>
                                </form>
                            </div>
                        )}
                    </>}
                </section>
            </div>
        </main>
    );
}
