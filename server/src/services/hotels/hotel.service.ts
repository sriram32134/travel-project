import type {
  HotelSearchInput,
  HotelSearchResponse,
} from "../../schemas/hotel.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import {
  buildEmptyHotelResponse,
  normalizeHotelResponse,
} from "./hotel.normalizer.js";
import {
  createApiShHotelProvider,
  type HotelProvider,
} from "./hotel.provider.js";

export class HotelService {
  private readonly provider: HotelProvider;

  constructor(provider: HotelProvider = createApiShHotelProvider()) {
    this.provider = provider;
  }

  async searchHotels(input: HotelSearchInput): Promise<HotelSearchResponse> {
    try {
      const result = await this.provider.search(input);

      return normalizeHotelResponse({
        payload: result.payload,
        input,
        providerName: this.provider.name,
        requestId: result.requestId,
        durationMs: result.durationMs,
      });
    } catch (error: unknown) {
      // API.SH returns 404 when a lookup ran cleanly and found no hotels.
      if (error instanceof TravelProviderError && error.code === "NOT_FOUND") {
        return buildEmptyHotelResponse({
          input,
          providerName: this.provider.name,
          warning: "No hotels found for the requested destination and dates (API.SH HTTP 404).",
        });
      }

      throw error;
    }
  }
}

export const hotelService = new HotelService();
