
"use client";

import { createContext, useContext } from "react";

export const DashboardContext = createContext(null);

export function useDashboard() {
    const context = useContext(DashboardContext);

    if (!context) {
        throw new Error(
            "useDashboard must be used inside DashboardContext.Provider"
        );
    }

    return context;
}
