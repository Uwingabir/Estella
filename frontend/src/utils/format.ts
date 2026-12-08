export function formatCurrency(amount: number | undefined | null, symbol = "FRW "): string {
  const n = Number(amount || 0);
  const sign = n < 0 ? "-" : "";
  const isFrw = symbol.toUpperCase().includes("FRW") || symbol.toUpperCase().includes("RWF");
  if (isFrw) {
    return `${sign}${symbol.trim()} ${Math.round(Math.abs(n)).toLocaleString("en-US")}`;
  }
  return `${sign}${symbol}${Math.abs(n).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatAxisCurrency(value: number, symbol = "FRW "): string {
  const abs = Math.abs(value);
  const prefix = symbol.trim() === "FRW" ? "FRW " : symbol;
  if (abs >= 1_000_000) return `${prefix}${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${prefix}${Math.round(value / 1_000)}k`;
  return `${prefix}${value}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : iso + "Z");
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatPaymentMethod(method: string): string {
  const map: Record<string, string> = {
    cash: "Cash",
    mobile_money: "Mobile Money",
    bank_transfer: "Bank Transfer",
    card: "Card",
    other: "Other",
  };
  return map[method] || method;
}
