"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "./page.module.css";

const API = "/backend-api/v1";
const OTHER_STUDY_CAMPUS = "OTHER";

const affiliations = [
    {
        value: "STUDENT",
        label: "Student",
        description:
            "Currently studying at a University of Nairobi campus, worshipping at any of our nine churches.",
    },
    {
        value: "ASSOCIATE",
        label: "Associate",
        description: "Previously associated with a UoNSDA campus church.",
    },
    {
        value: "PATRON",
        label: "Patron",
        description: "A male patron supporting the ministry.",
    },
    {
        value: "MATRON",
        label: "Matron",
        description: "A female matron supporting the ministry.",
    },
    {
        value: "PASTOR",
        label: "Pastor",
        description: "Pastoral leadership at the Overall level.",
    },
];

async function readResponse(response) {
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
        return response.json();
    }

    const text = await response.text();

    throw new Error(
        text.startsWith("<")
            ? "The server returned an unexpected error. Please try again."
            : text || "The server returned an unexpected response."
    );
}

function getErrorMessage(data) {
    if (!data) return "Something went wrong. Please try again.";

    if (typeof data.detail === "string") return data.detail;

    const messages = [];

    Object.entries(data).forEach(([field, errors]) => {
        const label = field.replaceAll("_", " ");
        const values = Array.isArray(errors) ? errors : [errors];

        values.forEach((error) => {
            if (typeof error === "string") {
                messages.push(`${label}: ${error}`);
            } else if (error && typeof error === "object") {
                messages.push(`${label}: ${JSON.stringify(error)}`);
            }
        });
    });

    return messages.length
        ? messages.join(" ")
        : "Please review your details and try again.";
}

