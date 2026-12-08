import React from "react";
import { NavLink } from "react-router-dom";
import {
  LayoutDashboard,
  CakeSlice,
  ClipboardList,
  ShoppingBag,
  Package,
  ChefHat,
  Wallet,
  Users,
  BarChart3,
  Sparkles,
  LogOut,
  X,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface SidebarProps {
  openMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ openMobile, onCloseMobile }) => {
  const { user, business, logout, hasPermission } = useAuth();

  const navItems = [
    { to: "/", label: "Dashboard", icon: LayoutDashboard, perm: "view_dashboard" },
    { to: "/sales", label: "POS & Sales", icon: ShoppingBag, perm: "record_sales" },
    { to: "/orders", label: "Customers & Orders", icon: ClipboardList, perm: "manage_orders" },
    { to: "/products", label: "Products Catalog", icon: CakeSlice, perm: "view_dashboard" },
    { to: "/inventory", label: "Ingredients & Stock", icon: Package, perm: "manage_inventory" },
    { to: "/production", label: "Production & Recipes", icon: ChefHat, perm: "manage_production" },
    { to: "/finance", label: "Expenses & P&L", icon: Wallet, perm: "view_financials" },
    { to: "/reports", label: "Reports & Analytics", icon: BarChart3, perm: "view_reports" },
    { to: "/ai", label: "Stella AI Partner", icon: Sparkles, perm: "use_ai_assistant", highlight: true },
    { to: "/employees", label: "Team & Audit Log", icon: Users, perm: "manage_employees" },
  ].filter((item) => hasPermission(item.perm));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-espresso-950 via-espresso-900 to-espresso-950 text-cream-100 border-r border-gold-500/20">
      {/* Brand Header featuring the official Estella Bakery Logo */}
      <div className="relative flex items-center gap-3 px-4 py-4 border-b border-gold-500/20">
        <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-2 border-gold-400/70 bg-espresso-950 shadow-gold">
          <img
            src="/estella-logo.jpg"
            alt="Estella Bakery Logo"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0">
          <h1 className="font-display text-lg font-bold tracking-wide text-gold-300 truncate">
            {business?.name || "Estella Bakery"}
          </h1>
          <p className="text-[11px] italic text-gold-200/75 truncate">
            {business?.tagline || "Sweet Moments, Always"}
          </p>
          <span className="mt-1 inline-block rounded-full bg-gold-500/15 border border-gold-400/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gold-300">
            Cakes · Cupcakes · Cookies
          </span>
        </div>
        <button
          onClick={onCloseMobile}
          className="ml-auto rounded-lg p-1 text-gold-200 hover:bg-espresso-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? "bg-gradient-to-r from-gold-500 to-gold-400 text-espresso-950 font-semibold shadow-gold"
                    : item.highlight
                    ? "text-gold-300 bg-gold-500/10 border border-gold-500/25 hover:bg-gold-500/20"
                    : "text-cream-200/85 hover:bg-espresso-800/80 hover:text-gold-200"
                }`
              }
            >
              <Icon className="h-4.5 w-4.5 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.highlight && (
                <span className="ml-auto rounded-full bg-gold-400/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-gold-200 group-hover:text-gold-100">
                  AI
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Signed-in User Footer */}
      <div className="border-t border-gold-500/20 p-3.5 bg-espresso-950/60">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-gold-400 to-gold-600 text-sm font-bold text-espresso-950">
            {user?.full_name?.charAt(0) || "E"}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-cream-100">{user?.full_name}</p>
            <p className="truncate text-[11px] capitalize text-gold-300/80">
              {user?.role} · {user?.job_title}
            </p>
          </div>
          <button
            onClick={logout}
            title="Sign out"
            className="rounded-lg p-2 text-cream-300/75 hover:bg-espresso-800 hover:text-gold-300 transition"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-64 no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {openMobile && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-espresso-950/65 backdrop-blur-xs" onClick={onCloseMobile} />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
