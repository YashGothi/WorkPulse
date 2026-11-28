"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell, type NavTab } from "@/components/AppShell";
import { AuthView } from "@/components/AuthView";
import { EmployeePortalView } from "@/components/EmployeePortalView";
import { DailyWorkLogView } from "@/components/DailyWorkLogView";
import { DashboardsView } from "@/components/DashboardsView";
import { FlagsNotificationsView } from "@/components/FlagsNotificationsView";
import { ConfigAuditView } from "@/components/ConfigAuditView";
import { canViewPortalTab, getDefaultTabForRole } from "@/lib/auth/rbac";
import type { ActivityCategory, Employee, WorkdayStatusOption } from "@/lib/types";
import { X } from "lucide-react";

export default function HomePage() {
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [user, setUser] = useState<Employee | null>(null);
  const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
  const [ssoAccounts, setSsoAccounts] = useState<
    Array<{
      id: string;
      employee_code: string;
      name: string;
      email: string;
      role: string;
      department_name: string;
    }>
  >([]);
  const [activeTab, setActiveTab] = useState<NavTab>("portal");
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [portalData, setPortalData] = useState<Record<string, unknown> | null>(null);
  const [inspectedEmployeeId, setInspectedEmployeeId] = useState<string | null>(null);
  const [inspectedPortal, setInspectedPortal] = useState<Record<string, unknown> | null>(null);

  const loadSessionAndPortal = useCallback(async (resetTab = false) => {
    setLoadingAuth(true);
    try {
      const sessRes = await fetch("/api/auth/session");
      const sessJson = await sessRes.json();
      const currentUser = (sessJson.user as Employee | null) ?? null;
      setUser(currentUser);
      setDepartments(sessJson.departments || []);
      setSsoAccounts(sessJson.ssoAccounts || []);

      if (!currentUser) {
        setPortalData(null);
        return;
      }

      if (resetTab) {
        setActiveTab(getDefaultTabForRole(currentUser.role));
      }

      if (currentUser.role === "employee") {
        const portalRes = await fetch("/api/portal");
        if (portalRes.ok) {
          setPortalData(await portalRes.json());
        }
      } else {
        setPortalData(null);
      }
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    loadSessionAndPortal(true);
  }, [loadSessionAndPortal]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setPortalData(null);
    setInspectedEmployeeId(null);
    setInspectedPortal(null);
  }

  async function inspectEmployee(empId: string) {
    setInspectedEmployeeId(empId);
    const res = await fetch(`/api/portal?employeeId=${empId}`);
    if (res.ok) {
      setInspectedPortal(await res.json());
    }
  }

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading WorkPulse...
      </div>
    );
  }

  if (!user) {
    return (
      <AuthView
        departments={departments}
        ssoAccounts={ssoAccounts}
        onAuthenticated={() => loadSessionAndPortal(true)}
      />
    );
  }

  const safeTab = canViewPortalTab(user.role, activeTab)
    ? activeTab
    : getDefaultTabForRole(user.role);

  const schedule = (portalData?.schedule as { date: string } | undefined) ?? {
    date: new Date().toISOString().slice(0, 10),
  };
  const categories = (portalData?.categories || []) as ActivityCategory[];
  const workdayStatuses = (portalData?.workdayStatuses || []) as WorkdayStatusOption[];

  return (
    <AppShell
      user={user}
      activeTab={safeTab}
      onTabChange={(t) => {
        if (canViewPortalTab(user.role, t)) setActiveTab(t);
      }}
      onLogout={handleLogout}
    >
      {safeTab === "portal" && portalData && (
        <EmployeePortalView
          portal={portalData as never}
          onOpenDailyLog={(dt) => {
            setSelectedDate(dt || schedule.date);
            setActiveTab("daily_log");
          }}
          onRefresh={() => loadSessionAndPortal(false)}
        />
      )}

      {safeTab === "daily_log" && portalData && (
        <DailyWorkLogView
          employeeId={user.id}
          initialDate={selectedDate || schedule.date}
          categories={categories}
          workdayStatuses={workdayStatuses}
          onSaved={() => loadSessionAndPortal(false)}
        />
      )}

      {safeTab === "manager" && (
        <DashboardsView mode="manager" onInspectEmployee={inspectEmployee} />
      )}

      {safeTab === "hr_admin" && (
        <DashboardsView mode="hr_admin" onInspectEmployee={inspectEmployee} />
      )}

      {safeTab === "ceo" && <DashboardsView mode="ceo" />}

      {safeTab === "flags_notifications" && (
        <FlagsNotificationsView role={user.role} />
      )}

      {safeTab === "config_audit" && <ConfigAuditView />}

      {inspectedEmployeeId && inspectedPortal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">Employee Profile &amp; Work History</h2>
              <button
                type="button"
                onClick={() => {
                  setInspectedEmployeeId(null);
                  setInspectedPortal(null);
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <EmployeePortalView
              portal={inspectedPortal as never}
              onOpenDailyLog={() => setInspectedEmployeeId(null)}
              onRefresh={() => inspectEmployee(inspectedEmployeeId)}
            />
          </div>
        </div>
      )}
    </AppShell>
  );
}