export default function RegisterPage() {
    const [step, setStep] = useState(1);

    const [campuses, setCampuses] = useState([]);
    const [yearGroups, setYearGroups] = useState([]);
    const [loadingOptions, setLoadingOptions] = useState(true);
    const [optionsError, setOptionsError] = useState("");

    const [form, setForm] = useState({
        first_name: "",
        last_name: "",
        email: "",
        phone: "",
        password: "",
        confirm_password: "",
        requested_affiliation: "",
        gender_category: "",
        date_of_birth: "",
        church_campus: "",
        study_campus: "",
        other_study_campus: "",
        requested_year_group: "",
        previous_campus: "",
        graduation_year: "",
        additional_information: "",
    });

    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [application, setApplication] = useState(null);

    const affiliation = form.requested_affiliation;

    const isOtherStudyCampus =
        form.study_campus === OTHER_STUDY_CAMPUS;

    useEffect(() => {
        async function loadOptions() {
            try {
                const [campusResponse, groupResponse] = await Promise.all([
                    fetch(`${API}/public/campuses/`),
                    fetch(`${API}/public/year-groups/`),
                ]);

                const [campusData, groupData] = await Promise.all([
                    readResponse(campusResponse),
                    readResponse(groupResponse),
                ]);

                if (!campusResponse.ok || !groupResponse.ok) {
                    throw new Error("Unable to load registration options.");
                }

                setCampuses(campusData);
                setYearGroups(
                    [...groupData].sort(
                        (a, b) => a.display_order - b.display_order
                    )
                );
            } catch (error) {
                setOptionsError(
                    error.message || "Unable to load registration options."
                );
            } finally {
                setLoadingOptions(false);
            }
        }

        loadOptions();
    }, []);

    function updateField(event) {
        const { name, value } = event.target;

        setForm((previous) => {
            const next = { ...previous, [name]: value };

            if (name === "requested_affiliation") {
                next.church_campus = "";
                next.study_campus = "";
                next.other_study_campus = "";
                next.requested_year_group = "";
                next.previous_campus = "";
                next.graduation_year = "";
            }

            if (
                name === "study_campus" &&
                value !== OTHER_STUDY_CAMPUS
            ) {
                next.other_study_campus = "";
            }

            return next;
        });

        setMessage("");
    }

    function choosePathway(value) {
        setForm((previous) => ({
            ...previous,
            requested_affiliation: value,
            church_campus: "",
            study_campus: "",
            other_study_campus: "",
            requested_year_group: "",
            previous_campus: "",
            graduation_year: "",
        }));

        setMessage("");
        setStep(2);
    }

    function validateAccount() {
        if (!form.first_name.trim() || !form.last_name.trim()) {
            return "Please enter your first and last names.";
        }

        if (!form.email.trim() || !form.phone.trim()) {
            return "Please enter your email address and phone number.";
        }

        if (!form.gender_category) {
            return "Please select your Sentinel or Pearl category.";
        }

        if (form.password !== form.confirm_password) {
            return "Your passwords do not match.";
        }

        return "";
    }

    async function createAccount(event) {
        event.preventDefault();
        setMessage("");

        const validationError = validateAccount();

        if (validationError) {
            setMessage(validationError);
            return;
        }

        setIsSubmitting(true);

        try {
            const payload = new FormData();

            const accountFields = [
                "first_name",
                "last_name",
                "email",
                "phone",
                "password",
                "confirm_password",
                "gender_category",
                "date_of_birth",
            ];

            accountFields.forEach((key) => {
                if (form[key]) {
                    payload.append(key, form[key]);
                }
            });

            const response = await fetch(`${API}/auth/register/`, {
                method: "POST",
                body: payload,
            });

            const data = await readResponse(response);

            if (!response.ok) {
                setMessage(getErrorMessage(data));
                return;
            }

            if (!data.token) {
                setMessage(
                    "Your account was created, but no authentication token was returned. Please contact support."
                );
                return;
            }

            sessionStorage.setItem("authToken", data.token);
            sessionStorage.setItem("authUser", JSON.stringify(data.user));
            sessionStorage.setItem(
                "registrationPendingApplication",
                affiliation
            );

            setMessage("");
            setStep(3);
        } catch (error) {
            console.error("Account creation error:", error);
            setMessage(
                error.message ||
                    "Unable to connect to the server. Please try again."
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    async function submitApplication(event) {
        event.preventDefault();
        setMessage("");

        if (loadingOptions || optionsError) {
            setMessage("Campus and Year Group options are not available yet.");
            return;
        }

        setIsSubmitting(true);

        try {
            const token = sessionStorage.getItem("authToken");

            if (!token) {
                setMessage(
                    "Your account session has expired. Please sign in before continuing."
                );
                return;
            }

            const payload = {
                requested_affiliation: affiliation,
                additional_information: form.additional_information,
            };

            if (affiliation === "STUDENT") {
                if (!form.church_campus || !form.study_campus) {
                    setMessage(
                        "Please select both your UoNSDA church campus and study campus."
                    );
                    return;
                }

                if (
                    isOtherStudyCampus &&
                    !form.other_study_campus.trim()
                ) {
                    setMessage(
                        "Please enter the name of your study institution."
                    );
                    return;
                }

                payload.church_campus = Number(form.church_campus);

                if (isOtherStudyCampus) {
                    payload.other_study_campus =
                        form.other_study_campus.trim();
                } else {
                    payload.study_campus = Number(form.study_campus);
                }

                if (form.requested_year_group) {
                    payload.requested_year_group = Number(
                        form.requested_year_group
                    );
                }
            }

            if (affiliation === "ASSOCIATE") {
                if (!form.previous_campus) {
                    setMessage("Please select your former UoNSDA campus.");
                    return;
                }

                payload.previous_campus = Number(form.previous_campus);

                if (form.graduation_year) {
                    payload.graduation_year = Number(form.graduation_year);
                }
            }

            if (affiliation === "PATRON" || affiliation === "MATRON") {
                if (!form.church_campus) {
                    setMessage("Please select your UoNSDA church campus.");
                    return;
                }

                payload.church_campus = Number(form.church_campus);
            }

            const response = await fetch(
                `${API}/membership/applications/`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Token ${token}`,
                    },
                    body: JSON.stringify(payload),
                }
            );

            const data = await readResponse(response);

            if (!response.ok) {
                setMessage(getErrorMessage(data));
                return;
            }

            setApplication(data);
            sessionStorage.removeItem("registrationPendingApplication");
            setStep(4);
        } catch (error) {
            console.error("Application submission error:", error);
            setMessage(
                error.message ||
                    "Unable to submit your application. Please try again."
            );
        } finally {
            setIsSubmitting(false);
        }
    }

    const selectedPathway = affiliations.find(
        (item) => item.value === affiliation
    );

    if (step === 4) {
        return (
            <main className={styles.page}>
                <section className={styles.successCard}>
                    <div className={styles.successIcon}>✓</div>

                    <span className={styles.eyebrow}>
                        APPLICATION SUBMITTED
                    </span>

                    <h1>You&apos;re one step closer!</h1>

                    <p className={styles.successLead}>
                        Your account and membership application have been
                        successfully created.
                    </p>

                    <div className={styles.pendingNotice}>
                        <strong>Application awaiting review</strong>
                        <p>
                            Your application for {selectedPathway?.label}
                            membership has been submitted. The relevant UoNSDA
                            leadership will review it and communicate the
                            decision.
                        </p>
                    </div>

                    {application?.id && (
                        <p className={styles.applicationReference}>
                            Application reference: #{application.id}
                        </p>
                    )}

                    <div className={styles.statusSteps}>
                        <div className={styles.statusStep}>
                            <span className={styles.statusDone}>✓</span>
                            <div>
                                <strong>Account created</strong>
                                <p>Your account is ready.</p>
                            </div>
                        </div>

                        <div className={styles.statusStep}>
                            <span className={styles.statusDone}>✓</span>
                            <div>
                                <strong>Application submitted</strong>
                                <p>Your application has been received.</p>
                            </div>
                        </div>

                        <div className={styles.statusStep}>
                            <span className={styles.statusPending}>3</span>
                            <div>
                                <strong>Leadership review</strong>
                                <p>Awaiting a membership decision.</p>
                            </div>
                        </div>
                    </div>

                    <Link href="/login" className={styles.primaryButton}>
                        Go to sign in <span>→</span>
                    </Link>

                    <p className={styles.successSmall}>
                        You can sign in to check your application status.
                        Full member access will be available after approval.
                    </p>

                    <Link href="/" className={styles.backLink}>
                        Return to homepage
                    </Link>
                </section>
            </main>
        );
    }

    return (
        <main className={styles.page}>
            <div className={styles.backgroundShape} />

            <section className={styles.card}>
                <Link href="/" className={styles.brand}>
                    <span className={styles.brandMark}>U</span>
                    <span className={styles.brandName}>
                        UoNSDA <strong>Connect</strong>
                    </span>
                </Link>

                <header className={styles.heading}>
                    <span className={styles.eyebrow}>BECOME PART OF US</span>
                    <h1>
                        {step === 1 && "Join the family"}
                        {step === 2 && "Create your account"}
                        {step === 3 && "Your membership application"}
                    </h1>

                    <p>
                        Your Home far away from home.
                        <br />
                        {step === 1 &&
                            "First, tell us how you connect with UoNSDA."}
                        {step === 2 &&
                            "Let's set up your personal account."}
                        {step === 3 &&
                            "A few details will help us process your application."}
                    </p>
                </header>

                <div className={styles.progress}>
                    {[1, 2, 3].map((number) => (
                        <div
                            key={number}
                            className={`${styles.progressStep} ${
                                step >= number ? styles.progressActive : ""
                            }`}
                        >
                            <span>{number}</span>
                            <small>
                                {number === 1 && "Pathway"}
                                {number === 2 && "Account"}
                                {number === 3 && "Application"}
                            </small>
                        </div>
                    ))}
                </div>

                {step === 1 && (
                    <div className={styles.pathwaySection}>
                        <div className={styles.sectionIntro}>
                            <h2>How would you like to join?</h2>
                            <p>
                                Choose the membership pathway that best
                                describes your relationship with UoNSDA.
                            </p>
                        </div>

                        <div className={styles.pathwayList}>
                            {affiliations.map((item) => (
                                <button
                                    type="button"
                                    key={item.value}
                                    className={styles.pathwayCard}
                                    onClick={() => choosePathway(item.value)}
                                >
                                    <span className={styles.pathwayText}>
                                        <strong>{item.label}</strong>
                                        <small>{item.description}</small>
                                    </span>
                                    <span className={styles.pathwayArrow}>
                                        →
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {step === 2 && (
                    <form onSubmit={createAccount} className={styles.form}>
                        <div className={styles.selectedPathway}>
                            <div>
                                <small>YOUR SELECTED PATHWAY</small>
                                <strong>{selectedPathway?.label}</strong>
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    setMessage("");
                                    setStep(1);
                                }}
                                disabled={isSubmitting}
                            >
                                Change
                            </button>
                        </div>

                        <section className={styles.formSection}>
                            <div className={styles.sectionHeading}>
                                <span>01</span>
                                <div>
                                    <h2>Personal information</h2>
                                    <p>Tell us a little about yourself.</p>
                                </div>
                            </div>

                            <div className={styles.twoColumns}>
                                <div className={styles.field}>
                                    <label htmlFor="first_name">
                                        First name *
                                    </label>
                                    <input
                                        id="first_name"
                                        name="first_name"
                                        value={form.first_name}
                                        onChange={updateField}
                                        autoComplete="given-name"
                                        placeholder="First name"
                                        required
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label htmlFor="last_name">
                                        Last name *
                                    </label>
                                    <input
                                        id="last_name"
                                        name="last_name"
                                        value={form.last_name}
                                        onChange={updateField}
                                        autoComplete="family-name"
                                        placeholder="Last name"
                                        required
                                        disabled={isSubmitting}
                                    />
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="email">Email address *</label>
                                <input
                                    id="email"
                                    name="email"
                                    type="email"
                                    autoComplete="email"
                                    value={form.email}
                                    onChange={updateField}
                                    placeholder="you@example.com"
                                    required
                                    disabled={isSubmitting}
                                />
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="phone">Phone number *</label>
                                <input
                                    id="phone"
                                    name="phone"
                                    type="tel"
                                    autoComplete="tel"
                                    value={form.phone}
                                    onChange={updateField}
                                    placeholder="e.g. 07XXXXXXXX"
                                    required
                                    disabled={isSubmitting}
                                />
                            </div>

                            <div className={styles.twoColumns}>
                                <div className={styles.field}>
                                    <label htmlFor="date_of_birth">
                                        Date of birth
                                    </label>
                                    <input
                                        id="date_of_birth"
                                        name="date_of_birth"
                                        type="date"
                                        value={form.date_of_birth}
                                        onChange={updateField}
                                        disabled={isSubmitting}
                                    />
                                </div>

                                <div className={styles.field}>
                                    <label htmlFor="gender_category">
                                        Member category *
                                    </label>
                                    <select
                                        id="gender_category"
                                        name="gender_category"
                                        value={form.gender_category}
                                        onChange={updateField}
                                        required
                                        disabled={isSubmitting}
                                    >
                                        <option value="">
                                            Select category
                                        </option>
                                        <option value="SENTINEL">
                                            Sentinel
                                        </option>
                                        <option value="PEARL">Pearl</option>
                                    </select>
                                </div>
                            </div>
                        </section>

                        <section className={styles.formSection}>
                            <div className={styles.sectionHeading}>
                                <span>02</span>
                                <div>
                                    <h2>Secure your account</h2>
                                    <p>Create a strong password.</p>
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="password">Password *</label>
                                <div className={styles.passwordWrapper}>
                                    <input
                                        id="password"
                                        name="password"
                                        type={
                                            showPassword ? "text" : "password"
                                        }
                                        autoComplete="new-password"
                                        value={form.password}
                                        onChange={updateField}
                                        placeholder="Create a password"
                                        required
                                        disabled={isSubmitting}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowPassword(!showPassword)
                                        }
                                        className={styles.visibilityButton}
                                    >
                                        {showPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>

                            <div className={styles.field}>
                                <label htmlFor="confirm_password">
                                    Confirm password *
                                </label>
                                <div className={styles.passwordWrapper}>
                                    <input
                                        id="confirm_password"
                                        name="confirm_password"
                                        type={
                                            showConfirmPassword
                                                ? "text"
                                                : "password"
                                        }
                                        autoComplete="new-password"
                                        value={form.confirm_password}
                                        onChange={updateField}
                                        placeholder="Enter your password again"
                                        required
                                        disabled={isSubmitting}
                                    />
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setShowConfirmPassword(
                                                !showConfirmPassword
                                            )
                                        }
                                        className={styles.visibilityButton}
                                    >
                                        {showConfirmPassword ? "Hide" : "Show"}
                                    </button>
                                </div>
                            </div>
                        </section>

                        {message && (
                            <div className={styles.message} role="alert">
                                {message}
                            </div>
                        )}

                        <button
                            type="submit"
                            className={styles.submitButton}
                            disabled={isSubmitting}
                        >
                            {isSubmitting
                                ? "Creating your account..."
                                : "Create account and continue"}
                            {!isSubmitting && <span>→</span>}
                        </button>

                        <p className={styles.terms}>
                            This creates your personal account. Your membership
                            application comes next.
                        </p>
                    </form>
                )}

                {step === 3 && (
                    <form onSubmit={submitApplication} className={styles.form}>
                        <div className={styles.selectedPathway}>
                            <div>
                                <small>MEMBERSHIP PATHWAY</small>
                                <strong>{selectedPathway?.label}</strong>
                            </div>
                            <span className={styles.accountReady}>
                                Account created ✓
                            </span>
                        </div>

                        {loadingOptions && (
                            <p className={styles.loadingText}>
                                Loading campus and Year Group options...
                            </p>
                        )}

                        {optionsError && (
                            <div className={styles.message} role="alert">
                                {optionsError}
                            </div>
                        )}

                        {!loadingOptions && !optionsError && (
                            <>
                                {affiliation === "STUDENT" && (
                                    <>
                                        <div className={styles.sectionIntro}>
                                            <h2>Student details</h2>
                                            <p>
                                                Tell us where you worship and
                                                where you study.
                                            </p>
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="church_campus">
                                                UoNSDA church campus *
                                            </label>
                                            <select
                                                id="church_campus"
                                                name="church_campus"
                                                value={form.church_campus}
                                                onChange={updateField}
                                                required
                                                disabled={isSubmitting}
                                            >
                                                <option value="">
                                                    Select your church campus
                                                </option>
                                                {campuses.map((campus) => (
                                                    <option
                                                        key={campus.id}
                                                        value={campus.id}
                                                    >
                                                        {campus.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="study_campus">
                                                Study campus *
                                            </label>
                                            <select
                                                id="study_campus"
                                                name="study_campus"
                                                value={form.study_campus}
                                                onChange={updateField}
                                                required
                                                disabled={isSubmitting}
                                            >
                                                <option value="">
                                                    Select your study campus
                                                </option>

                                                {campuses.map((campus) => (
                                                    <option
                                                        key={campus.id}
                                                        value={campus.id}
                                                    >
                                                        {campus.study_campus_name ||
                                                            campus.name}
                                                    </option>
                                                ))}

                                                <option
                                                    value={OTHER_STUDY_CAMPUS}
                                                >
                                                    Other
                                                </option>
                                            </select>
                                        </div>

                                        {isOtherStudyCampus && (
                                            <div className={styles.field}>
                                                <label htmlFor="other_study_campus">
                                                    Name of your institution *
                                                </label>
                                                <input
                                                    id="other_study_campus"
                                                    name="other_study_campus"
                                                    type="text"
                                                    value={
                                                        form.other_study_campus
                                                    }
                                                    onChange={updateField}
                                                    placeholder="Enter your university or institution"
                                                    required
                                                    maxLength={150}
                                                    disabled={isSubmitting}
                                                />
                                                <small
                                                    className={styles.hint}
                                                >
                                                    Enter the name of the
                                                    institution where you are
                                                    currently studying.
                                                </small>
                                            </div>
                                        )}

                                        <div className={styles.field}>
                                            <label htmlFor="requested_year_group">
                                                Requested Year Group
                                            </label>
                                            <select
                                                id="requested_year_group"
                                                name="requested_year_group"
                                                value={
                                                    form.requested_year_group
                                                }
                                                onChange={updateField}
                                                disabled={isSubmitting}
                                            >
                                                <option value="">
                                                    No preference / Not yet
                                                    assigned
                                                </option>
                                                {yearGroups.map((group) => (
                                                    <option
                                                        key={group.id}
                                                        value={group.id}
                                                    >
                                                        {group.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <small className={styles.hint}>
                                                This is a request, not an
                                                official assignment. Leadership
                                                makes the final decision.
                                            </small>
                                        </div>
                                    </>
                                )}

                                {affiliation === "ASSOCIATE" && (
                                    <>
                                        <div className={styles.sectionIntro}>
                                            <h2>Associate details</h2>
                                            <p>
                                                Tell us about your previous
                                                UoNSDA connection.
                                            </p>
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="previous_campus">
                                                Former UoNSDA campus *
                                            </label>
                                            <select
                                                id="previous_campus"
                                                name="previous_campus"
                                                value={form.previous_campus}
                                                onChange={updateField}
                                                required
                                                disabled={isSubmitting}
                                            >
                                                <option value="">
                                                    Select your former campus
                                                </option>
                                                {campuses.map((campus) => (
                                                    <option
                                                        key={campus.id}
                                                        value={campus.id}
                                                    >
                                                        {campus.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="graduation_year">
                                                Graduation year
                                            </label>
                                            <input
                                                id="graduation_year"
                                                name="graduation_year"
                                                type="number"
                                                min="1950"
                                                max={
                                                    new Date().getFullYear() + 1
                                                }
                                                value={form.graduation_year}
                                                onChange={updateField}
                                                placeholder="e.g. 2025"
                                                disabled={isSubmitting}
                                            />
                                        </div>
                                    </>
                                )}

                                {(affiliation === "PATRON" ||
                                    affiliation === "MATRON") && (
                                    <>
                                        <div className={styles.sectionIntro}>
                                            <h2>
                                                {selectedPathway?.label} details
                                            </h2>
                                            <p>
                                                Select the church campus you
                                                are linked to.
                                            </p>
                                        </div>

                                        <div className={styles.field}>
                                            <label htmlFor="church_campus">
                                                UoNSDA church campus *
                                            </label>
                                            <select
                                                id="church_campus"
                                                name="church_campus"
                                                value={form.church_campus}
                                                onChange={updateField}
                                                required
                                                disabled={isSubmitting}
                                            >
                                                <option value="">
                                                    Select your church campus
                                                </option>
                                                {campuses.map((campus) => (
                                                    <option
                                                        key={campus.id}
                                                        value={campus.id}
                                                    >
                                                        {campus.name}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </>
                                )}

                                {affiliation === "PASTOR" && (
                                    <div className={styles.infoNotice}>
                                        <strong>Overall affiliation</strong>
                                        <p>
                                            Pastor applications are registered
                                            at the Overall level. No campus
                                            selection is required.
                                        </p>
                                    </div>
                                )}
                            </>
                        )}

                        <div className={styles.field}>
                            <label htmlFor="additional_information">
                                Additional information
                            </label>
                            <textarea
                                id="additional_information"
                                name="additional_information"
                                rows="3"
                                value={form.additional_information}
                                onChange={updateField}
                                placeholder="Anything else you would like the reviewing leadership to know?"
                                disabled={isSubmitting}
                            />
                        </div>

                        {message && (
                            <div className={styles.message} role="alert">
                                {message}
                            </div>
                        )}

                        <button
                            type="submit"
                            className={styles.submitButton}
                            disabled={
                                isSubmitting ||
                                loadingOptions ||
                                Boolean(optionsError)
                            }
                        >
                            {isSubmitting
                                ? "Submitting application..."
                                : "Submit membership application"}
                            {!isSubmitting && <span>→</span>}
                        </button>

                        <p className={styles.terms}>
                            Your application will be reviewed by the relevant
                            UoNSDA leadership before membership is approved.
                        </p>
                    </form>
                )}

                <footer className={styles.footer}>
                    <span>Already have an account?</span>
                    <Link href="/login">Sign in</Link>
                </footer>

                <Link href="/" className={styles.backLink}>
                    ← Back to homepage
                </Link>
            </section>

            <p className={styles.copyright}>
                © 2026 UoNSDA Connect. All rights reserved.
            </p>
        </main>
    );
}