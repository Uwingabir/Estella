import React, { useEffect, useState, useCallback } from "react";
import { UserPlus, Shield, Activity, Edit3 } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatDateTime } from "../utils/format";
import type { User, ActivityLog } from "../types";
import { Modal } from "../components/common/Modal";
import { Badge } from "../components/common/Badge";

const PERMISSION_LABELS: Record<string, string> = {
  record_sales: "Record POS Sales",
  manage_orders: "Manage Custom Orders",
  manage_products: "Manage Products",
  manage_inventory: "Manage Inventory & Stock",
  manage_production: "Manage Production & Recipes",
  manage_expenses: "Record Expenses",
  view_financials: "View P&L Financials",
  view_reports: "View Analytics & Reports",
  export_reports: "Export PDF & Excel",
  use_ai_assistant: "Use Stella AI Partner",
  ai_execute_actions: "Execute AI Actions",
  view_activity_logs: "View Team Audit Logs",
};

export const EmployeesPage: React.FC = () => {
  const { includeSample, user: currentUser } = useAuth();
  const [tab, setTab] = useState<"team" | "audit">("team");
  const [employees, setEmployees] = useState<User[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const [form, setForm] = useState({
    full_name: "",
    email: "",
    phone: "",
    password: "",
    role: "employee" as "manager" | "employee",
    job_title: "",
    is_active: true,
    permissions: {} as Record<string, boolean>,
  });

  const loadData = useCallback(async () => {
    const [empRes, logRes] = await Promise.all([
      apiFetch("/api/employees"),
      apiFetch(`/api/employees/activity-logs?include_sample=${includeSample}`),
    ]);
    setEmployees(empRes.employees || []);
    setLogs(logRes.logs || []);
  }, [includeSample]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      full_name: "",
      email: "",
      phone: "",
      password: "",
      role: "employee",
      job_title: "Bakery Associate",
      is_active: true,
      permissions: { record_sales: true, manage_orders: true, manage_inventory: true, manage_production: true },
    });
    setModalOpen(true);
  };

  const openEdit = (emp: User) => {
    setEditing(emp);
    setForm({
      full_name: emp.full_name,
      email: emp.email,
      phone: emp.phone,
      password: "",
      role: emp.role === "manager" ? "manager" : "employee",
      job_title: emp.job_title,
      is_active: emp.is_active,
      permissions: { ...emp.permissions },
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await apiFetch(`/api/employees/${editing.id}`, { method: "PUT", body: JSON.stringify(form) });
      } else {
        await apiFetch("/api/employees", { method: "POST", body: JSON.stringify(form) });
      }
      setModalOpen(false);
      await loadData();
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-espresso-900">
            Team Accounts &amp; Audit Trail
          </h1>
          <p className="text-xs sm:text-sm text-espresso-600 mt-1">
            Role-based access control for Owner, Managers &amp; Bakery Staff with full activity logging
          </p>
        </div>
        {currentUser?.role === "owner" && (
          <button onClick={openCreate} className="estella-btn-gold">
            <UserPlus className="h-4 w-4" /> Add Employee Account
          </button>
        )}
      </div>

      <div className="inline-flex rounded-xl border border-cream-300 bg-white p-1">
        <button
          onClick={() => setTab("team")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${tab === "team" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
        >
          <Shield className="h-3.5 w-3.5" /> Team &amp; Permissions ({employees.length})
        </button>
        <button
          onClick={() => setTab("audit")}
          className={`rounded-lg px-4 py-1.5 text-xs font-semibold flex items-center gap-1.5 ${tab === "audit" ? "bg-espresso-900 text-gold-300" : "text-espresso-600"}`}
        >
          <Activity className="h-3.5 w-3.5" /> Activity Audit Log ({logs.length})
        </button>
      </div>

      {tab === "team" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {employees.map((emp) => (
            <div key={emp.id} className="estella-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-display text-base font-bold text-espresso-900">{emp.full_name}</h3>
                  <p className="text-xs text-espresso-500">{emp.job_title}</p>
                  <p className="text-[11px] font-mono text-espresso-500 mt-0.5">{emp.email}</p>
                </div>
                <Badge tone={emp.role === "owner" ? "espresso" : emp.role === "manager" ? "gold" : "neutral"}>
                  {emp.role}
                </Badge>
              </div>

              <div className="flex flex-wrap gap-1.5 pt-2 border-t border-cream-200">
                {Object.entries(PERMISSION_LABELS).map(([k, label]) =>
                  emp.permissions?.[k] ? (
                    <span key={k} className="rounded-md bg-cream-100 px-2 py-0.5 text-[10px] font-medium text-espresso-700">
                      {label}
                    </span>
                  ) : null
                )}
              </div>

              <div className="flex items-center justify-between pt-2 text-[11px] text-espresso-500">
                <span>Status: {emp.is_active ? "Active" : "Deactivated"}</span>
                {currentUser?.role === "owner" && emp.role !== "owner" && (
                  <button onClick={() => openEdit(emp)} className="estella-btn-outline py-1 px-2.5 text-xs">
                    <Edit3 className="h-3 w-3" /> Edit Access
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="estella-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-cream-100 border-b border-cream-300 text-espresso-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cream-200">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-cream-50">
                    <td className="px-4 py-3 text-espresso-500 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                    <td className="px-4 py-3 font-semibold text-espresso-900">{l.user_name}</td>
                    <td className="px-4 py-3 capitalize"><Badge>{l.user_role}</Badge></td>
                    <td className="px-4 py-3 font-mono text-[11px] text-gold-700">{l.action}</td>
                    <td className="px-4 py-3 text-espresso-700">{l.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Edit Permissions — ${editing.full_name}` : "Create Employee Account"} size="lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="estella-label">Full Name</label>
              <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Email</label>
              <input type="email" required disabled={Boolean(editing)} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as any })} className="estella-input">
                <option value="employee">Employee (Operational Staff)</option>
                <option value="manager">Manager</option>
              </select>
            </div>
            <div>
              <label className="estella-label">Job Title</label>
              <input value={form.job_title} onChange={(e) => setForm({ ...form, job_title: e.target.value })} className="estella-input" />
            </div>
            <div>
              <label className="estella-label">{editing ? "Reset Password (optional)" : "Initial Password"}</label>
              <input type="password" required={!editing} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="estella-input" placeholder="Min 6 characters" />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-espresso-800 pb-2.5">
                <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
                Account Active
              </label>
            </div>
          </div>

          <div className="border-t border-cream-200 pt-3">
            <label className="estella-label mb-2">Granular Feature Permissions</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.entries(PERMISSION_LABELS).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2 rounded-lg border border-cream-200 px-3 py-2 text-xs cursor-pointer hover:bg-cream-50">
                  <input
                    type="checkbox"
                    checked={Boolean(form.permissions[k])}
                    onChange={(e) =>
                      setForm({ ...form, permissions: { ...form.permissions, [k]: e.target.checked } })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-cream-200">
            <button type="button" onClick={() => setModalOpen(false)} className="estella-btn-outline">Cancel</button>
            <button type="submit" className="estella-btn-gold">{editing ? "Save Permissions" : "Create Account"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
