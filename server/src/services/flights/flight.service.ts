import type {
  FlightSearchInput,
  FlightSearchResponse,
} from "../../schemas/flight.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import {
  buildEmptyFlightResponse,
  normalizeFlightResponse,
} from "./flight.normalizer.js";
import {
  createApiShFlightProvider,
  type FlightProvider,
} from "./flight.provider.js";

export class FlightService {
  private readonly provider: FlightProvider;

  constructor(provider: FlightProvider = createApiShFlightProvider()) {
    this.provider = provider;
  }

  async searchFlights(input: FlightSearchInput): Promise<FlightSearchResponse> {
    try {
      const result = await this.provider.search(input);

      return normalizeFlightResponse({
        payload: result.payload,
        input,
        providerName: this.provider.name,
        requestId: result.requestId,
        durationMs: result.durationMs,
      });
    } catch (error: unknown) {
      // API.SH returns 404 when a lookup ran cleanly and found no flights.
      if (error instanceof TravelProviderError && error.code === "NOT_FOUND") {
        return buildEmptyFlightResponse({
          input,
          providerName: this.provider.name,
          warning: "No flights found for the requested route and dates (API.SH HTTP 404).",
        });
      }

      throw error;
    }
  }
}

export const flightService = new FlightService();
