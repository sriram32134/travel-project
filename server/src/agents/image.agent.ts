import { imageTool } from "../tools/image.tool.js";
import { redis } from "../config/redis.js";
import { isValidImage } from "../lib/image-url.js";

export { isValidImage };

import { imageResultSchema } from "../schemas/image.schema.js";

import type { ImageData } from "../schemas/image.schema.js";
import type { TripInput } from "../schemas/trip.schema.js";
import type { BudgetData } from "../schemas/budget.schema.js";

const IMAGE_CACHE_TTL_SECONDS = 86_400; // 24 hours
const WIKI_TIMEOUT_MS = 4_000;
const CONCURRENCY = 5;

const STOP_WORDS = new Set([
  "the",
  "of",
  "in",
  "at",
  "to",
  "and",
  "for",
  "on",
  "near",
  "by",
  "a",
  "an",
  "visit",
  "explore",
  "tour",
  "walk",
  "trip",
  "local",
]);

// Normalize place names
const normalize = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, "-");

function tokenizeKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

type ScoredCandidate = {
  url: string;
  score: number;
};

function scoreImageCandidate(params: {
  url: string;
  title?: string | null;
  description?: string | null;
  placeName: string;
  destination: string;
}): number {
  const haystack = `${params.title ?? ""} ${params.description ?? ""} ${params.url}`.toLowerCase();
  const placeTokens = tokenizeKeywords(params.placeName);
  const destTokens = tokenizeKeywords(params.destination);

  let score = 0;

  for (const tok of placeTokens) {
    if (haystack.includes(tok)) score += 4;
  }
  for (const tok of destTokens) {
    if (haystack.includes(tok)) score += 1;
  }

  // Prefer reliable photography CDNs
  if (
    /wikimedia\.org|scene7\.com|tripadvisor\.com|holidify\.com|tourmyindia\.com|unsplash\.com/i.test(
      params.url
    )
  ) {
    score += 2;
  }

  // Penalize non-scenic diagrams, maps, portraits, or UI graphics
  if (
    /\b(map of|flag of|coat of arms|emblem|seal of|diagram|infographic|portrait|headshot|logo|icon|chart)\b/i.test(
      haystack
    )
  ) {
    score -= 6;
  }

  return score;
}

/**
 * Builds a descriptive search query for any place, enriching generic names
 * (like "Local Restaurant" or "Airport") with destination and activity context.
 */
function buildPlaceImageQuery(
  placeName: string,
  destination: string,
  description?: string
): string {
  const cleanPlace = placeName.trim();
  const lower = cleanPlace.toLowerCase();

  if (/\b(local restaurant|restaurant|lunch|dinner|breakfast|brunch)\b/i.test(lower)) {
    return `${destination} traditional food restaurant dining`;
  }
  if (/\b(beachside cafe|cafe|shack)\b/i.test(lower)) {
    return `${destination} beach shack cafe dining`;
  }
  if (/\b(check[- ]?in|check[- ]?out|hotel|resort)\b/i.test(lower) && lower.length < 24) {
    return `${destination} boutique hotel resort stay`;
  }
  if (/\bairport\b/i.test(lower)) {
    return `${cleanPlace} terminal ${destination}`;
  }
  if (
    normalize(cleanPlace) === normalize(destination) &&
    description &&
    description.trim().length > 0
  ) {
    return `${destination} ${description.slice(0, 60)} travel`;
  }

  return `${cleanPlace} ${destination}`;
}

/**
 * Queries Wikipedia's search + pageimages API for real landmark/place photos,
 * keeping only pages whose title matches the place keywords.
 */
