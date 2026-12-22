import type { HistoryItem } from "../types/tokenzip";

const STORAGE_KEY = "tokenzip_history_v1";
const MAX_HISTORY_ITEMS = 10;

export function loadHistory(): HistoryItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is HistoryItem =>
          Boolean(item) &&
          typeof item.id === "string" &&
          typeof item.createdAt === "number" &&
          typeof item.format === "string" &&
          typeof item.originalText === "string" &&
          typeof item.compressedText === "string" &&
          Boolean(item.metrics) &&
          typeof item.metrics.tokensBefore === "number" &&
          typeof item.metrics.tokensAfter === "number"
      )
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // Ignore quota errors gracefully
  }
}

export function prependHistoryItem(
  current: HistoryItem[],
  item: HistoryItem
): HistoryItem[] {
  const next = [item, ...current.filter((entry) => entry.id !== item.id)].slice(
    0,
    MAX_HISTORY_ITEMS
  );
  saveHistory(next);
  return next;
}

export function updateHistoryItemVerification(
  current: HistoryItem[],
  id: string,
  verification: HistoryItem["verification"]
): HistoryItem[] {
  const next = current.map((item) =>
    item.id === id ? { ...item, verification } : item
  );
  saveHistory(next);
  return next;
}

export function removeHistoryItem(
  current: HistoryItem[],
  id: string
): HistoryItem[] {
  const next = current.filter((item) => item.id !== id);
  saveHistory(next);
  return next;
}

export function clearHistoryStorage(): HistoryItem[] {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}
