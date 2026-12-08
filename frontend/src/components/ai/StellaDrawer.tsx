import React, { useState, useRef, useEffect } from "react";
import { X, Send, Sparkles, CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { apiFetch } from "../../api/client";
import { useAuth } from "../../context/AuthContext";
import type { AIMessage } from "../../types";

interface StellaDrawerProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_PROMPTS = [
  "How is Estella Bakery performing today and this month?",
  "Which ingredients should we restock soon?",
  "What are our best-selling and declining products?",
  "Forecast sales for the next 7 days",
  "Any unusual expenses lately?",
];

export const StellaDrawer: React.FC<StellaDrawerProps> = ({ open, onClose }) => {
  const { includeSample } = useAuth();
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 0,
      sender: "assistant",
      content:
        "Hello! I'm **Stella**, your Estella Bakery AI Business Partner. Every figure I share comes straight from your live database—never guessed. Ask me about profits, best-selling cakes, restocking, forecasts, or ask me to draft an expense or order!",
      tools_used: [],
      data_snapshot: {},
      pending_action: null,
      created_at: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [convId, setConvId] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  if (!open) return null;

  const sendMessage = async (text?: string) => {
    const msg = (text ?? input).trim();
    if (!msg || sending) return;
    setInput("");
    setSending(true);
    const tempId = Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: tempId,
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
          content: `I ran into an issue checking the database: ${err.message}`,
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

  const handleAction = async (actionId: number, mode: "confirm" | "cancel") => {
    try {
      const res = await apiFetch(`/api/ai/actions/${actionId}/${mode}`, { method: "POST" });
      setMessages((prev) =>
        prev.map((m) =>
          m.pending_action?.id === actionId ? { ...m, pending_action: res.action } : m
        )
      );
    } catch (err: any) {
      alert(err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-espresso-950/50 backdrop-blur-xs no-print">
      <div className="flex h-full w-full max-w-md flex-col bg-cream-50 shadow-2xl border-l border-gold-400/40">
        {/* Header */}
        <div className="flex items-center justify-between bg-gradient-to-r from-espresso-950 to-espresso-800 px-5 py-4 text-cream-100">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-gold-300 to-gold-500 text-espresso-950 font-display font-bold shadow-gold">
              S
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-gold-300 flex items-center gap-1.5">
                Stella <Sparkles className="h-3.5 w-3.5 text-gold-400" />
              </h3>
              <p className="text-[11px] text-gold-200/80">Estella AI Virtual Business Partner</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gold-200 hover:bg-espresso-700">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.sender === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap ${
                  m.sender === "user"
                    ? "bg-espresso-900 text-gold-100 rounded-br-sm"
                    : "bg-white border border-cream-300 text-espresso-900 shadow-sm rounded-bl-sm"
                }`}
              >
                {m.content.split("**").map((part, idx) =>
                  idx % 2 === 1 ? (
                    <strong key={idx} className="font-semibold">
                      {part}
                    </strong>
                  ) : (
                    <span key={idx}>{part}</span>
                  )
                )}

                {m.pending_action && (
                  <div className="mt-3 rounded-xl border border-gold-300 bg-gold-50/90 p-3 text-espresso-900">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gold-700">
                      Confirmation Required
                    </p>
                    <p className="mt-1 text-xs font-medium">{m.pending_action.summary}</p>
                    {m.pending_action.status === "pending" ? (
                      <div className="mt-2.5 flex gap-2">
                        <button
                          onClick={() => handleAction(m.pending_action!.id, "confirm")}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirm & Execute
                        </button>
                        <button
                          onClick={() => handleAction(m.pending_action!.id, "cancel")}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-cream-400 bg-white px-2.5 py-1.5 text-xs font-semibold text-espresso-700 hover:bg-cream-200"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </button>
                      </div>
                    ) : (
                      <p className="mt-2 text-[11px] font-semibold text-emerald-700">
                        Status: {m.pending_action.status.toUpperCase()} — {m.pending_action.result_summary}
                      </p>
                    )}
                  </div>
                )}
              </div>
              {m.tools_used && m.tools_used.length > 0 && (
                <span className="mt-1 text-[10px] text-espresso-500">
                  Live DB tools: {m.tools_used.join(", ")}
                </span>
              )}
            </div>
          ))}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-espresso-500">
              <Loader2 className="h-4 w-4 animate-spin text-gold-600" />
              Stella is analyzing live bakery records...
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* Quick prompts */}
        <div className="flex gap-1.5 overflow-x-auto px-4 py-2 border-t border-cream-200 bg-cream-100/70">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              onClick={() => sendMessage(q)}
              className="shrink-0 rounded-full border border-gold-300 bg-white px-3 py-1 text-[11px] font-medium text-espresso-800 hover:bg-gold-100 transition"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="flex items-center gap-2 border-t border-cream-300 bg-white p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Stella about sales, margins, restocking..."
            className="estella-input py-2"
          />
          <button type="submit" disabled={sending || !input.trim()} className="estella-btn-gold px-3.5 py-2.5">
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
