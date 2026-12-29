import { fetchJson, TravelProviderError } from "../../lib/http.js";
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
const MAX_IMAGE_ENRICH = 5; // Avoid excessive external calls per search page

const TOURIST_CATEGORIES = [
  "tourism.attraction",
  "tourism.sights",
  "heritage",
  "entertainment.museum",
  "natural",
  "leisure.park",
  "religion",
  "beach",
].join(",");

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

async function enrichImages(
  places: DiscoveredPlace[],
  fetchImpl: typeof fetch,
  enabled: boolean
): Promise<DiscoveredPlace[]> {
  if (!enabled || places.length === 0) return places;

  const targets = places.slice(0, MAX_IMAGE_ENRICH);
  const thumbs = await Promise.all(
    targets.map((place) => fetchWikipediaThumbnail(place.name, fetchImpl))
  );

  return places.map((place, index) => {
    if (index < thumbs.length && thumbs[index]) {
      return { ...place, imageUrl: thumbs[index] };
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
  bbox?: GeoapifyGeocodeResult["bbox"]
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
  return lonSpan >= 0.02 && latSpan >= 0.02 && lonSpan <= 1.5 && latSpan <= 1.5;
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
  // v3 key avoids serving older India-filtered or misranked cached entries
  const cacheKey = `places:v3:${normalizedQ}:${input.offset}:${input.limit}`;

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

  // 3. Build Geoapify Places API query (request limit + 1 to detect hasMore accurately)
  const placesUrl = new URL(GEOAPIFY_PLACES_URL);
  placesUrl.searchParams.set("categories", TOURIST_CATEGORIES);
  placesUrl.searchParams.set("lang", "en");
  placesUrl.searchParams.set("limit", String(input.limit + 1));
  placesUrl.searchParams.set("offset", String(input.offset));
  placesUrl.searchParams.set("apiKey", apiKey);

  if (hasUsableBbox(match.bbox)) {
    placesUrl.searchParams.set(
      "filter",
      `rect:${match.bbox.lon1},${match.bbox.lat1},${match.bbox.lon2},${match.bbox.lat2}`
    );
  } else {
    const radiusMeters = isCity ? 20_000 : 15_000;
    placesUrl.searchParams.set(
      "filter",
      `circle:${match.lon},${match.lat},${radiusMeters}`
    );
  }

  placesUrl.searchParams.set("bias", `proximity:${match.lon},${match.lat}`);

  const placesRes = await fetchJson<{ features?: GeoapifyPlaceFeature[] }>(
    placesUrl,
    { timeoutMs: GEOAPIFY_TIMEOUT_MS, fetchImpl }
  );

  const rawFeatures = Array.isArray(placesRes.data?.features)
    ? placesRes.data.features
    : [];

  const hasMore = rawFeatures.length > input.limit;
  const pageFeatures = rawFeatures.slice(0, input.limit);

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

  // 4. Normalize & deduplicate (also exclude primary match from nearby list)
  const seen = new Set<string>();
  if (primary) {
    seen.add(normalizePlaceKey(primary.name));
  }

  const deduped: DiscoveredPlace[] = [];
  for (let i = 0; i < pageFeatures.length; i += 1) {
    const mapped = mapFeatureToPlace(
      pageFeatures[i]!,
      resolvedCity,
      resolvedState,
      resolvedCountry,
      input.offset + i
    );
    if (!mapped) continue;
    const key = normalizePlaceKey(mapped.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(mapped);
  }

  // 5. Optional best-effort Wikipedia landmark thumbnails
  const [enrichedPrimary, enrichedResults] = await Promise.all([
    primary
      ? enrichImages([primary], fetchImpl, enableImageLookup).then((arr) => arr[0] ?? primary)
      : Promise.resolve(null),
    enrichImages(deduped, fetchImpl, enableImageLookup),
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