async function fetchWikipediaCandidates(
  placeName: string,
  destination: string
): Promise<ScoredCandidate[]> {
  try {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `${placeName} ${destination}`);
    url.searchParams.set("gsrlimit", "5");
    url.searchParams.set("prop", "pageimages");
    url.searchParams.set("piprop", "thumbnail");
    url.searchParams.set("pithumbsize", "900");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "TrippAI/1.0 (itinerary-images)",
      },
      signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          { index?: number; title?: string; thumbnail?: { source?: string } }
        >;
      };
    };

    const placeTokens = tokenizeKeywords(placeName);
    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );

    const out: ScoredCandidate[] = [];
    for (const page of pages) {
      const thumb = page.thumbnail?.source;
      const title = page.title ?? "";
      if (!isValidImage(thumb)) continue;

      // Require Wikipedia article title to share at least one keyword with placeName
      const lowerTitle = title.toLowerCase();
      const matchesPlace =
        placeTokens.length === 0 ||
        placeTokens.some((t) => lowerTitle.includes(t));
      if (!matchesPlace) continue;

      out.push({
        url: thumb,
        score: scoreImageCandidate({
          url: thumb,
          title,
          placeName,
          destination,
        }),
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Queries Wikimedia Commons for real location photography when needed.
 */
async function fetchWikimediaCommonsCandidates(
  placeName: string,
  destination: string
): Promise<ScoredCandidate[]> {
  try {
    const url = new URL("https://commons.wikimedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `${placeName} ${destination} filetype:bitmap`);
    url.searchParams.set("gsrnamespace", "6");
    url.searchParams.set("gsrlimit", "5");
    url.searchParams.set("prop", "imageinfo");
    url.searchParams.set("iiprop", "url");
    url.searchParams.set("iiurlwidth", "900");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "TrippAI/1.0 (itinerary-images)",
      },
      signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      query?: {
        pages?: Record<
          string,
          {
            index?: number;
            title?: string;
            imageinfo?: Array<{ thumburl?: string; url?: string }>;
          }
        >;
      };
    };

    const pages = Object.values(data.query?.pages ?? {}).sort(
      (a, b) => (a.index ?? 99) - (b.index ?? 99)
    );
    const out: ScoredCandidate[] = [];
    for (const p of pages) {
      const img = p.imageinfo?.[0]?.thumburl ?? p.imageinfo?.[0]?.url;
      if (!isValidImage(img)) continue;
      out.push({
        url: img,
        score: scoreImageCandidate({
          url: img,
          title: p.title,
          placeName,
          destination,
        }),
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Fetches candidate image URLs for a place from cache or Tavily + Wikipedia/Commons,
 * ranked by relevance to the specific place name and destination.
 */
async function getPlaceCandidateImages(
  placeName: string,
  destination: string,
  description?: string
): Promise<string[]> {
  const query = buildPlaceImageQuery(placeName, destination, description);
  const key = `image:v3:${normalize(destination)}:${normalize(query)}`;

  try {
    const cached = await redis.get(key).catch(() => null);
    if (cached) {
      const parsed = JSON.parse(cached) as unknown;
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(isValidImage);
        if (valid.length > 0) {
          return valid;
        }
      }
    }
  } catch {
    // Ignore malformed cache entries
  }

  const candidateMap = new Map<string, number>();
  const addScored = (url: unknown, score: number) => {
    if (!isValidImage(url)) return;
    const prev = candidateMap.get(url);
    if (prev === undefined || score > prev) {
      candidateMap.set(url, score);
    }
  };

  // 1. Primary: Tavily web image search with description relevance scoring
  try {
    const response = await imageTool.invoke({ query });
    for (const image of response.images ?? []) {
      const url = typeof image === "string" ? image : image?.url;
      const title = typeof image === "string" ? null : (image as { title?: string })?.title;
      const desc =
        typeof image === "string"
          ? null
          : (image as { description?: string })?.description;
      if (!isValidImage(url)) continue;
      addScored(
        url,
        scoreImageCandidate({
          url,
          title,
          description: desc,
          placeName,
          destination,
        })
      );
    }
  } catch (error) {
    console.warn("Tavily image search failed:", placeName, error);
  }

  // 2. Supplement with Wikipedia exact-title-matched photos for named landmarks
  const wikiResults = await fetchWikipediaCandidates(placeName, destination);
  for (const item of wikiResults) {
    addScored(item.url, item.score + 1);
  }

  // 3. Fallback to Wikimedia Commons if pool is small
  if (candidateMap.size < 2) {
    const commonsResults = await fetchWikimediaCommonsCandidates(
      placeName,
      destination
    );
    for (const item of commonsResults) {
      addScored(item.url, item.score);
    }
  }

  const ranked = Array.from(candidateMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([url]) => url);

  if (ranked.length > 0) {
    await redis
      .set(key, JSON.stringify(ranked), "EX", IMAGE_CACHE_TTL_SECONDS)
      .catch(() => console.warn("Image cache unavailable"));
  }

  return ranked;
}

/**
 * Picks the highest-ranked candidate URL not already used by another card in this trip.
 */
function pickUnusedUrl(candidates: string[], usedUrls: Set<string>): string {
  const unused = candidates.find((url) => !usedUrls.has(url));
  if (unused) {
    usedUrls.add(unused);
    return unused;
  }
  return "";
}

// Main Image Agent
export const imageAgent = async (
  input: TripInput,
  budgetData: BudgetData
): Promise<ImageData> => {
  console.log("Generating unique trip images for all places");

  const usedUrls = new Set<string>();

  // 1. Fetch destination cover image
  const coverCandidates = await getPlaceCandidateImages(
    input.destination,
    input.destination,
    `${input.destination} scenic tourism landmark`
  );
  let coverImage = pickUnusedUrl(coverCandidates, usedUrls);

  // 2. Collect every activity slot across all days so no place falls back to a duplicate cover image
  type ActivitySlot = {
    dayIndex: number;
    activityIndex: number;
    placeName: string;
    description: string;
  };

  const slots: ActivitySlot[] = [];
  budgetData.itinerary.forEach((day, dayIndex) => {
    day.activities.forEach((activity, activityIndex) => {
      slots.push({
        dayIndex,
        activityIndex,
        placeName: activity.placeName,
        description: activity.description,
      });
    });
  });

  // Fetch candidate pools grouped by unique query in bounded concurrent batches
  const queryPoolMap = new Map<string, string[]>();
  const uniqueQueries = new Map<string, ActivitySlot>();
  for (const slot of slots) {
    const q = buildPlaceImageQuery(
      slot.placeName,
      input.destination,
      slot.description
    );
    if (!uniqueQueries.has(q)) {
      uniqueQueries.set(q, slot);
    }
  }

  const queryEntries = Array.from(uniqueQueries.entries());
  for (let i = 0; i < queryEntries.length; i += CONCURRENCY) {
    const batch = queryEntries.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map(async ([q, sampleSlot]) => {
        const candidates = await getPlaceCandidateImages(
          sampleSlot.placeName,
          input.destination,
          sampleSlot.description
        );
        return [q, candidates] as const;
      })
    );
    for (const [q, candidates] of results) {
      queryPoolMap.set(q, candidates);
    }
  }

  // 3. Assign a unique unused real image to EVERY activity slot
  const assignedImages = new Map<string, string>();
  for (const slot of slots) {
    const slotKey = `${slot.dayIndex}:${slot.activityIndex}`;
    const q = buildPlaceImageQuery(
      slot.placeName,
      input.destination,
      slot.description
    );
    const pool = queryPoolMap.get(q) ?? [];
    let chosen = pickUnusedUrl(pool, usedUrls);

    // If all candidates for that query were already used (e.g., repeated airport/place),
    // fetch Wikimedia Commons alternatives for variety before reusing from the place's own pool.
    if (!chosen) {
      const extraCandidates = await fetchWikimediaCommonsCandidates(
        slot.placeName,
        input.destination
      );
      chosen = pickUnusedUrl(
        extraCandidates.map((c) => c.url),
        usedUrls
      );
    }

    if (!chosen && pool.length > 0) {
      chosen = pool[slot.dayIndex % pool.length] ?? "";
    }

    assignedImages.set(slotKey, chosen);
  }

  // Fallback for coverImage if initial destination lookup failed
  if (!coverImage) {
    coverImage =
      Array.from(assignedImages.values()).find((url) => Boolean(url)) ?? "";
  }

  // 4. Attach resolved images to itinerary
  const itinerary = budgetData.itinerary.map((day, dayIndex) => ({
    ...day,
    activities: day.activities.map((activity, activityIndex) => {
      const slotKey = `${dayIndex}:${activityIndex}`;
      return {
        ...activity,
        imageUrl: assignedImages.get(slotKey) || coverImage,
      };
    }),
  }));

  console.log(
    `Trip images generated successfully (${usedUrls.size} unique images)`
  );

  // 5. Validate final response
  return imageResultSchema.parse({
    ...budgetData,
    coverImage,
    itinerary,
  });
};
