import "dotenv/config";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

const GEOAPIFY_GEOCODE_URL = "https://api.geoapify.com/v1/geocode/search";
const GEOCODE_TIMEOUT_MS = 12_000;

const BROAD_AREA_TYPES = new Set(["country", "state"]);
const CITY_AREA_TYPES = new Set(["city", "municipality", "town", "county"]);

const COUNTRY_ALIASES: Record<string, string[]> = {
  uae: ["united arab emirates", "ae"],
  usa: ["united states", "united states of america", "us"],
  uk: ["united kingdom", "gb", "great britain"],
  england: ["united kingdom", "gb"],
};

export interface GeocodedLocation {
  lat: number | null;
  lng: number | null;
  city: string | null;
  state: string | null;
  country: string | null;
}

interface GeoapifyCandidate {
  name?: string;
  formatted?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  country?: string;
  country_code?: string;
  result_type?: string;
  lat?: number;
  lon?: number;
  rank?: {
    confidence?: number;
    importance?: number;
    popularity?: number;
  };
}

export interface GeocodeDependencies {
  apiKey?: string;
  fetchImpl?: typeof fetch;
}

const emptyLocation: GeocodedLocation = {
  lat: null,
  lng: null,
  city: null,
  state: null,
  country: null,
};

function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : null;
}

export function isValidGlobalCoordinates(
  lat: unknown,
  lng: unknown
): lat is number {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function expandContextTokens(destination: string): string[] {
  const parts = destination
    .split(/[,/]+/)
    .map((part) => normalizeText(part))
    .filter((part) => part.length >= 2);

  return Array.from(new Set(parts));
}

function candidateMatchesContextToken(
  candidate: GeoapifyCandidate,
  token: string
): boolean {
  const fields = [
    candidate.city,
    candidate.county,
    candidate.state_district,
    candidate.state,
    candidate.country,
    candidate.country_code,
    candidate.formatted,
  ]
    .filter((v): v is string => typeof v === "string")
    .map(normalizeText);

  const variants = [token, ...(COUNTRY_ALIASES[token] ?? [])];
  return variants.some((variant) =>
    fields.some((field) => field === variant || field.includes(variant))
  );
}

function nameRelevanceScore(candidateName: string, targetPlace: string): number {
  if (!candidateName || !targetPlace) return 0;
  if (candidateName === targetPlace) return 6;
  if (
    candidateName.includes(targetPlace) ||
    targetPlace.includes(candidateName)
  ) {
    return 3.5;
  }

  const targetWords = targetPlace.split(" ").filter((w) => w.length >= 3);
  if (targetWords.length === 0) return 0;
  const candidateWords = new Set(candidateName.split(" "));
  const overlap = targetWords.filter((w) => candidateWords.has(w)).length;
  return (overlap / targetWords.length) * 3;
}

function pickBestCandidate(
  results: GeoapifyCandidate[],
  place: string,
  destination: string
): GeoapifyCandidate | null {
  const normalizedPlace = normalizeText(place);
  const contextTokens = expandContextTokens(destination);

  const scored: Array<{ candidate: GeoapifyCandidate; score: number }> = [];

  for (const item of results) {
    if (!isValidGlobalCoordinates(item.lat, item.lon)) continue;

    const resultType = item.result_type?.toLowerCase() ?? "";
    if (BROAD_AREA_TYPES.has(resultType)) continue;

    const candidateName = normalizeText(item.name ?? "");
    const candidateCity = normalizeText(item.city ?? "");

    // Avoid dropping a vague activity name onto a generic city center unless
    // the searched place itself explicitly names that city.
    if (
      CITY_AREA_TYPES.has(resultType) &&
      normalizedPlace !== candidateName &&
      normalizedPlace !== candidateCity
    ) {
      continue;
    }

    const relevance = nameRelevanceScore(candidateName, normalizedPlace);
    const contextMatches = contextTokens.filter((token) =>
      candidateMatchesContextToken(item, token)
    ).length;

    // Require either a clear name match or solid destination context match
    const confidence = item.rank?.confidence ?? 0;
    const importance = item.rank?.importance ?? 0;
    const popularity = Math.min(item.rank?.popularity ?? 0, 10) / 10;

    if (relevance < 1 && confidence < 0.5) continue;
    if (contextTokens.length > 0 && contextMatches === 0 && confidence < 0.7) {
      continue;
    }

    const contextScore =
      contextTokens.length > 0
        ? contextMatches > 0
          ? contextMatches * 4
          : -4
        : 0;

    const totalScore =
      relevance +
      contextScore +
      importance * 3 +
      popularity * 2 +
      confidence;

    scored.push({ candidate: item, score: totalScore });
  }

  if (scored.length === 0) return null;

  scored.sort((a, b) => b.score - a.score);
  return scored[0]!.candidate;
}

export async function geocodePlace(
  { place, destination }: { place: string; destination: string },
  deps: GeocodeDependencies = {}
): Promise<GeocodedLocation> {
  const apiKey = (deps.apiKey ?? process.env.GEOAPIFY_API_KEY)?.trim();
  if (!apiKey) {
    throw new Error("GEOAPIFY_API_KEY is missing");
  }

  const fetchImpl = deps.fetchImpl ?? fetch;
  const queryText = destination.trim()
    ? `${place.trim()}, ${destination.trim()}`
    : place.trim();

  const params = new URLSearchParams({
    text: queryText,
    apiKey,
    format: "json",
    lang: "en",
    limit: "10",
  });

  const response = await fetchImpl(`${GEOAPIFY_GEOCODE_URL}?${params}`, {
    signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Geocoding failed with HTTP ${response.status}`);
  }

  const data = (await response.json()) as { results?: GeoapifyCandidate[] };
  const results = Array.isArray(data.results) ? data.results : [];

  const location = pickBestCandidate(results, place, destination);
  if (!location || !isValidGlobalCoordinates(location.lat, location.lon)) {
    return emptyLocation;
  }

  const resolved: GeocodedLocation = {
    lat: location.lat,
    lng: location.lon as number,
    city: cleanString(
      location.city ?? location.state_district ?? location.county
    ),
    state: cleanString(location.state),
    country: cleanString(location.country),
  };

  console.log("Location found:", {
    place,
    city: resolved.city,
    state: resolved.state,
    country: resolved.country,
    lat: resolved.lat,
    lng: resolved.lng,
  });

  return resolved;
}

export const geocodingTool = tool(
  async ({ place, destination }) => geocodePlace({ place, destination }),
  {
    name: "geocoding_tool",
    description: "Get coordinates and location details of tourist places worldwide",
    schema: z.object({
      place: z.string(),
      destination: z.string(),
    }),
  }
);
