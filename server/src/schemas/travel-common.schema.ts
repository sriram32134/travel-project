import { z } from "zod";

/**
 * Shared provenance and verification semantics across travel data modules.
 *
 * - "live_search": Returned directly from an upstream travel API call for the requested query.
 * - "external_link": Externally discoverable search/booking link (not a direct confirmed offer).
 * - "unverified_listing": Property listing without verified room-level inventory for the dates.
 * - "unavailable": Provider unconfigured, timed out, failed, or returned no results.
 */
export const dataVerificationSchema = z.enum([
  "live_search",
  "external_link",
  "unverified_listing",
  "unavailable",
]);

export const resultStatusSchema = z.enum([
  "ok",
  "empty",
  "incomplete",
  "unavailable",
]);

export const externalLinkSchema = z.object({
  title: z.string(),
  provider: z.string(),
  url: z.string(),
  linkType: z.enum(["search_results", "property_page", "provider_deeplink", "baggage_policy"]),
  verification: z.literal("external_link"),
});

export const apiShMetadataSchema = z.object({
  provider: z.string(),
  endpoint: z.string(),
  cached: z.boolean().nullable(),
  fetchedAt: z.string().nullable(),
  creditsUsed: z.number().nonnegative().nullable(),
  requestId: z.string().nullable(),
  durationMs: z.number().nonnegative(),
});

export const paginationSchema = z.object({
  total: z.number().int().nonnegative().nullable(),
  offset: z.number().int().nonnegative(),
  count: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(),
  hasMore: z.boolean(),
});

export type DataVerification = z.infer<typeof dataVerificationSchema>;
export type ResultStatus = z.infer<typeof resultStatusSchema>;
export type ExternalLink = z.infer<typeof externalLinkSchema>;
export type ApiShMetadata = z.infer<typeof apiShMetadataSchema>;
export type PaginationInfo = z.infer<typeof paginationSchema>;
