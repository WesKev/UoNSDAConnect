
"use client";

import Image from "next/image";
import Link from "next/link";
import { useDashboard } from "./dashboard-context";
import styles from "./page.module.css";

const modules = [
    {
        title: "My Profile",
        description: "Your personal information and membership details.",
        href: "/dashboard/profile",
        icon: "◉",
        color: "blue",
    },
    {
        title: "Announcements",
        description: "Important updates from your church community.",
        href: "/dashboard/announcements",
        icon: "▤",
        color: "purple",
    },
    {
        title: "Programmes & Events",
        description: "Discover upcoming services and activities.",
        href: "/dashboard/events",
        icon: "▦",
        color: "orange",
    },
    {
        title: "Ministries",
        description: "Explore and participate in church ministries.",
        href: "/dashboard/ministries",
        icon: "✧",
        color: "green",
    },
    {
        title: "Giving & Finance",
        description: "Manage contributions and view giving records.",
        href: "/dashboard/giving",
        icon: "₦",
        color: "gold",
    },
];

export default function DashboardPage() {
    const {
        user,
        profile,
        affiliations,
        activeAffiliation,
        account,
    } = useDashboard();

    const fullName =
        user?.full_name ||
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        "Member";

    const initials = fullName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join("");

    const applications = account?.applications || [];

    return (
        <div className={styles.dashboard}>
            <section className={styles.welcomeBanner}>
                <div>
                    <span className={styles.eyebrow}>YOUR COMMUNITY, CONNECTED</span>
                    <h1>Welcome home, {user?.first_name || "Member"}.</h1>
                    <p>
                        Your home far away from home. Stay connected with your
                        church family across the University of Nairobi.
                    </p>
                </div>

                <div className={styles.welcomeMark}>
                    {profile?.profile_photo ? (
                        <Image
                            src={profile.profile_photo}
                            alt={fullName}
                            width={96}
                            height={96}
                            unoptimized
                        />
                    ) : (
                        initials
                    )}
                </div>
            </section>

            <section className={styles.section}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.sectionEyebrow}>YOUR ACCOUNT</span>
                        <h2>Membership overview</h2>
                    </div>

                    <Link href="/dashboard/profile" className={styles.textLink}>
                        View profile →
                    </Link>
                </div>

                <div className={styles.overviewGrid}>
                    <article className={styles.memberCard}>
                        <div className={styles.memberIdentity}>
                            <div className={styles.memberAvatar}>
                                {profile?.profile_photo ? (
                                    <Image
                                        src={profile.profile_photo}
                                        alt={fullName}
                                        width={72}
                                        height={72}
                                        unoptimized
                                    />
                                ) : (
                                    initials
                                )}
                            </div>

                            <div>
                                <h3>{fullName}</h3>
                                <p>{user?.email || user?.phone || "Member account"}</p>
                            </div>
                        </div>

                        <div className={styles.memberDetails}>
                            <div>
                                <span>ACTIVE AFFILIATIONS</span>
                                <strong>{affiliations.length}</strong>
                            </div>
                        </div>
                    </article>

                    <article className={styles.campusCard}>
                        <span className={styles.cardEyebrow}>
                            YOUR CHURCH COMMUNITY
                        </span>
                        <h3>
                            {activeAffiliation?.campus_name || "Membership pending"}
                        </h3>
                        <p>
                            {activeAffiliation?.affiliation_type
                                ? activeAffiliation.affiliation_type.replaceAll("_", " ")
                                : "Your active campus affiliation will appear here."}
                        </p>
                        <div className={styles.campusFooter}>
                            <span>UoNSDA Connect</span>
                            <span>9 in 1</span>
                        </div>
                    </article>
                </div>
            </section>

            <section className={styles.section}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.sectionEyebrow}>EXPLORE</span>
                        <h2>Your community</h2>
                    </div>
                    <p>Everything you need to stay connected.</p>
                </div>

                <div className={styles.moduleGrid}>
                    {modules.map((module) => (
                        <Link
                            href={module.href}
                            key={module.title}
                            className={styles.moduleCard}
                        >
                            <div
                                className={`${styles.moduleIcon} ${
                                    styles[module.color]
                                }`}
                            >
                                {module.icon}
                            </div>
                            <div className={styles.moduleContent}>
                                <h3>{module.title}</h3>
                                <p>{module.description}</p>
                            </div>
                            <span className={styles.moduleArrow}>→</span>
                        </Link>
                    ))}
                </div>
            </section>

            <section className={styles.section}>
                <div className={styles.sectionHeading}>
                    <div>
                        <span className={styles.sectionEyebrow}>MEMBERSHIP</span>
                        <h2>Your applications</h2>
                    </div>
                </div>

                {applications.length > 0 ? (
                    <div className={styles.applicationList}>
                        {applications.map((application) => (
                            <article
                                key={application.id}
                                className={styles.applicationItem}
                            >
                                <div>
                                    <strong>
                                        {application.requested_affiliation
                                            ? application.requested_affiliation.replaceAll("_", " ")
                                            : "Membership application"}
                                    </strong>
                                    <p>
                                        {application.status
                                            ? application.status.replaceAll("_", " ")
                                            : "Status unavailable"}
                                    </p>
                                </div>
                                <span className={styles.applicationStatus}>
                                    {application.status || "SUBMITTED"}
                                </span>
                            </article>
                        ))}
                    </div>
                ) : (
                    <div className={styles.emptyApplications}>
                        <span>✓</span>
                        <div>
                            <strong>No pending applications to display</strong>
                            <p>
                                Your membership application information will appear here
                                when available.
                            </p>
                        </div>
                    </div>
                )}
            </section>
        </div>
    );
}
