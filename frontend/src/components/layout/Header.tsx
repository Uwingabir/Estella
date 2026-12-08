import React from "react";
import { Menu, Sparkles, Wifi } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface HeaderProps {
  onOpenMobileNav: () => void;
  onOpenStella: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileNav, onOpenStella }) => {
  const { user, hasPermission } = useAuth();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-cream-300 bg-cream-50/90 px-4 py-3 backdrop-blur-md lg:px-8 no-print">
      <div className="flex items-center gap-3">
        <button
          onClick={onOpenMobileNav}
          className="rounded-xl border border-cream-300 bg-white p-2 text-espresso-800 hover:bg-cream-200 lg:hidden"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-center gap-2 lg:hidden">
          <img src="/estella-logo.jpg" alt="Estella" className="h-8 w-8 rounded-lg object-cover border border-gold-400" />
          <span className="font-display font-bold text-espresso-900">Estella Bakery</span>
        </div>
        <div className="hidden lg:flex items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-emerald-700">
            <Wifi className="h-3.5 w-3.5 animate-pulse" />
            Remote Live Sync Active
          </span>
          <span className="text-espresso-500">
            Monitoring Estella Bakery operations in real time
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        {hasPermission("use_ai_assistant") && (
          <button
            onClick={onOpenStella}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-espresso-900 to-espresso-800 px-3.5 py-2 text-xs font-semibold text-gold-300 shadow-sm hover:from-espresso-800 hover:to-espresso-700 border border-gold-500/40 transition"
          >
            <Sparkles className="h-4 w-4 text-gold-400" />
            <span className="hidden sm:inline">Ask Stella AI</span>
          </button>
        )}
        <div className="hidden sm:flex items-center gap-2 rounded-xl border border-cream-300 bg-white px-3 py-1.5 text-xs">
          <span className="h-2 w-2 rounded-full bg-gold-500" />
          <span className="font-semibold text-espresso-900">{user?.full_name}</span>
          <span className="rounded bg-cream-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-espresso-700">
            {user?.role}
          </span>
        </div>
      </div>
    </header>
  );
};
