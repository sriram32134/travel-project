import { fetchJson, TravelProviderError } from "../../lib/http.js";
import { isValidImage } from "../../lib/image-url.js";
import { imageTool } from "../../tools/image.tool.js";
import {
  placesSearchResponseSchema,
  type DiscoveredPlace,
  type PlacesSearchQuery,
  type PlacesSearchResponse,
} from "../../schemas/places.schema.js";

const GEOAPIFY_GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places";
const WIKIPEDIA_SUMMARY_URL = "https://en.wikipedia.org/api/rest_v1/page/summary/";

const CACHE_TTL_SECONDS = 21_600; // 6 hours
const GEOAPIFY_TIMEOUT_MS = 12_000;
const WIKI_TIMEOUT_MS = 3_500;
const MAX_IMAGE_ENRICH = 18;

const TOURIST_CATEGORIES = [
  "tourism",
  "heritage",
  "entertainment.museum",
  "entertainment.culture",
  "natural",
  "leisure.park",
  "leisure.picnic",
  "religion",
  "beach",
  "building.historic",
  "commercial.marketplace",
].join(",");

const STATE_ALIASES: Record<string, string[]> = {
  odisha: ["orissa"],
  orissa: ["odisha"],
  uttarakhand: ["uttaranchal"],
  uttaranchal: ["uttarakhand"],
  "jammu and kashmir": ["jammu & kashmir", "j&k"],
  "jammu & kashmir": ["jammu and kashmir", "j&k"],
  delhi: ["nct of delhi", "new delhi"],
  "nct of delhi": ["delhi", "new delhi"],
  puducherry: ["pondicherry"],
  pondicherry: ["puducherry"],
  "andaman and nicobar islands": ["andaman & nicobar islands", "andaman and nicobar"],
  "andaman & nicobar islands": ["andaman and nicobar islands", "andaman and nicobar"],
  "dadra and nagar haveli and daman and diu": ["dadra and nagar haveli", "daman and diu"],
  telangana: ["telengana"],
};

export function stateMatchesFilter(
  candidateState: string | null | undefined,
  stateFilter: string | undefined
): boolean {
  if (!stateFilter) return true;
  if (!candidateState) return false;
  const normCandidate = normalizePlaceKey(candidateState);
  const normFilter = normalizePlaceKey(stateFilter);
  if (!normCandidate || !normFilter) return false;
  if (normCandidate === normFilter || normCandidate.includes(normFilter) || normFilter.includes(normCandidate)) {
    return true;
  }
  const aliases = STATE_ALIASES[normFilter] ?? [];
  return aliases.some((alias) => {
    const normAlias = normalizePlaceKey(alias);
    return normCandidate === normAlias || normCandidate.includes(normAlias);
  });
}

const CITY_RESULT_TYPES = new Set([
  "city",
  "municipality",
  "town",
  "county",
  "state",
]);

interface GeoapifyGeocodeResult {
  place_id?: string;
  name?: string;
  formatted?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  country?: string;
  country_code?: string;
  result_type?: string;
  category?: string;
  lat?: number;
  lon?: number;
  bbox?: {
    lon1: number;
    lat1: number;
    lon2: number;
    lat2: number;
  };
  rank?: {
    confidence?: number;
    importance?: number;
    popularity?: number;
  };
}

interface GeoapifyPlaceFeature {
  properties?: {
    place_id?: string;
    name?: string;
    formatted?: string;
    city?: string;
    county?: string;
    state_district?: string;
    state?: string;
    country?: string;
    country_code?: string;
    categories?: string[];
    lat?: number;
    lon?: number;
  };
  geometry?: {
    coordinates?: [number, number];
  };
}

export interface PlacesDependencies {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  enableImageLookup?: boolean;
  cacheGet?: (key: string) => Promise<string | null>;
  cacheSet?: (key: string, value: string, ttlSeconds: number) => Promise<void>;
}

