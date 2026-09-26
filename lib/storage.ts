import type { CheckResult } from "./types";

const KEY = "itercheck.history";
const MAX_HISTORY = 25;

export function loadHistory(): CheckResult[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as CheckResult[];
  } catch {
    return [];
  }
}

export function saveToHistory(result: CheckResult): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadHistory();
    const updated = [result, ...existing].slice(0, MAX_HISTORY);
    window.localStorage.setItem(KEY, JSON.stringify(updated));
  } catch {
    // localStorage unavailable or quota exceeded; ignore, history is best-effort
  }
}

export function deleteFromHistory(id: string): CheckResult[] {
  const updated = loadHistory().filter((r) => r.id !== id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(updated));
    } catch {
      // ignore
    }
  }
  return updated;
}
