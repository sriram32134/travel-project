import type {
  HotelSearchInput,
  HotelSearchResponse,
} from "../../schemas/hotel.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import {
  applyHotelBudgetAllocation,
  sortHotelsLowToHigh,
} from "../../lib/budget-allocator.js";
import {
  buildEmptyHotelResponse,
  normalizeHotelResponse,
} from "./hotel.normalizer.js";
import {
  createApiShHotelProvider,
  type HotelProvider,
} from "./hotel.provider.js";

export interface HotelServiceOptions {
  /** Maximum retry attempts when API.SH returns complete=false with 0 hotels. */
  maxRetries?: number;
  /** Initial exponential backoff delay in ms (doubles each retry). */
  initialBackoffMs?: number;
  /** Overall retry time budget in ms so retries respect request timeout limits. */
  maxTotalElapsedMs?: number;
  /** Injectable delay helper for deterministic unit tests. */
  sleepFn?: (ms: number) => Promise<void>;
}

const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_INITIAL_BACKOFF_MS = 1_500;
const DEFAULT_MAX_TOTAL_ELAPSED_MS = 40_000;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export class HotelService {
  private readonly provider: HotelProvider;
  private readonly maxRetries: number;
  private readonly initialBackoffMs: number;
  private readonly maxTotalElapsedMs: number;
  private readonly sleepFn: (ms: number) => Promise<void>;

  constructor(
    provider: HotelProvider = createApiShHotelProvider(),
    options: HotelServiceOptions = {}
  ) {
    this.provider = provider;
    this.maxRetries = Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES);
    this.initialBackoffMs = Math.max(
      0,
      options.initialBackoffMs ?? DEFAULT_INITIAL_BACKOFF_MS
    );
    this.maxTotalElapsedMs = Math.max(
      0,
      options.maxTotalElapsedMs ?? DEFAULT_MAX_TOTAL_ELAPSED_MS
    );
    this.sleepFn = options.sleepFn ?? defaultSleep;
  }

  async searchHotels(input: HotelSearchInput): Promise<HotelSearchResponse> {
    const startedAt = Date.now();
    let totalCreditsUsed = 0;
    let sawCredits = false;
    let retriesPerformed = 0;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      let normalized: HotelSearchResponse;

      try {
        const result = await this.provider.search(input);
        normalized = normalizeHotelResponse({
          payload: result.payload,
          input,
          providerName: this.provider.name,
          requestId: result.requestId,
          durationMs: result.durationMs,
          usedFallbackMarket: result.usedFallbackMarket,
        });
      } catch (error: unknown) {
        // API.SH returns 404 when a lookup ran cleanly and found no hotels — do not retry.
        if (error instanceof TravelProviderError && error.code === "NOT_FOUND") {
          return buildEmptyHotelResponse({
            input,
            providerName: this.provider.name,
            warning:
              "No hotels found for the requested destination and dates (API.SH HTTP 404).",
          });
        }

        // Never retry permanent auth, credit, validation, malformed, or timeout errors.
        throw error;
      }

      if (normalized.meta.creditsUsed !== null) {
        totalCreditsUsed += normalized.meta.creditsUsed;
        sawCredits = true;
      }

      // Stop immediately when we got listings ("ok") or a genuine completed empty search ("empty").
      if (normalized.status !== "incomplete") {
        let hotels = normalized.hotels;
        let warnings = normalized.warnings;

        if (input.maxBudget !== undefined) {
          const allocated = applyHotelBudgetAllocation(
            hotels,
            normalized.nights,
            input.maxBudget
          );
          hotels = allocated.hotels;
          if (allocated.warning) {
            warnings = [...warnings, allocated.warning];
          }
        } else if (input.sort === "price") {
          hotels = sortHotelsLowToHigh(hotels, normalized.nights);
        }

        return {
          ...normalized,
          hotels,
          warnings,
          meta: {
            ...normalized.meta,
            creditsUsed: sawCredits ? totalCreditsUsed : null,
            durationMs: Date.now() - startedAt,
          },
        };
      }

      // Incomplete search with 0 hotels: check retry budget & elapsed timeout budget.
      const nextDelayMs = this.initialBackoffMs * 2 ** attempt;
      const elapsedMs = Date.now() - startedAt;
      const canRetry =
        attempt < this.maxRetries &&
        elapsedMs + nextDelayMs < this.maxTotalElapsedMs;

      if (!canRetry) {
        const warnings = [
          ...normalized.warnings,
          retriesPerformed > 0
            ? `Hotel search remained incomplete after ${retriesPerformed} retry attempt(s). Results are not yet complete.`
            : "Hotel search did not complete in time. Results are not yet complete.",
        ];
        return {
          ...normalized,
          status: "incomplete",
          warnings: Array.from(new Set(warnings)),
          meta: {
            ...normalized.meta,
            creditsUsed: sawCredits ? totalCreditsUsed : null,
            durationMs: Date.now() - startedAt,
          },
        };
      }

      retriesPerformed += 1;
      await this.sleepFn(nextDelayMs);
    }

    // Defensive fallback (loop always returns above).
    throw new TravelProviderError({
      code: "PROVIDER_UNAVAILABLE",
      statusCode: 503,
      message: "Hotel search could not be completed.",
    });
  }
}

export const hotelService = new HotelService();
