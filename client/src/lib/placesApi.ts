import api from "./axios";
import type { PlacesSearchResponse } from "@/types/places";

// Lightweight in-session cache to prevent redundant calls for repeated searches
const sessionCache = new Map<string, PlacesSearchResponse>();

function makeCacheKey(
  q: string,
  offset: number,
  limit: number,
  stateFilter?: string
): string {
  return `${q.trim().toLowerCase()}::${offset}::${limit}::${(stateFilter ?? "").trim().toLowerCase()}`;
}

export async function searchDestinations(
  params: { q: string; offset?: number; limit?: number; stateFilter?: string },
  signal?: AbortSignal
): Promise<PlacesSearchResponse> {
  const q = params.q.trim();
  const offset = params.offset ?? 0;
  const limit = params.limit ?? 12;
  const stateFilter = params.stateFilter?.trim() || undefined;
  const key = makeCacheKey(q, offset, limit, stateFilter);

  const cached = sessionCache.get(key);
  if (cached) {
    return cached;
  }

  const { data } = await api.get<PlacesSearchResponse>("/api/places/search", {
    params: { q, offset, limit, ...(stateFilter ? { stateFilter } : {}) },
    signal,
  });

  if (sessionCache.size > 50) {
    const firstKey = sessionCache.keys().next().value;
    if (firstKey) sessionCache.delete(firstKey);
  }
  sessionCache.set(key, data);

  return data;
}
