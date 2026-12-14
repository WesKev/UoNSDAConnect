const API_BASE = "/backend-api/v1/church";

/**
 * The dashboard stores authentication in sessionStorage.
 * Keep all department requests consistent with dashboard authentication.
 */
function getToken() {
    if (typeof window === "undefined") return null;

    return sessionStorage.getItem("authToken");
}

async function request(endpoint, options = {}) {
    const token = getToken();

    const headers = {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Token ${token}` } : {}),
        ...options.headers,
    };

    const response = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
        cache: "no-store",
    });

    const contentType = response.headers.get("content-type") || "";

    let data = null;

    if (contentType.includes("application/json")) {
        data = await response.json();
    } else {
        data = await response.text();
    }

    if (!response.ok) {
        const message =
            data?.detail ||
            data?.error ||
            data?.message ||
            (typeof data === "string" && data) ||
            `Request failed (${response.status})`;

        throw new Error(message);
    }

    return data;
}

function buildQuery(params = {}) {
    const query = new URLSearchParams();

    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            query.append(key, value);
        }
    });

    const result = query.toString();

    return result ? `?${result}` : "";
}

export function departmentList(response) {
    if (Array.isArray(response)) return response;

    if (Array.isArray(response?.results)) {
        return response.results;
    }

    return [];
}

export const departmentAPI = {
    // Departments
    getDepartments: () =>
        request("/departments/"),

    getDepartment: (id) =>
        request(`/departments/${id}/`),

    createDepartment: (payload) =>
        request("/departments/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    updateDepartment: (id, payload) =>
        request(`/departments/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        }),

    // Department units
    getUnits: (params = {}) =>
        request(`/department-units/${buildQuery(params)}`),

    getUnit: (id) =>
        request(`/department-units/${id}/`),

    createUnit: (payload) =>
        request("/department-units/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    updateUnit: (id, payload) =>
        request(`/department-units/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        }),

    getUnitOverview: (id) =>
        request(`/department-units/${id}/overview/`),

    // Leadership appointments
    getAppointments: (params = {}) =>
        request(`/department-appointments/${buildQuery(params)}`),

    createAppointment: (payload) =>
        request("/department-appointments/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    endAppointment: (id, payload = {}) =>
        request(`/department-appointments/${id}/end/`, {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    // Programmes
    getProgrammes: (params = {}) =>
        request(`/department-programmes/${buildQuery(params)}`),

    createProgramme: (payload) =>
        request("/department-programmes/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    updateProgramme: (id, payload) =>
        request(`/department-programmes/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        }),

    deleteProgramme: (id) =>
        request(`/department-programmes/${id}/`, {
            method: "DELETE",
        }),

    // Announcements
    getAnnouncements: (params = {}) =>
        request(`/department-announcements/${buildQuery(params)}`),

    createAnnouncement: (payload) =>
        request("/department-announcements/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    updateAnnouncement: (id, payload) =>
        request(`/department-announcements/${id}/`, {
            method: "PATCH",
            body: JSON.stringify(payload),
        }),

    deleteAnnouncement: (id) =>
        request(`/department-announcements/${id}/`, {
            method: "DELETE",
        }),

    // Suggestions
    getSuggestions: (params = {}) =>
        request(`/department-suggestions/${buildQuery(params)}`),

    createSuggestion: (payload) =>
        request("/department-suggestions/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    respondToSuggestion: (id, payload) =>
        request(`/department-suggestions/${id}/respond/`, {
            method: "POST",
            body: JSON.stringify(payload),
        }),

    reopenSuggestion: (id) =>
        request(`/department-suggestions/${id}/reopen/`, {
            method: "POST",
        }),

    // Department chat
    getChatMessages: (params = {}) =>
        request(`/department-chat/${buildQuery(params)}`),

    sendChatMessage: (payload) =>
        request("/department-chat/", {
            method: "POST",
            body: JSON.stringify(payload),
        }),
};