export function normalizePlaceKey(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function resolveCity(item: {
  city?: string;
  state_district?: string;
  county?: string;
  result_type?: string;
  name?: string;
}): string | null {
  if (item.result_type && CITY_RESULT_TYPES.has(item.result_type)) {
    return cleanString(item.city ?? item.name ?? item.state_district ?? item.county);
  }
  return cleanString(item.city ?? item.state_district ?? item.county);
}

function formatCategory(categories?: string[]): string | null {
  if (!categories || categories.length === 0) return null;
  const preferred =
    categories.find((c) => c.startsWith("tourism.")) ??
    categories.find((c) => c.startsWith("heritage")) ??
    categories.find((c) => c.startsWith("entertainment.museum")) ??
    categories.find((c) => c.startsWith("beach")) ??
    categories.find((c) => c.startsWith("natural")) ??
    categories.find((c) => c.startsWith("leisure.park")) ??
    categories.find((c) => c.startsWith("religion")) ??
    categories[0];
  if (!preferred) return null;
  const part = preferred.split(".").pop() ?? preferred;
  return part
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Fetches a verified landmark thumbnail from Wikipedia REST API (no key required).
 * Returns null on miss/timeout — never fabricates image URLs.
 */
async function fetchWikipediaThumbnail(
  title: string,
  fetchImpl: typeof fetch
): Promise<string | null> {
  try {
    const encoded = encodeURIComponent(title.trim().replace(/\s+/g, "_"));
    const res = await fetchImpl(`${WIKIPEDIA_SUMMARY_URL}${encoded}`, {
      headers: {
        Accept: "application/json",
        "User-Agent": "TrippAI/1.0 (destination-discovery)",
      },
      signal: AbortSignal.timeout(WIKI_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      type?: string;
      thumbnail?: { source?: string };
    };
    if (data.type === "disambiguation") return null;
    const src = data.thumbnail?.source;
    return typeof src === "string" && src.startsWith("https://") ? src : null;
  } catch {
    return null;
  }
}

async function fetchWikipediaSearchThumb(
  placeName: string,
  context: string,
  fetchImpl: typeof fetch
): Promise<string[]> {
  try {
    const url = new URL("https://en.wikipedia.org/w/api.php");
    url.searchParams.set("action", "query");
    url.searchParams.set("generator", "search");
    url.searchParams.set("gsrsearch", `${placeName} ${context}`.trim());
    url.searchParams.set("gsrlimit", "4");
    url.searchParams.set("prop", "pageimages");
    url.searchParams.set("piprop", "thumbnail");
    url.searchParams.set("pithumbsize", "800");
    url.searchParams.set("format", "json");
    url.searchParams.set("origin", "*");

    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "TrippAI/1.0 (destination-discovery)",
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

    const keywords = normalizePlaceKey(placeName)
      .split(" ")
      .filter((w) => w.length >= 3);
    return Object.values(data.query?.pages ?? {})
      .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
      .filter((p) => {
        const t = (p.title ?? "").toLowerCase();
        return (
          keywords.length === 0 || keywords.some((k) => t.includes(k))
        );
      })
      .map((p) => p.thumbnail?.source)
      .filter(isValidImage);
  } catch {
    return [];
  }
}

async function fetchTavilyPlaceCandidates(
  placeName: string,
  context: string
): Promise<string[]> {
  try {
    const query = `${placeName} ${context}`.trim();
    const res = await imageTool.invoke({ query });
    const urls: string[] = [];
    for (const img of res.images ?? []) {
      const url = typeof img === "string" ? img : img?.url;
      if (isValidImage(url) && !urls.includes(url)) {
        urls.push(url);
      }
    }
    return urls;
  } catch {
    return [];
  }
}

async function resolvePlaceImage(
  place: DiscoveredPlace,
  fetchImpl: typeof fetch,
  usedUrls: Set<string>
): Promise<string | null> {
  const pickUnused = (candidates: Array<string | null | undefined>): string | null => {
    for (const c of candidates) {
      if (c && isValidImage(c) && !usedUrls.has(c)) {
        usedUrls.add(c);
        return c;
      }
    }
    return null;
  };

  const context = [place.city, place.state, place.country]
    .filter(Boolean)
    .slice(0, 2)
    .join(" ");
  const expandedName = place.name
    .replace(/\bWLS\b/g, "Wildlife Sanctuary")
    .replace(/\bNP\b/g, "National Park")
    .trim();

  // 1 & 2. Check Wikipedia exact summary & keyword search concurrently
  const [exactThumb, wikiCandidates] = await Promise.all([
    fetchWikipediaThumbnail(expandedName, fetchImpl),
    fetchWikipediaSearchThumb(expandedName, context, fetchImpl),
  ]);
  const wikiPicked = pickUnused([exactThumb, ...wikiCandidates]);
  if (wikiPicked) return wikiPicked;

  // 3. Tavily image search (handles regional temples, parks, beaches, and local spots)
  if (process.env.TAVILY_API_KEY) {
    const tavilyCandidates = await fetchTavilyPlaceCandidates(
      expandedName,
      context
    );
    const tavilyPicked = pickUnused(tavilyCandidates);
    if (tavilyPicked) return tavilyPicked;

    // Last-resort broader city/state fallback if obscure place returned 0 photos
    if (place.city || place.state) {
      const areaCandidates = await fetchTavilyPlaceCandidates(
        place.city || place.state || "",
        `${place.category ?? "tourism"} ${place.country ?? ""}`
      );
      const areaPicked = pickUnused(areaCandidates);
      if (areaPicked) return areaPicked;
    }
  }

  return null;
}

async function enrichImages(
  places: DiscoveredPlace[],
  fetchImpl: typeof fetch,
  enabled: boolean,
  usedUrls: Set<string> = new Set()
): Promise<DiscoveredPlace[]> {
  if (!enabled || places.length === 0) return places;

  const targets = places.slice(0, MAX_IMAGE_ENRICH);
  const resolved = new Array<string | null>(targets.length).fill(null);
  const batchSize = 8;

  for (let i = 0; i < targets.length; i += batchSize) {
    const batch = targets.slice(i, i + batchSize);
    const urls = await Promise.all(
      batch.map((place) => resolvePlaceImage(place, fetchImpl, usedUrls))
    );
    urls.forEach((u, idx) => {
      resolved[i + idx] = u;
    });
  }

  return places.map((place, index) => {
    if (index < resolved.length && resolved[index]) {
      return { ...place, imageUrl: resolved[index] };
    }
    return place;
  });
}

async function defaultCacheGet(key: string): Promise<string | null> {
  try {
    const { redis } = await import("../../config/redis.js");
    return await redis.get(key);
  } catch {
    return null;
  }
}

async function defaultCacheSet(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  try {
    const { redis } = await import("../../config/redis.js");
    await redis.set(key, value, "EX", ttlSeconds);
  } catch {
    // Graceful degradation when Redis is unavailable
  }
}

function hasUsableBbox(
  bbox?: GeoapifyGeocodeResult["bbox"],
  maxSpanDeg = 1.5
): bbox is NonNullable<GeoapifyGeocodeResult["bbox"]> {
  if (!bbox) return false;
  const { lon1, lat1, lon2, lat2 } = bbox;
  if (
    !Number.isFinite(lon1) ||
    !Number.isFinite(lat1) ||
    !Number.isFinite(lon2) ||
    !Number.isFinite(lat2)
  ) {
    return false;
  }
  const lonSpan = Math.abs(lon2 - lon1);
  const latSpan = Math.abs(lat2 - lat1);
  // Require a real city/area footprint (not a single building) and cap huge
  // regional prefectures (e.g., Tokyo Prefecture including distant islands).
  return (
    lonSpan >= 0.02 &&
    latSpan >= 0.02 &&
    lonSpan <= maxSpanDeg &&
    latSpan <= maxSpanDeg
  );
}

function scoreGeocodeMatch(item: GeoapifyGeocodeResult): number {
  const importance = typeof item.rank?.importance === "number" ? item.rank.importance : 0;
  const popularity = typeof item.rank?.popularity === "number" ? Math.min(item.rank.popularity, 10) : 0;
  const confidence = typeof item.rank?.confidence === "number" ? item.rank.confidence : 0;
  return importance * 5 + (popularity / 10) * 3 + confidence;
}

function pickBestGeocodeMatch(
  results: GeoapifyGeocodeResult[]
): GeoapifyGeocodeResult | null {
  const valid = results.filter(
    (item) =>
      typeof item.lat === "number" &&
      typeof item.lon === "number" &&
      Number.isFinite(item.lat) &&
      Number.isFinite(item.lon)
  );
  if (valid.length === 0) return null;

  const sorted = [...valid].sort((a, b) => scoreGeocodeMatch(b) - scoreGeocodeMatch(a));
  return sorted[0] ?? null;
}

function isLowImportanceMatch(item: GeoapifyGeocodeResult | null): boolean {
  if (!item) return true;
  const importance = item.rank?.importance ?? 0;
  const popularity = item.rank?.popularity ?? 0;
  return importance < 0.25 && popularity < 4;
}

function mapFeatureToPlace(
  feature: GeoapifyPlaceFeature,
  fallbackCity: string | null,
  fallbackState: string | null,
  fallbackCountry: string | null,
  index: number
): DiscoveredPlace | null {
  const props = feature.properties;
  const name = cleanString(props?.name);
  if (!name) return null;

  const lat =
    typeof props?.lat === "number" && Number.isFinite(props.lat)
      ? props.lat
      : typeof feature.geometry?.coordinates?.[1] === "number"
        ? feature.geometry.coordinates[1]
        : null;
  const lng =
    typeof props?.lon === "number" && Number.isFinite(props.lon)
      ? props.lon
      : typeof feature.geometry?.coordinates?.[0] === "number"
        ? feature.geometry.coordinates[0]
        : null;

  return {
    id: cleanString(props?.place_id) ?? `geoapify_${normalizePlaceKey(name)}_${index}`,
    name,
    city: cleanString(props?.city ?? props?.state_district ?? props?.county) ?? fallbackCity,
    state: cleanString(props?.state) ?? fallbackState,
    country: cleanString(props?.country) ?? fallbackCountry,
    coordinates: { lat, lng },
    category: formatCategory(props?.categories),
    address: cleanString(props?.formatted),
    imageUrl: null,
    source: "geoapify",
  };
}

export async function searchPlaces(
  input: PlacesSearchQuery,
  deps: PlacesDependencies = {}
): Promise<PlacesSearchResponse> {
  const startedAt = Date.now();
  const apiKey = (deps.apiKey ?? process.env.GEOAPIFY_API_KEY)?.trim();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const enableImageLookup = deps.enableImageLookup ?? true;
  const cacheGet = deps.cacheGet ?? defaultCacheGet;
  const cacheSet = deps.cacheSet ?? defaultCacheSet;

  const normalizedQ = normalizePlaceKey(input.q);
  const normalizedState = input.stateFilter ? normalizePlaceKey(input.stateFilter) : "";
  // v6 caches faster parallel Wikipedia/Tavily enrichment with WLS/NP expansion
  const cacheKey = `places:v6:${normalizedQ}:${normalizedState}:${input.offset}:${input.limit}`;

  // 1. Check Redis cache
  const cachedRaw = await cacheGet(cacheKey);
  if (cachedRaw) {
    try {
      const parsed = placesSearchResponseSchema.safeParse(JSON.parse(cachedRaw));
      if (parsed.success) {
        return {
          ...parsed.data,
          meta: {
            ...parsed.data.meta,
            cached: true,
            durationMs: Date.now() - startedAt,
          },
        };
      }
    } catch {
      // Ignore corrupt cache entries and continue with live fetch.
    }
  }

  if (!apiKey) {
    throw new TravelProviderError({
      code: "MISSING_API_KEY",
      statusCode: 503,
      message: "Places discovery is not configured (GEOAPIFY_API_KEY is missing).",
    });
  }

  // 2. Global Geoapify geocoding (no country filter and no India proximity bias)
  const geocodeUrl = new URL(GEOAPIFY_GEOCODE_URL);
  geocodeUrl.searchParams.set("text", input.q);
  geocodeUrl.searchParams.set("lang", "en");
  geocodeUrl.searchParams.set("format", "json");
  geocodeUrl.searchParams.set("limit", "10");
  geocodeUrl.searchParams.set("apiKey", apiKey);

  const geocodeRes = await fetchJson<{ results?: GeoapifyGeocodeResult[] }>(
    geocodeUrl,
    { timeoutMs: GEOAPIFY_TIMEOUT_MS, fetchImpl }
  );

  let geocodeResults: GeoapifyGeocodeResult[] = Array.isArray(geocodeRes.data?.results)
    ? [...geocodeRes.data.results]
    : [];

  let match = pickBestGeocodeMatch(geocodeResults);

  // Disambiguate famous attractions sharing a name with tiny localities
  // (e.g., "Colosseum" in Australia vs. Colosseum in Rome, Italy).
  if (isLowImportanceMatch(match)) {
    const amenityUrl = new URL(GEOAPIFY_GEOCODE_URL);
    amenityUrl.searchParams.set("text", input.q);
    amenityUrl.searchParams.set("type", "amenity");
    amenityUrl.searchParams.set("lang", "en");
    amenityUrl.searchParams.set("format", "json");
    amenityUrl.searchParams.set("limit", "5");
    amenityUrl.searchParams.set("apiKey", apiKey);

    try {
      const amenityRes = await fetchJson<{ results?: GeoapifyGeocodeResult[] }>(
        amenityUrl,
        { timeoutMs: GEOAPIFY_TIMEOUT_MS, fetchImpl }
      );
      if (Array.isArray(amenityRes.data?.results)) {
        geocodeResults = [...geocodeResults, ...amenityRes.data.results];
        match = pickBestGeocodeMatch(geocodeResults);
      }
    } catch {
      // Fall back to the initial geocode match if amenity lookup fails.
    }
  }

  if (!match || typeof match.lat !== "number" || typeof match.lon !== "number") {
    const emptyResponse = placesSearchResponseSchema.parse({
      success: true,
      mode: "empty",
      query: input.q,
      resolvedCity: null,
      resolvedState: null,
      resolvedCountry: null,
      primary: null,
      results: [],
      pagination: {
        limit: input.limit,
        offset: input.offset,
        count: 0,
        hasMore: false,
        nextOffset: null,
      },
      meta: {
        provider: "geoapify",
        cached: false,
        durationMs: Date.now() - startedAt,
      },
    });
    await cacheSet(cacheKey, JSON.stringify(emptyResponse), 1800);
    return emptyResponse;
  }

  const isCity = Boolean(match.result_type && CITY_RESULT_TYPES.has(match.result_type));
  const resolvedCity = resolveCity(match);
  const resolvedState = cleanString(match.state);
  const resolvedCountry = cleanString(match.country);

  // 3. Build Geoapify Places API query (request limit + 1, or larger pool when stateFilter is set)
  const fetchLimit = input.stateFilter
    ? Math.min(50, Math.max(input.limit * 3, 30))
    : input.limit + 1;
  const placesUrl = new URL(GEOAPIFY_PLACES_URL);
  placesUrl.searchParams.set("categories", TOURIST_CATEGORIES);
  placesUrl.searchParams.set("lang", "en");
  placesUrl.searchParams.set("limit", String(fetchLimit));
  placesUrl.searchParams.set("offset", String(input.offset));
  placesUrl.searchParams.set("apiKey", apiKey);

  const bboxLimit = input.stateFilter ? 15.0 : 1.5;
  if (hasUsableBbox(match.bbox, bboxLimit)) {
    placesUrl.searchParams.set(
      "filter",
      `rect:${match.bbox.lon1},${match.bbox.lat1},${match.bbox.lon2},${match.bbox.lat2}`
    );
  } else {
    const radiusMeters = input.stateFilter ? 120_000 : isCity ? 20_000 : 15_000;
    placesUrl.searchParams.set(
      "filter",
      `circle:${match.lon},${match.lat},${radiusMeters}`
    );
  }

  // Omit proximity bias when querying an entire state so attractions across
  // the whole state are returned instead of tiny villages at the geographic centroid.
  if (!input.stateFilter) {
    placesUrl.searchParams.set("bias", `proximity:${match.lon},${match.lat}`);
  }

  const placesRes = await fetchJson<{ features?: GeoapifyPlaceFeature[] }>(
    placesUrl,
    { timeoutMs: GEOAPIFY_TIMEOUT_MS, fetchImpl }
  );

  const rawFeatures = Array.isArray(placesRes.data?.features)
    ? placesRes.data.features
    : [];

  let primary: DiscoveredPlace | null = null;
  if (!isCity) {
    primary = {
      id: cleanString(match.place_id) ?? `geoapify_primary_${normalizePlaceKey(input.q)}`,
      name: cleanString(match.name) ?? input.q,
      city: resolvedCity,
      state: resolvedState,
      country: resolvedCountry,
      coordinates: { lat: match.lat, lng: match.lon },
      category: formatCategory(match.category ? [match.category] : undefined) ?? "Attraction",
      address: cleanString(match.formatted),
      imageUrl: null,
      source: "geoapify",
    };
  }

  const pageFeatures = input.stateFilter
    ? rawFeatures
    : rawFeatures.slice(0, input.limit);

  // 4. Normalize & deduplicate (and strictly enforce stateFilter when present)
  const seen = new Set<string>();
  if (primary) {
    seen.add(normalizePlaceKey(primary.name));
  }

  const filteredPool: DiscoveredPlace[] = [];
  for (let i = 0; i < pageFeatures.length; i += 1) {
    const mapped = mapFeatureToPlace(
      pageFeatures[i]!,
      resolvedCity,
      resolvedState,
      resolvedCountry,
      input.offset + i
    );
    if (!mapped) continue;
    if (input.stateFilter && !stateMatchesFilter(mapped.state, input.stateFilter)) {
      continue;
    }
    const key = normalizePlaceKey(mapped.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    filteredPool.push(mapped);
  }

  const hasMore = input.stateFilter
    ? filteredPool.length > input.limit
    : rawFeatures.length > input.limit;
  const deduped = filteredPool.slice(0, input.limit);

  // 5. Multi-source unique place image enrichment
  const usedUrls = new Set<string>();
  const [enrichedPrimary, enrichedResults] = await Promise.all([
    primary
      ? enrichImages([primary], fetchImpl, enableImageLookup, usedUrls).then(
          (arr) => arr[0] ?? primary
        )
      : Promise.resolve(null),
    enrichImages(deduped, fetchImpl, enableImageLookup, usedUrls),
  ]);

  const response = placesSearchResponseSchema.parse({
    success: true,
    mode: isCity ? "city" : "attraction",
    query: input.q,
    resolvedCity,
    resolvedState,
    resolvedCountry,
    primary: enrichedPrimary,
    results: enrichedResults,
    pagination: {
      limit: input.limit,
      offset: input.offset,
      count: enrichedResults.length,
      hasMore,
      nextOffset: hasMore ? input.offset + input.limit : null,
    },
    meta: {
      provider: "geoapify",
      cached: false,
      durationMs: Date.now() - startedAt,
    },
  });

  await cacheSet(cacheKey, JSON.stringify(response), CACHE_TTL_SECONDS);
  return response;
}
