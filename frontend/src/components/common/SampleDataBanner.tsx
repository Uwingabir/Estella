import React, { useState } from "react";
import { Sparkles, Trash2, Eye, EyeOff } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiFetch } from "../../api/client";

export const SampleDataBanner: React.FC = () => {
  const { hasSampleData, includeSample, setIncludeSample, user, refreshProfile } = useAuth();
  const [clearing, setClearing] = useState(false);

  if (!hasSampleData) return null;

  const handleClear = async () => {
    if (
      !window.confirm(
        "Remove all demonstration sample transactions (sales, orders, expenses, logs) so Estella Bakery runs purely on real records? Your product catalog & ingredients will be kept."
      )
    ) {
      return;
    }
    setClearing(true);
    try {
      await apiFetch("/api/auth/clear-sample-data", {
        method: "POST",
        body: JSON.stringify({ include_catalog: false }),
      });
      await refreshProfile();
      window.location.reload();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-300/80 bg-gradient-to-r from-gold-50 via-cream-100 to-gold-50 px-4 py-2.5 text-xs text-espresso-800 shadow-sm no-print">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-gold-400/25 text-gold-700">
          <Sparkles className="h-3.5 w-3.5" />
        </span>
        <div>
          <span className="font-semibold text-espresso-900">Sample Demonstration Data Active:</span>{" "}
          Demo records are tagged with a <span className="rounded bg-gold-200/80 px-1.5 py-0.5 font-semibold text-espresso-900">Demo</span> badge so they are clearly separated from live Estella Bakery entries.
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          onClick={() => setIncludeSample(!includeSample)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-gold-400/60 bg-white px-2.5 py-1 font-semibold text-espresso-800 hover:bg-gold-100 transition"
        >
          {includeSample ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {includeSample ? "Show Real Records Only" : "Show Demo + Real"}
        </button>
        {user?.role === "owner" && (
          <button
            onClick={handleClear}
            disabled={clearing}
            className="inline-flex items-center gap-1.5 rounded-lg bg-espresso-900 px-2.5 py-1 font-semibold text-gold-200 hover:bg-espresso-800 transition disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {clearing ? "Clearing..." : "Clear Demo Data"}
          </button>
        )}
      </div>
    </div>
  );
};
