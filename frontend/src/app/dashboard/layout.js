"use client";

import Image from "next/image";
import { Suspense, useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { DashboardContext } from "./dashboard-context";
import styles from "./layout.module.css";

const navigation = [
    {
        section: "OVERVIEW",
        items: [
            { label: "Dashboard", href: "/dashboard", icon: "⌂" },
            { label: "My Profile", href: "/dashboard/profile", icon: "◉" },
            { label: "My Affiliations", href: "/dashboard/affiliations", icon: "◎" },
        ],
    },
    {
        section: "CHURCH LIFE",
        items: [
            { label: "Announcements", href: "/dashboard/announcements", icon: "▤" },
            { label: "Programmes & Events", href: "/dashboard/events", icon: "▦" },
            { label: "Departments", href: "/dashboard/departments", icon: "✧" },
        ],
    },
    {
        section: "ADMINISTRATION",
        items: [
            {
                label: "Leadership",
                href: "/dashboard/leadership",
                icon: "♙",
                requiresLeadershipAccess: true,
            },
            { label: "Giving & Finance", href: "/dashboard/giving", icon: "₦" },
        ],
    },
];

function isNavigationItemActive(pathname, href) {
    if (href === "/dashboard") {
        return pathname === href;
    }

    return pathname === href || pathname.startsWith(`${href}/`);
}

function DashboardLayoutContent({ children }) {
    const router = useRouter();
    const pathname = usePathname();

    const [account, setAccount] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    const loadAccount = useCallback(async () => {
        const token = sessionStorage.getItem("authToken");

        if (!token) {
            router.replace("/login");
            return;
        }

        try {
            setError("");

            const response = await fetch("/backend-api/v1/auth/me/", {
                headers: {
                    Authorization: `Token ${token}`,
                },
                cache: "no-store",
            });

            if (response.status === 401) {
                sessionStorage.removeItem("authToken");
                sessionStorage.removeItem("authUser");
                router.replace("/login");
                return;
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Unable to load your account."
                );
            }

            setAccount(data);
        } catch (err) {
            setError(err.message || "Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        Promise.resolve().then(loadAccount);
    }, [loadAccount]);

    async function handleLogout() {
        const token = sessionStorage.getItem("authToken");

        setLoggingOut(true);

        try {
            if (token) {
                await fetch("/backend-api/v1/auth/logout/", {
                    method: "POST",
                    headers: {
                        Authorization: `Token ${token}`,
                        "Content-Type": "application/json",
                    },
                });
            }
        } catch (err) {
            console.error("Logout request failed:", err);
        } finally {
            sessionStorage.removeItem("authToken");
            sessionStorage.removeItem("authUser");
            router.replace("/login");
        }
    }

    const user = account?.user;
    const profile = account?.profile;
    const affiliations = account?.affiliations || [];

    // Always use the permissions returned by the backend.
    // No development-mode permission overrides.
    const access = account?.access || {};

    const activeAffiliation = affiliations[0] || null;

    const fullName =
        user?.full_name ||
        [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
        "Member";

    const initials = fullName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0].toUpperCase())
        .join("");

    const visibleNavigation = navigation
        .map(group => ({
            ...group,
            items: group.items.filter(item => {
                if (item.requiresLeadershipAccess) {
                    return access.can_view_leadership === true;
                }

                return true;
            }),
        }))
        .filter(group => group.items.length > 0);

    const contextValue = {
        account,
        user,
        profile,
        affiliations,
        activeAffiliation,
        access,
        leadershipAppointments: access.leadership_appointments || [],
        departmentAppointments: access.department_appointments || [],
        refreshAccount: loadAccount,
    };

    if (loading) {
        return (
            <main className={styles.loadingScreen}>
                <div className={styles.loader} />
                <p>Preparing your UoNSDA Connect experience...</p>
            </main>
        );
    }

    if (error || !account) {
        return (
            <main className={styles.errorScreen}>
                <div className={styles.errorCard}>
                    <h2>We could not load your account</h2>
                    <p>
                        {error || "Your account information is unavailable."}
                    </p>

                    <button onClick={loadAccount}>
                        Try again
                    </button>

                    <button
                        className={styles.secondaryButton}
                        onClick={() => router.replace("/login")}
                    >
                        Return to sign in
                    </button>
                </div>
            </main>
        );
    }

    return (
        <DashboardContext.Provider value={contextValue}>
            <div className={styles.appShell}>
                {mobileMenuOpen && (
                    <button
                        className={styles.mobileOverlay}
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Close navigation"
                    />
                )}

                <aside
                    className={`${styles.sidebar} ${
                        mobileMenuOpen ? styles.sidebarOpen : ""
                    }`}
                >
                    <Link href="/dashboard" className={styles.brand}>
                        <span className={styles.brandMark}>9</span>

                        <span>
                            <strong>UoNSDA</strong>
                            <small>CONNECT</small>
                        </span>
                    </Link>

                    <div className={styles.sidebarDivider} />

                    <div className={styles.navigation}>
                        {visibleNavigation.map(group => (
                            <div
                                className={styles.navGroup}
                                key={group.section}
                            >
                                <p className={styles.navHeading}>
                                    {group.section}
                                </p>

                                {group.items.map(item => (
                                    <Link
                                        href={item.href}
                                        key={item.href}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={`${
                                            styles.navLink
                                        } ${
                                            isNavigationItemActive(
                                                pathname,
                                                item.href
                                            )
                                                ? styles.activeLink
                                                : ""
                                        }`}
                                    >
                                        <span className={styles.navIcon}>
                                            {item.icon}
                                        </span>

                                        {item.label}
                                    </Link>
                                ))}
                            </div>
                        ))}
                    </div>

                    <div className={styles.sidebarBottom}>
                        <div className={styles.sidebarMessage}>
                            <span>ONE COMMUNITY</span>
                            <p>
                                Connected in faith. United in purpose.
                            </p>
                        </div>

                        <button
                            className={styles.logoutButton}
                            onClick={handleLogout}
                            disabled={loggingOut}
                        >
                            <span>↪</span>
                            {loggingOut ? "Signing out..." : "Sign out"}
                        </button>
                    </div>
                </aside>

                <div className={styles.mainArea}>
                    <header className={styles.topbar}>
                        <button
                            className={styles.menuButton}
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open navigation"
                        >
                            ☰
                        </button>

                        <div className={styles.breadcrumb}>
                            <span>UoNSDA Connect</span>
                            <span>/</span>

                            <strong>
                                {pathname === "/dashboard"
                                    ? "Dashboard"
                                    : pathname
                                          .split("/")
                                          .pop()
                                          .replaceAll("-", " ")}
                            </strong>
                        </div>

                        <div className={styles.topbarRight}>
                            <button
                                className={styles.notificationButton}
                                aria-label="Notifications"
                                title="Notifications"
                            >
                                ♧
                            </button>

                            <div className={styles.topbarUser}>
                                {profile?.profile_photo ? (
                                    <Image
                                        src={profile.profile_photo}
                                        alt={fullName}
                                        width={40}
                                        height={40}
                                        unoptimized
                                        className={styles.avatar}
                                    />
                                ) : (
                                    <span className={styles.avatarFallback}>
                                        {initials}
                                    </span>
                                )}

                                <div className={styles.topbarUserDetails}>
                                    <strong>{fullName}</strong>

                                    <small>
                                        {activeAffiliation?.affiliation_type ||
                                            "Member"}
                                    </small>
                                </div>
                            </div>
                        </div>
                    </header>

                    <main className={styles.content}>
                        {children}
                    </main>

                    <footer className={styles.appFooter}>
                        <span>
                            © {new Date().getFullYear()} UoNSDA Connect
                        </span>

                        <span>
                            Your Home far away from home.
                        </span>
                    </footer>
                </div>
            </div>
        </DashboardContext.Provider>
    );
}

export default function DashboardLayout({ children }) {
    return (
        <Suspense
            fallback={
                <main className={styles.loadingScreen}>
                    <div className={styles.loader} />
                    <p>Preparing your UoNSDA Connect experience...</p>
                </main>
            }
        >
            <DashboardLayoutContent>
                {children}
            </DashboardLayoutContent>
        </Suspense>
    );
}