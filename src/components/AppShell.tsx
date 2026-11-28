"use client";

import React from "react";
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  Flag,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { getAllowedTabsForRole, type PortalTab } from "@/lib/auth/rbac";
import type { Employee } from "@/lib/types";

export type NavTab = PortalTab;

interface AppShellProps {
  user: Employee;
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  employee: "Employee",
  manager: "Reporting Manager",
  hr_admin: "HR / Admin",
  ceo: "CEO / Management",
  sys_admin: "System Admin",
};

export function AppShell({
  user,
  activeTab,
  onTabChange,
  onLogout,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const allowedTabs = getAllowedTabsForRole(user.role);

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: React.ReactNode;
  }> = [
    { id: "portal", label: "Employee Portal", icon: <Activity className="h-4 w-4" /> },
    { id: "daily_log", label: "Daily Work Log", icon: <FileText className="h-4 w-4" /> },
    { id: "manager", label: "Manager Dashboard", icon: <Users className="h-4 w-4" /> },
    { id: "hr_admin", label: "HR / Admin", icon: <Building2 className="h-4 w-4" /> },
    { id: "ceo", label: "CEO / Management", icon: <BarChart3 className="h-4 w-4" /> },
    { id: "flags_notifications", label: "Flags & Alerts", icon: <Flag className="h-4 w-4" /> },
    { id: "config_audit", label: "Settings & Audit", icon: <Settings className="h-4 w-4" /> },
  ];

  const visibleNav = navItems.filter((item) => allowedTabs.includes(item.id));

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <ClipboardCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tracking-tight text-slate-900">WorkPulse</span>
                  <span className="hidden rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 sm:inline-block">
                    SSO Active
                  </span>
                </div>
                <p className="hidden text-xs text-slate-500 sm:block">
                  Daily Work Visibility &amp; Reporting Compliance
                </p>
              </div>
            </div>
          </div>

          {/* Authenticated User Info & Logout */}
          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-xl bg-slate-100 px-3 py-1.5 text-xs sm:flex">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <div className="text-left">
                <div className="font-semibold text-slate-900">{user.name}</div>
                <div className="text-[11px] text-slate-500">
                  {ROLE_LABELS[user.role] || user.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        <nav className="hidden border-t border-slate-100 bg-slate-50/70 lg:block">
          <div className="mx-auto flex max-w-7xl items-center gap-1 px-6 py-1.5">
            {visibleNav.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {mobileMenuOpen && (
          <nav className="border-t border-slate-200 bg-white px-4 py-3 lg:hidden">
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {visibleNav.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onTabChange(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium ${
                      active ? "bg-indigo-600 text-white" : "bg-slate-50 text-slate-700"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
