import { z } from "zod";

export const placesSearchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(2, "Search query must be at least 2 characters")
    .max(120, "Search query is too long"),
  limit: z.coerce.number().int().min(1).max(30).default(12),
  offset: z.coerce.number().int().min(0).max(500).default(0),
  stateFilter: z.string().trim().min(2).max(80).optional(),
});

export const discoveredPlaceSchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  country: z.string().nullable(),
  coordinates: z.object({
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
  }),
  category: z.string().nullable(),
  address: z.string().nullable(),
  imageUrl: z.string().nullable(),
  source: z.literal("geoapify"),
});

export const placesSearchResponseSchema = z.object({
  success: z.literal(true),
  mode: z.enum(["attraction", "city", "empty"]),
  query: z.string(),
  resolvedCity: z.string().nullable(),
  resolvedState: z.string().nullable(),
  resolvedCountry: z.string().nullable(),
  primary: discoveredPlaceSchema.nullable(),
  results: z.array(discoveredPlaceSchema),
  pagination: z.object({
    limit: z.number().int().positive(),
    offset: z.number().int().nonnegative(),
    count: z.number().int().nonnegative(),
    hasMore: z.boolean(),
    nextOffset: z.number().int().nonnegative().nullable(),
  }),
  meta: z.object({
    provider: z.literal("geoapify"),
    cached: z.boolean(),
    durationMs: z.number().nonnegative(),
  }),
});

export type PlacesSearchQuery = z.infer<typeof placesSearchQuerySchema>;
export type DiscoveredPlace = z.infer<typeof discoveredPlaceSchema>;
export type PlacesSearchResponse = z.infer<typeof placesSearchResponseSchema>;
