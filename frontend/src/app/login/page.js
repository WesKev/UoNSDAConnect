
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import styles from "./page.module.css";

export default function LoginPage() {
    const router = useRouter();

    const [identifier, setIdentifier] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [message, setMessage] = useState("");
    const [isLoading, setIsLoading] = useState(false);

    async function handleSubmit(event) {
        event.preventDefault();
        setMessage("");

        if (!identifier.trim() || !password) {
            setMessage("Please enter your email/phone and password.");
            return;
        }

        setIsLoading(true);

        try {
            const response = await fetch(
                "/backend-api/v1/auth/login/",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        identifier: identifier.trim(),
                        password,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                setMessage(
                    data.detail || "Sign-in failed. Please check your details."
                );
                return;
            }

            if (!data.token) {
                setMessage("The server did not return an authentication token.");
                return;
            }

            sessionStorage.setItem("authToken", data.token);
            sessionStorage.setItem("authUser", JSON.stringify(data.user));

            router.push("/dashboard");
        } catch (error) {
            console.error("Login error:", error);
            setMessage(
                "Unable to connect to the server. Please try again."
            );
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <main className={styles.page}>
            <div className={styles.backgroundShape} />

            <section className={styles.loginCard}>
                <Link href="/" className={styles.brand}>
                    <span className={styles.brandMark}>U</span>
                    <span className={styles.brandName}>
                        UoNSDA <strong>Connect</strong>
                    </span>
                </Link>

                <div className={styles.heading}>
                    <span className={styles.eyebrow}>WELCOME HOME</span>
                    <h1>Sign in</h1>
                    <p>
                        Your Home far away from home.
                        <br />
                        Sign in to continue to your community.
                    </p>
                </div>

                <form onSubmit={handleSubmit} className={styles.form}>
                    <div className={styles.field}>
                        <label htmlFor="identifier">
                            Email address or phone number
                        </label>

                        <input
                            id="identifier"
                            type="text"
                            autoComplete="username"
                            placeholder="Enter your email or phone number"
                            value={identifier}
                            onChange={(event) => setIdentifier(event.target.value)}
                            required
                            disabled={isLoading}
                        />
                    </div>

                    <div className={styles.field}>
                        <div className={styles.passwordLabel}>
                            <label htmlFor="password">Password</label>

                            <Link
                                href="/forgot-password"
                                className={styles.forgotLink}
                            >
                                Forgot password?
                            </Link>
                        </div>

                        <div className={styles.passwordWrapper}>
                            <input
                                id="password"
                                type={showPassword ? "text" : "password"}
                                autoComplete="current-password"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(event) => setPassword(event.target.value)}
                                required
                                disabled={isLoading}
                            />

                            <button
                                type="button"
                                className={styles.visibilityButton}
                                onClick={() => setShowPassword(!showPassword)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    {message && (
                        <div className={styles.message} role="alert">
                            {message}
                        </div>
                    )}

                    <button
                        type="submit"
                        className={styles.submitButton}
                        disabled={isLoading}
                    >
                        {isLoading ? "Signing in..." : "Sign in"}
                        {!isLoading && <span aria-hidden="true">→</span>}
                    </button>
                </form>

                <div className={styles.divider}>
                    <span>ONE COMMUNITY</span>
                </div>

                <p className={styles.supportText}>
                    Students, Associates, Patrons, Matrons and Pastors all use the same
                    sign-in portal.
                </p>

                <footer className={styles.footer}>
                    <Link href="/" className={styles.backLink}>
                        ← Back to homepage
                    </Link>
                    <span>UoNSDA Connect</span>
                </footer>
            </section>

            <p className={styles.copyright}>
                © 2026 UoNSDA Connect. All rights reserved.
            </p>
        </main>
    );
}
