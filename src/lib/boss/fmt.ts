import { format, formatDistanceToNow, isToday, isTomorrow, isValid, parseISO } from "date-fns";

export const uid = () => crypto.randomUUID().slice(0, 12);
export const nowIso = () => new Date().toISOString();
export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

export function money(amount: number, currency: string, compact = false) {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: compact ? 1 : 2,
    minimumFractionDigits: 0,
    ...(compact ? { notation: "compact" as const } : {}),
  }).format(amount);
}

export function ago(iso: string) {
  const d = parseISO(iso);
  return isValid(d) ? formatDistanceToNow(d, { addSuffix: true }) : "";
}

export function day(iso: string) {
  const d = parseISO(iso);
  if (!isValid(d)) return "No date";
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  return format(d, "d MMM yyyy");
}

export function dayTime(iso: string) {
  const d = parseISO(iso);
  return isValid(d) ? `${day(iso)}, ${format(d, "h:mm a")}` : "No date";
}

/** The form a date-and-time field expects, in the Boss's own time. */
export const forInput = (iso: string) => format(parseISO(iso), "yyyy-MM-dd'T'HH:mm");
