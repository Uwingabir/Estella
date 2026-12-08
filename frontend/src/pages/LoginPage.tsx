import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Mail, Sparkles, ShieldCheck, ArrowRight } from "lucide-react";
import { useAuth } from "../context/AuthContext";

const DEMO_ACCOUNTS = [
  {
    role: "Owner",
    name: "Estella M.",
    email: "owner@estellabakery.com",
    pass: "EstellaOwner2026!",
    desc: "Full access: Financials, P&L, Team, AI Partner, Settings",
  },
  {
    role: "Manager",
    name: "Grace Kamau",
    email: "manager@estellabakery.com",
    pass: "Manager2026!",
    desc: "Operations, Orders, Inventory, Production, Reports & AI",
  },
  {
    role: "Employee",
    name: "Daniel Osei",
    email: "staff@estellabakery.com",
    pass: "Staff2026!",
    desc: "POS Sales, Custom Orders, Production & Stock Usage",
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("owner@estellabakery.com");
  const [password, setPassword] = useState("EstellaOwner2026!");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err: any) {
      setError(err.message || "Sign in failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-cream-100">
      {/* Left Brand Showcase using Official Estella Logo & Rich Espresso-Gold Palette */}
      <div className="relative flex flex-col justify-between bg-gradient-to-br from-espresso-950 via-espresso-900 to-espresso-800 p-8 sm:p-12 text-cream-100 overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-gold-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-gold-400/10 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/40 bg-gold-500/15 px-3 py-1 text-xs font-semibold text-gold-300">
            <Sparkles className="h-3.5 w-3.5" />
            AI-Powered Bakery Management
          </span>
        </div>

        <div className="relative z-10 my-10 flex flex-col items-center text-center">
          <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-3xl overflow-hidden border-2 border-gold-400/70 shadow-2xl shadow-black/50 bg-espresso-950">
            <img
              src="/estella-logo.jpg"
              alt="Estella Bakery — Sweet Moments, Always"
              className="w-full h-full object-cover"
            />
          </div>
          <h1 className="mt-7 font-display text-3xl sm:text-4xl font-bold text-gold-300">
            Estella Bakery Command Center
          </h1>
          <p className="mt-3 max-w-md text-sm text-cream-200/80 leading-relaxed">
            Real-time remote monitoring, custom cake orders, recipe costing, smart inventory,
            double-count-free P&amp;L financials, and <strong className="text-gold-300">Stella</strong>—your
            AI business partner.
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-3 gap-3 border-t border-gold-500/20 pt-5 text-center text-xs">
          <div>
            <p className="font-display text-lg font-bold text-gold-300">Cakes</p>
            <p className="text-cream-300/70">Custom &amp; Signature</p>
          </div>
          <div>
            <p className="font-display text-lg font-bold text-gold-300">Cupcakes</p>
            <p className="text-cream-300/70">Gourmet Swirls</p>
          </div>
          <div>
            <p className="font-display text-lg font-bold text-gold-300">Cookies</p>
            <p className="text-cream-300/70">Artisan Baked</p>
          </div>
        </div>
      </div>

      {/* Right Sign-in Form */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-14 lg:px-20">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8">
            <h2 className="font-display text-3xl font-bold text-espresso-900">Welcome Back</h2>
            <p className="mt-1.5 text-sm text-espresso-600">
              Sign in to manage daily bakery operations or monitor Estella Bakery remotely.
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="estella-label">Work Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-espresso-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="estella-input pl-10"
                  placeholder="owner@estellabakery.com"
                />
              </div>
            </div>

            <div>
              <label className="estella-label">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-espresso-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="estella-input pl-10"
                  placeholder="••••••••"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="estella-btn-gold w-full py-3 text-sm mt-2"
            >
              {loading ? "Signing in..." : "Sign In to Estella Bakery"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          {/* Quick Role Switcher for Testing RBAC */}
          <div className="mt-8 rounded-2xl border border-cream-300 bg-white p-4 shadow-soft">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-espresso-700 mb-3">
              <ShieldCheck className="h-4 w-4 text-gold-600" />
              Quick Demo Role Access
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                  }}
                  className={`w-full text-left rounded-xl border px-3.5 py-2.5 transition ${
                    email === acc.email
                      ? "border-gold-500 bg-gold-50/70"
                      : "border-cream-200 hover:bg-cream-100"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-espresso-900">
                      {acc.role} — {acc.name}
                    </span>
                    <span className="text-[11px] font-mono text-gold-700">{acc.email}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-espresso-500">{acc.desc}</p>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
