"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useDashboard } from "../dashboard-context";
import { departmentAPI, departmentList } from "./department-api";

function getDepartmentName(department) {
    return department?.name || department?.department_name || "Department";
}

function getInitials(name) {
    return name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase();
}

function getDescription(department) {
    return (
        department?.description ||
        "Discover this department, its leadership, programmes and activities."
    );
}

export default function DepartmentsPage() {
    const dashboard = useDashboard();

    const {
        departmentAppointments = [],
        leadershipAppointments = [],
    } = dashboard || {};

    const [departments, setDepartments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    useEffect(() => {
        let mounted = true;

        async function loadDepartments() {
            setLoading(true);
            setError("");

            try {
                const response = await departmentAPI.getDepartments();

                if (mounted) {
                    setDepartments(departmentList(response));
                }
            } catch (err) {
                if (mounted) {
                    setError(
                        err.message ||
                        "Unable to load departments. Please try again."
                    );
                }
            } finally {
                if (mounted) setLoading(false);
            }
        }

        loadDepartments();

        return () => {
            mounted = false;
        };
    }, []);

    const appointments = useMemo(() => {
        const combined = [
            ...departmentAppointments,
            ...leadershipAppointments,
        ];

        const seen = new Set();

        return combined.filter((appointment) => {
            const key =
                appointment?.id ??
                `${appointment?.role}-${appointment?.department_unit?.id}`;

            if (seen.has(key)) return false;

            seen.add(key);
            return true;
        });
    }, [departmentAppointments, leadershipAppointments]);

    const filteredDepartments = useMemo(() => {
        const term = search.trim().toLowerCase();

        if (!term) return departments;

        return departments.filter((department) => {
            const name = getDepartmentName(department).toLowerCase();
            const description = getDescription(department).toLowerCase();

            return (
                name.includes(term) ||
                description.includes(term)
            );
        });
    }, [departments, search]);

    function getAppointmentCount(department) {
        return appointments.filter((appointment) => {
            const appointmentDepartment =
                appointment?.department_unit?.department ??
                appointment?.department ??
                {};

            const departmentId =
                typeof appointmentDepartment === "object"
                    ? appointmentDepartment.id
                    : appointmentDepartment;

            return String(departmentId) === String(department.id);
        }).length;
    }

    return (
        <main className="container-fluid px-3 px-lg-4 py-4">
            <div className="mb-4">
                <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                    <div>
                        <span
                            className="badge rounded-pill mb-2"
                            style={{
                                backgroundColor: "#E8F1F5",
                                color: "#003B5C",
                            }}
                        >
                            UoNSDA CONNECT
                        </span>

                        <h2
                            className="fw-bold mb-2"
                            style={{ color: "#003B5C" }}
                        >
                            Departments
                        </h2>

                        <p className="text-muted mb-0">
                            Explore the departments serving our church
                            community.
                        </p>
                    </div>

                    <div
                        className="rounded-3 px-3 py-2"
                        style={{
                            backgroundColor: "#F0F6F8",
                            color: "#003B5C",
                        }}
                    >
                        <strong>{departments.length}</strong>{" "}
                        <span className="small">Departments</span>
                    </div>
                </div>
            </div>

            <div className="row mb-4">
                <div className="col-12 col-md-7 col-lg-5">
                    <div className="input-group">
                        <span className="input-group-text bg-white">
                            <i className="bi bi-search" />
                        </span>

                        <input
                            type="search"
                            className="form-control"
                            placeholder="Search departments..."
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />
                    </div>
                </div>
            </div>

            {loading && (
                <div className="text-center py-5">
                    <div
                        className="spinner-border"
                        role="status"
                        style={{ color: "#007681" }}
                    />
                    <p className="text-muted mt-3 mb-0">
                        Loading departments...
                    </p>
                </div>
            )}

            {!loading && error && (
                <div className="alert alert-danger rounded-3">
                    <strong>Unable to load departments.</strong>
                    <p className="mb-2">{error}</p>

                    <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => window.location.reload()}
                    >
                        Try again
                    </button>
                </div>
            )}

            {!loading && !error && filteredDepartments.length === 0 && (
                <div className="text-center py-5">
                    <div className="mb-3 fs-1 text-muted">
                        <i className="bi bi-diagram-3" />
                    </div>

                    <h5 className="fw-semibold">
                        {search
                            ? "No matching departments"
                            : "No departments available"}
                    </h5>

                    <p className="text-muted mb-0">
                        {search
                            ? "Try a different search term."
                            : "Departments will appear here once they have been created."}
                    </p>
                </div>
            )}

            {!loading && !error && filteredDepartments.length > 0 && (
                <div className="row g-3">
                    {filteredDepartments.map((department) => {
                        const name = getDepartmentName(department);
                        const appointmentCount =
                            getAppointmentCount(department);

                        return (
                            <div
                                className="col-12 col-md-6 col-xl-4"
                                key={department.id}
                            >
                                <article
                                    className="card h-100 border-0 shadow-sm"
                                    style={{
                                        borderRadius: "14px",
                                        transition: "transform 0.2s ease",
                                    }}
                                >
                                    <div className="card-body p-4 d-flex flex-column">
                                        <div className="d-flex align-items-center gap-3 mb-3">
                                            <div
                                                className="rounded-3 d-flex align-items-center justify-content-center fw-bold"
                                                style={{
                                                    width: "52px",
                                                    height: "52px",
                                                    flexShrink: 0,
                                                    backgroundColor: "#E8F1F5",
                                                    color: "#003B5C",
                                                    fontSize: "17px",
                                                }}
                                            >
                                                {getInitials(name)}
                                            </div>

                                            <div className="min-w-0">
                                                <h5
                                                    className="fw-bold mb-1"
                                                    style={{
                                                        color: "#003B5C",
                                                    }}
                                                >
                                                    {name}
                                                </h5>

                                                <small className="text-muted">
                                                    Church department
                                                </small>
                                            </div>
                                        </div>

                                        <p
                                            className="text-muted small mb-3"
                                            style={{
                                                lineHeight: 1.7,
                                                flexGrow: 1,
                                            }}
                                        >
                                            {getDescription(department)}
                                        </p>

                                        <div className="d-flex justify-content-between align-items-center mb-3">
                                            <small className="text-muted">
                                                <i className="bi bi-people me-1" />
                                                {appointmentCount > 0
                                                    ? `${appointmentCount} appointment${appointmentCount === 1 ? "" : "s"} associated with your account`
                                                    : "Department information"}
                                            </small>
                                        </div>

                                        <Link
                                            href={`/dashboard/departments/${department.id}`}
                                            className="btn w-100 fw-semibold"
                                            style={{
                                                backgroundColor: "#003B5C",
                                                color: "#FFFFFF",
                                                borderRadius: "8px",
                                            }}
                                        >
                                            Explore Department
                                            <i className="bi bi-arrow-right ms-2" />
                                        </Link>
                                    </div>
                                </article>
                            </div>
                        );
                    })}
                </div>
            )}
        </main>
    );
}