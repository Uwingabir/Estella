import React, { useEffect, useState, useRef } from "react";
import { Sparkles, Send, CheckCircle2, XCircle, Loader2, Database, ShieldCheck, Mic } from "lucide-react";
import { apiFetch } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { formatCurrency } from "../utils/format";
import type { AIMessage } from "../types";
import { Badge } from "../components/common/Badge";

const STARTERS = [
  "Give me a full business performance summary for Estella Bakery",
  "Which cakes, cupcakes, or cookies are our best sellers and which are declining?",
  "Which ingredients do we need to restock and how much will it cost?",
  "Forecast our sales for the next 7 days",
  "Did you spot any unusual expenses recently?",
  "Show pending custom orders and outstanding customer balances",
  "Record an electricity expense of 85,000 FRW paid via mobile money",
];

export const AiAssistantPage: React.FC = () => {
  const { includeSample, currencySymbol, user } = useAuth();
  const [status, setStatus] = useState<any>(null);
  const [convId, setConvId] = useState<number | null>(null);
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 0,
      sender: "assistant",
      content:
        "Welcome back! I'm **Stella**, your dedicated Estella Bakery AI Business Partner. I connect directly to your live database—so every sales total, profit margin, ingredient balance, and forecast I share is 100% real and verified.\n\nHow can I help you grow Estella Bakery today?",
      tools_used: ["live_database_verified"],
      data_snapshot: {},
      pending_action: null,
      created_at: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apiFetch(`/api/ai/status?include_sample=${includeSample}`).then(setStatus).catch(console.error);
  }, [includeSample]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    setSending(true);
    setMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        sender: "user",
        content: msg,
        tools_used: [],
        data_snapshot: {},
        pending_action: null,
        created_at: new Date().toISOString(),
      },
    ]);
    try {
      const res = await apiFetch("/api/ai/chat", {
        method: "POST",
        body: JSON.stringify({ message: msg, conversation_id: convId, include_sample: includeSample }),
      });
      setConvId(res.conversation_id);
      setMessages((prev) => [...prev, res.assistant_message]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: "assistant",
          content: `I couldn't complete that request: ${err.message}`,
          tools_used: [],
          data_snapshot: {},
          pending_action: null,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const resolveAction = async (actionId: number, mode: "confirm" | "cancel") => {
    try {
      const res = await apiFetch(`/api/ai/actions/${actionId}/${mode}`, { method: "POST" });
      setMessages((prev) =>
        prev.map((m) => (m.pending_action?.id === actionId ? { ...m, pending_action: res.action } : m))
      );
      apiFetch(`/api/ai/status?include_sample=${includeSample}`).then(setStatus).catch(() => {});
    } catch (err: any) {
      alert(err.message);
    }
  };

  const qi = status?.quick_insights || {};

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 h-[calc(100vh-11rem)] min-h-[620px]">
      {/* Left: Stella Persona & Live Grounded Context Sidebar */}
      <div className="space-y-4 overflow-y-auto pr-1">
        <div className="rounded-2xl bg-gradient-to-br from-espresso-950 via-espresso-900 to-espresso-800 p-6 text-cream-100 border border-gold-500/30 shadow-soft">
          <div className="flex items-center gap-3.5">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-gold-300 via-gold-400 to-gold-600 text-espresso-950 font-display text-2xl font-bold shadow-gold">
              S
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-gold-300 flex items-center gap-2">
                Stella <Sparkles className="h-4 w-4 text-gold-400" />
              </h1>
              <p className="text-xs text-gold-200/80">Virtual Bakery Business Partner</p>
            </div>
          </div>
          <p className="mt-4 text-xs text-cream-200/85 leading-relaxed">
            Warm, insightful, and strictly data-driven. Stella queries Estella Bakery&apos;s live
            PostgreSQL/SQLite tables and Scikit-learn models—she never fabricates numbers and always
            asks your confirmation before recording any expense, order, or restock.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">
              <Database className="h-3 w-3" /> Live DB Grounded
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-gold-500/20 border border-gold-400/30 px-2.5 py-1 text-[10px] font-semibold text-gold-200">
              <ShieldCheck className="h-3 w-3" /> Permission Checked ({user?.role})
            </span>
          </div>
        </div>

        {/* Live Pulse Metrics Stella Monitors */}
        <div className="estella-card p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-espresso-900">Live Signals Monitored</h3>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-cream-100 p-3">
              <span className="text-[10px] uppercase text-espresso-500 block">Today&apos;s Sales</span>
              <strong className="text-sm text-espresso-900 tabular-nums">{formatCurrency(qi.daily_sales, currencySymbol)}</strong>
            </div>
            <div className="rounded-xl bg-cream-100 p-3">
              <span className="text-[10px] uppercase text-espresso-500 block">30d Net Profit</span>
              <strong className="text-sm text-emerald-700 tabular-nums">{formatCurrency(qi.monthly_net_profit, currencySymbol)}</strong>
            </div>
            <div className="rounded-xl bg-cream-100 p-3">
              <span className="text-[10px] uppercase text-espresso-500 block">7d Forecast</span>
              <strong className="text-sm text-gold-700 tabular-nums">{formatCurrency(qi.forecast_7d_total, currencySymbol)}</strong>
            </div>
            <div className="rounded-xl bg-cream-100 p-3">
              <span className="text-[10px] uppercase text-espresso-500 block">Urgent Restocks</span>
              <strong className={`text-sm tabular-nums ${qi.low_stock_critical > 0 ? "text-rose-600" : "text-emerald-700"}`}>
                {qi.low_stock_critical || 0} items
              </strong>
            </div>
          </div>
        </div>

        {/* Suggested Prompts */}
        <div className="estella-card p-5">
          <h3 className="font-display text-sm font-bold text-espresso-900 mb-2.5">Ask Stella</h3>
          <div className="space-y-1.5">
            {STARTERS.map((q) => (
              <button
                key={q}
                onClick={() => sendMessage(q)}
                className="w-full text-left rounded-xl border border-cream-300 bg-cream-50/70 px-3 py-2 text-xs text-espresso-800 hover:border-gold-400 hover:bg-gold-50 transition"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Interactive Chat Workspace */}
      <div className="estella-card lg:col-span-2 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-cream-200 bg-cream-50 px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-bold text-espresso-900">Conversation with Stella</h2>
            <p className="text-[11px] text-espresso-500">
              Engine: <span className="font-semibold text-gold-700">{status?.llm_mode || "live-db-analytics"}</span> · Text chat active (Voice coming soon)
            </p>
          </div>
          <Badge tone="gold">Zero-Hallucination Mode</Badge>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-cream-50/40">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.sender === "user"
                    ? "bg-espresso-900 text-gold-100 rounded-br-sm"
                    : "bg-white border border-cream-300 text-espresso-900 shadow-sm rounded-bl-sm"
                }`}
              >
                {m.content.split("**").map((seg, idx) =>
                  idx % 2 === 1 ? (
                    <strong key={idx} className="font-semibold">
                      {seg}
                    </strong>
                  ) : (
                    <span key={idx}>{seg}</span>
                  )
                )}

                {m.pending_action && (
                  <div className="mt-4 rounded-xl border-2 border-gold-400 bg-gold-50 p-4 text-xs text-espresso-900">
                    <p className="font-bold uppercase tracking-wider text-gold-700">
                      Action Confirmation Required
                    </p>
                    <p className="mt-1 font-semibold text-sm">{m.pending_action.summary}</p>
                    {m.pending_action.status === "pending" ? (
                      <div className="mt-3 flex gap-2">
                        <button
                          onClick={() => resolveAction(m.pending_action!.id, "confirm")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Confirm &amp; Execute
                        </button>
                        <button
                          onClick={() => resolveAction(m.pending_action!.id, "cancel")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-cream-400 bg-white px-4 py-2 text-xs font-semibold text-espresso-800 hover:bg-cream-200"
                        >
                          <XCircle className="h-4 w-4" /> Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 font-semibold text-emerald-700">
                        {m.pending_action.status.toUpperCase()}: {m.pending_action.result_summary}
                      </p>
                    )}
                  </div>
                )}
              </div>
              {m.tools_used && m.tools_used.length > 0 && (
                <span className="mt-1 text-[10px] text-espresso-500">
                  Verified via: {m.tools_used.join(" · ")}
                </span>
              )}
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-espresso-500">
              <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
              Stella is querying Estella Bakery&apos;s live records...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2.5 border-t border-cream-300 bg-white p-4"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Stella about sales, profits, restocking, or type 'Record an electricity expense of 85,000 FRW'..."
            className="estella-input"
          />
          <button
            type="button"
            disabled
            title="Voice interaction coming in a future release"
            className="rounded-xl border border-cream-300 p-2.5 text-espresso-400 cursor-not-allowed"
          >
            <Mic className="h-4 w-4" />
          </button>
          <button type="submit" disabled={sending || !input.trim()} className="estella-btn-gold px-5">
            <Send className="h-4 w-4" /> Send
          </button>
        </form>
      </div>
    </div>
  );
};
