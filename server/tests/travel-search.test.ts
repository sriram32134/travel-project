import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  flightSearchInputSchema,
  type FlightSearchInput,
} from "../src/schemas/flight.schema.js";
import {
  hotelSearchInputSchema,
  type HotelSearchInput,
} from "../src/schemas/hotel.schema.js";
import {
  buildFlightSearchUrl,
  createApiShFlightProvider,
} from "../src/services/flights/flight.provider.js";
import {
  FlightService,
  resolveFlightLocationFallback,
} from "../src/services/flights/flight.service.js";
import {
  buildHotelSearchUrl,
  createApiShHotelProvider,
} from "../src/services/hotels/hotel.provider.js";
import { HotelService } from "../src/services/hotels/hotel.service.js";
import { TravelProviderError } from "../src/lib/http.js";
import { allocateTripBudget } from "../src/lib/budget-allocator.js";
import { interpretWmoCode } from "../src/services/weather/weather.service.js";
import { transportAlternativeInputSchema } from "../src/services/flights/flight-alternatives.service.js";
import {
  rescheduleInputSchema,
  switchVariantInputSchema,
} from "../src/schemas/trip.schema.js";

function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {}
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      "content-type": "application/json",
      ...init.headers,
    },
  });
}

function makeFlightInput(overrides: Partial<FlightSearchInput> = {}): FlightSearchInput {
  return flightSearchInputSchema.parse({
    origin: "DEL",
    destination: "GOI",
    departureDate: "2027-03-10",
    passengers: 2,
    cabinClass: "ECONOMY",
    currency: "INR",
    ...overrides,
  });
}

function makeHotelInput(overrides: Partial<HotelSearchInput> = {}): HotelSearchInput {
  return hotelSearchInputSchema.parse({
    destination: "Goa",
    checkInDate: "2027-03-10",
    checkOutDate: "2027-03-14",
    guests: 2,
    rooms: 1,
    currency: "INR",
    ...overrides,
  });
}

const sampleFlightPayload = {
  from: "DEL.AIRPORT",
  to: "GOI.AIRPORT",
  depart: "2027-03-10",
  return: null,
  adults: 2,
  children: [],
  cabin: "ECONOMY",
  sort: "BEST",
  url: "https://flights.booking.com/flights/DEL.AIRPORT-GOI.AIRPORT/?type=ONEWAY&adults=2",
  total: 32,
  offset: 0,
  count: 2,
  next_offset: 15,
  items: [
    {
      token: "abc123token456789",
      price: 12500.5,
      currency: "INR",
      base_fare: -10.5,
      tax: 12511,
      fee: 0,
      trip_type: "ONEWAY",
      branded_fare: "ECONOMY LIGHT",
      segments: [
        {
          from: "DEL",
          from_name: "Indira Gandhi International Airport",
          from_city: "New Delhi",
          to: "GOI",
          to_name: "Dabolim Airport",
          to_city: "Goa",
          departure: "2027-03-10T08:30:00",
          arrival: "2027-03-10T11:05:00",
          duration_seconds: 9300,
          stops: 0,
          legs: [
            {
              flight_number: "6E501",
              carrier_code: "6E",
              carrier_name: "IndiGo",
              cabin: "ECONOMY",
              from: "DEL",
              to: "GOI",
              departure: "2027-03-10T08:30:00",
              arrival: "2027-03-10T11:05:00",
              duration_seconds: 9300,
            },
          ],
          cabin_luggage: [{ weight: "7kg" }],
          checked_luggage: [],
        },
      ],
    },
    {
      token: "missingprice_token",
      price: null,
      currency: "INR",
      base_fare: null,
      tax: null,
      fee: null,
      trip_type: "ONEWAY",
      branded_fare: null,
      segments: [
        {
          from: "DEL",
          to: "GOI",
          departure: "2027-03-10T15:00:00",
          arrival: "2027-03-10T19:15:00",
          duration_seconds: 15300,
          stops: 1,
          legs: [],
        },
      ],
    },
  ],
  aggregation: {
    totalCount: 32,
    filteredTotalCount: 32,
    durationMin: 2.5,
    durationMax: 8,
    minPricePerAdult: { currencyCode: "INR", units: 6250, nanos: 250000000 },
  },
  baggage_policies: [
    { code: "6E", name: "IndiGo", url: "https://www.goindigo.in/baggage.html" },
  ],
  cached: true,
  fetched_at: "2026-12-28T17:00:00Z",
  credits_used: 1,
};

const sampleHotelPayload = {
  entity_id: "27544008",
  place: "Goa",
  checkin: "2027-03-10",
  checkout: "2027-03-14",
  adults: 2,
  rooms: 1,
  children: [],
  market: "US",
  currency: "INR",
  sort: "best",
  complete: true,
  total: 120,
  median_price: 5400,
  count: 2,
  next_offset: 30,
  hotels: [
    {
      id: "204081364",
      name: "Coastal Palm Resort",
      stars: 4,
      area: "Palolem, South Goa",
      url: "https://www.skyscanner.com/hotels/india/goa/ht-204081364",
      rating: 4.3,
      rating_label: "Very Good",
      reviews: 1240,
      price: 4800,
      price_before_discount: 6000,
      price_with_taxes: 5664,
      price_type: "per_night",
      discount_percent: 20,
      images: ["https://content.skyscnr.com/available/1/1_WxH.jpg"],
      offers: [
        {
          site: "Booking.com",
          price: null,
          url: "https://www.skyscanner.com/hotel_deeplink/1",
        },
        {
          site: "Hotels.com",
          price: 4900,
          url: "https://www.skyscanner.com/hotel_deeplink/2",
        },
      ],
    },
    {
      id: "204515950",
      name: "Quiet Heritage Stay",
      stars: 3,
      area: "Fontainhas, Panaji",
      url: "https://www.skyscanner.com/hotels/india/goa/ht-204515950",
      rating: 4.0,
      rating_label: "Good",
      reviews: 310,
      price: null,
      price_before_discount: null,
      price_with_taxes: null,
      price_type: "per_night",
      discount_percent: null,
      images: [],
      offers: [],
    },
  ],
  cached: false,
  fetched_at: "2026-12-28T17:05:00Z",
  credits_used: 1,
};

describe("Flight provider & service (API.SH /booking/v1/flights)", () => {
  it("builds URL with only documented query parameters and omits fresh=true", () => {
    const input = makeFlightInput({
      returnDate: "2027-03-15",
      passengers: 3,
      childrenAges: [8],
      maxStops: 1,
      airlines: ["6E", "AI"],
      sort: "CHEAPEST",
      offset: 15,
    });
    const url = buildFlightSearchUrl(input);

    assert.equal(url.origin + url.pathname, "https://api.api.sh/booking/v1/flights");
    assert.equal(url.searchParams.get("from"), "DEL");
    assert.equal(url.searchParams.get("to"), "GOI");
    assert.equal(url.searchParams.get("depart"), "2027-03-10");
    assert.equal(url.searchParams.get("return"), "2027-03-15");
    assert.equal(url.searchParams.get("adults"), "2");
    assert.equal(url.searchParams.get("children"), "8");
    assert.equal(url.searchParams.get("cabin"), "ECONOMY");
    assert.equal(url.searchParams.get("sort"), "CHEAPEST");
    assert.equal(url.searchParams.get("stops"), "1");
    assert.equal(url.searchParams.get("airlines"), "6E,AI");
    assert.equal(url.searchParams.get("currency"), "INR");
    assert.equal(url.searchParams.get("offset"), "15");
    assert.equal(url.searchParams.has("fresh"), false);
  });

  it("normalizes successful response, price basis, missing prices, external links, pagination, and metadata", async () => {
    let seenKey = "";
    const provider = createApiShFlightProvider({
      apiKey: "test_secret_key",
      fetchImpl: async (_url, init) => {
        seenKey = new Headers(init?.headers).get("x-api-key") ?? "";
        return jsonResponse(sampleFlightPayload, {
          headers: { "x-request-id": "req_flight_001" },
        });
      },
    });
    const service = new FlightService(provider);
    const res = await service.searchFlights(makeFlightInput());

    assert.equal(seenKey, "test_secret_key");
    assert.equal(res.status, "ok");
    assert.equal(res.verification, "live_search");
    assert.equal(res.options.length, 2);

    // First option: full live price, negative base_fare preserved, total_all_passengers basis
    const first = res.options[0]!;
    assert.equal(first.airline, "IndiGo");
    assert.equal(first.durationSeconds, 9300);
    assert.equal(first.durationText, "2h 35m");
    assert.equal(first.stops, 0);
    assert.equal(first.price.amount, 12500.5);
    assert.equal(first.price.baseFare, -10.5);
    assert.equal(first.price.tax, 12511);
    assert.equal(first.price.basis, "total_all_passengers");
    assert.equal(first.price.passengerCount, 2);
    assert.equal(first.bookingUrlType, "search_results");
    assert.equal(first.verification, "live_search");

    // Second option: missing price -> never fabricated
    const second = res.options[1]!;
    assert.equal(second.price.amount, null);
    assert.equal(second.price.basis, "unknown");
    assert.equal(second.verification, "external_link");
    assert.ok(res.warnings.some((w) => w.includes("did not include a live price")));

    // Aggregation min price per adult preserved separately
    assert.deepEqual(res.aggregationSummary.minPricePerAdult, {
      amount: 6250.25,
      currency: "INR",
      basis: "per_passenger",
    });

    // External links include Booking.com search URL + baggage policy
    assert.equal(res.externalLinks.length, 2);
    assert.equal(res.externalLinks[0]!.linkType, "search_results");
    assert.equal(res.externalLinks[1]!.linkType, "baggage_policy");

    // Pagination & metadata
    assert.equal(res.pagination.nextOffset, 15);
    assert.equal(res.pagination.hasMore, true);
    assert.equal(res.meta.cached, true);
    assert.equal(res.meta.fetchedAt, "2026-12-28T17:00:00Z");
    assert.equal(res.meta.creditsUsed, 1);
    assert.equal(res.meta.requestId, "req_flight_001");
  });

  it("handles empty items and last pagination page", async () => {
    const provider = createApiShFlightProvider({
      apiKey: "test_secret_key",
      fetchImpl: async () =>
        jsonResponse({ items: [], total: 0, offset: 0, count: 0, next_offset: null, credits_used: 1 }),
    });
    const res = await new FlightService(provider).searchFlights(makeFlightInput());
    assert.equal(res.status, "empty");
    assert.equal(res.verification, "unavailable");
    assert.equal(res.options.length, 0);
    assert.equal(res.pagination.hasMore, false);
    assert.equal(res.pagination.nextOffset, null);
  });

  it("handles HTTP 404 as empty result gracefully", async () => {
    const provider = createApiShFlightProvider({
      apiKey: "test_secret_key",
      fetchImpl: async () =>
        jsonResponse({ success: false, error: "No flights found" }, { status: 404 }),
    });
    const res = await new FlightService(provider).searchFlights(makeFlightInput());
    assert.equal(res.status, "empty");
    assert.equal(res.options.length, 0);
    assert.ok(res.warnings.some((w) => w.includes("404")));
  });

  it("maps 401, 402, 403, 429, 503, missing key, timeout, and malformed payloads", async () => {
    const cases: Array<{ status: number; code: TravelProviderError["code"] }> = [
      { status: 401, code: "UNAUTHORIZED" },
      { status: 402, code: "INSUFFICIENT_CREDITS" },
      { status: 403, code: "FORBIDDEN" },
      { status: 429, code: "RATE_LIMITED" },
      { status: 503, code: "PROVIDER_UNAVAILABLE" },
    ];

    for (const c of cases) {
      const provider = createApiShFlightProvider({
        apiKey: "super_secret_never_leak",
        fetchImpl: async () => jsonResponse({ success: false, error: "err" }, { status: c.status }),
      });
      await assert.rejects(
        () => new FlightService(provider).searchFlights(makeFlightInput()),
        (err: unknown) => {
          assert.ok(err instanceof TravelProviderError);
          assert.equal(err.code, c.code);
          assert.equal(err.message.includes("super_secret_never_leak"), false);
          return true;
        }
      );
    }

    // Missing API key
    const noKeyProvider = createApiShFlightProvider({ apiKey: "" });
    await assert.rejects(
      () => new FlightService(noKeyProvider).searchFlights(makeFlightInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MISSING_API_KEY"
    );

    // Timeout
    const timeoutProvider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async () => {
        const e = new Error("timed out");
        e.name = "TimeoutError";
        throw e;
      },
    });
    await assert.rejects(
      () => new FlightService(timeoutProvider).searchFlights(makeFlightInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "TIMEOUT"
    );

    // Malformed JSON
    const badJsonProvider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async () => new Response("not-json{", { status: 200 }),
    });
    await assert.rejects(
      () => new FlightService(badJsonProvider).searchFlights(makeFlightInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MALFORMED_RESPONSE"
    );

    // Missing items array
    const missingItemsProvider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async () => jsonResponse({ ok: true }),
    });
    await assert.rejects(
      () => new FlightService(missingItemsProvider).searchFlights(makeFlightInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MALFORMED_RESPONSE"
    );
  });

  it("rejects invalid flight inputs with Zod", () => {
    assert.equal(
      flightSearchInputSchema.safeParse({
        origin: "DEL",
        destination: "GOI",
        departureDate: "2027-03-10",
        returnDate: "2027-03-09",
        passengers: 1,
      }).success,
      false
    );
    assert.equal(
      flightSearchInputSchema.safeParse({
        origin: "DEL",
        destination: "GOI",
        departureDate: "2027-03-10",
        passengers: 2,
        childrenAges: [5, 7],
      }).success,
      false
    );
  });
});

describe("Hotel provider & service (API.SH /skyscanner/v1/hotels)", () => {
  it("builds URL with only documented query parameters and omits fresh=true", () => {
    const input = makeHotelInput({
      guests: 4,
      rooms: 2,
      childrenAges: [6],
      sort: "rating",
      priceType: "total",
      market: "IN",
      limit: 20,
      offset: 20,
    });
    const url = buildHotelSearchUrl(input);

    assert.equal(url.origin + url.pathname, "https://api.api.sh/skyscanner/v1/hotels");
    assert.equal(url.searchParams.get("q"), "Goa");
    assert.equal(url.searchParams.get("checkin"), "2027-03-10");
    assert.equal(url.searchParams.get("checkout"), "2027-03-14");
    assert.equal(url.searchParams.get("adults"), "3");
    assert.equal(url.searchParams.get("rooms"), "2");
    assert.equal(url.searchParams.get("children"), "6");
    assert.equal(url.searchParams.get("sort"), "rating");
    assert.equal(url.searchParams.get("price_type"), "total");
    assert.equal(url.searchParams.get("market"), "IN");
    assert.equal(url.searchParams.get("currency"), "INR");
    assert.equal(url.searchParams.get("limit"), "20");
    assert.equal(url.searchParams.get("offset"), "20");
    assert.equal(url.searchParams.has("fresh"), false);
  });

  it("distinguishes property discovery from verified room availability and preserves null prices/coords", async () => {
    const provider = createApiShHotelProvider({
      apiKey: "test_secret_key",
      fetchImpl: async () =>
        jsonResponse(sampleHotelPayload, {
          headers: { "x-request-id": "req_hotel_001" },
        }),
    });
    const res = await new HotelService(provider).searchHotels(makeHotelInput());

    assert.equal(res.status, "ok");
    assert.equal(res.verification, "unverified_listing");
    assert.equal(res.nights, 4);
    assert.equal(res.hotels.length, 2);

    const first = res.hotels[0]!;
    assert.equal(first.name, "Coastal Palm Resort");
    assert.deepEqual(first.coordinates, { lat: null, lng: null, source: null });
    assert.equal(first.rating.score, 4.3);
    assert.equal(first.rating.scale, null);
    assert.equal(first.availability.roomInventoryVerified, false);
    assert.equal(first.availability.status, "unverified_listing");
    assert.equal(first.availability.rooms.length, 0);
    assert.equal(first.price.amount, 4800);
    assert.equal(first.price.priceWithTaxes, 5664);
    assert.equal(first.price.basis, "per_night");
    assert.equal(first.offers[0]!.price, null);
    assert.equal(first.offers[0]!.verification, "external_link");
    assert.equal(first.offers[1]!.price, 4900);
    assert.equal(first.offers[1]!.verification, "live_search");

    // Second hotel has missing price — never fabricated
    const second = res.hotels[1]!;
    assert.equal(second.price.amount, null);
    assert.equal(second.price.basis, "unknown");

    // Warnings include market default + missing price
    assert.ok(res.warnings.some((w) => w.includes('market "US"')));
    assert.ok(res.warnings.some((w) => w.includes("did not include a price")));

    // Pagination & metadata
    assert.equal(res.pagination.nextOffset, 30);
    assert.equal(res.pagination.hasMore, true);
    assert.equal(res.meta.cached, false);
    assert.equal(res.meta.fetchedAt, "2026-12-28T17:05:00Z");
    assert.equal(res.meta.creditsUsed, 1);
    assert.equal(res.meta.requestId, "req_hotel_001");
  });

  it("handles total_stay pricing, partial flag, empty results, and HTTP 404", async () => {
    const totalProvider = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () =>
        jsonResponse({
          ...sampleHotelPayload,
          complete: false,
          next_offset: null,
          hotels: [{ ...sampleHotelPayload.hotels[0], price_type: "total", price: 19200 }],
        }),
    });
    const totalRes = await new HotelService(totalProvider).searchHotels(
      makeHotelInput({ priceType: "total", market: "IN" })
    );
    assert.equal(totalRes.hotels[0]!.price.basis, "total_stay");
    assert.equal(totalRes.pagination.hasMore, false);
    assert.ok(totalRes.warnings.some((w) => w.includes("complete=false")));

    const emptyProvider = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () =>
        jsonResponse({ hotels: [], total: 0, count: 0, next_offset: null }),
    });
    const emptyRes = await new HotelService(emptyProvider).searchHotels(makeHotelInput());
    assert.equal(emptyRes.status, "empty");
    assert.equal(emptyRes.hotels.length, 0);

    const notFoundProvider = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () =>
        jsonResponse({ success: false, error: "Place not found" }, { status: 404 }),
    });
    const nfRes = await new HotelService(notFoundProvider).searchHotels(makeHotelInput());
    assert.equal(nfRes.status, "empty");
    assert.ok(nfRes.warnings.some((w) => w.includes("404")));
  });

  it("maps 401, 402, 403, 429, 503, missing key, timeout, and malformed payloads", async () => {
    const cases: Array<{ status: number; code: TravelProviderError["code"] }> = [
      { status: 401, code: "UNAUTHORIZED" },
      { status: 402, code: "INSUFFICIENT_CREDITS" },
      { status: 403, code: "FORBIDDEN" },
      { status: 429, code: "RATE_LIMITED" },
      { status: 503, code: "PROVIDER_UNAVAILABLE" },
    ];
    for (const c of cases) {
      const provider = createApiShHotelProvider({
        apiKey: "k",
        fetchImpl: async () => jsonResponse({ success: false }, { status: c.status }),
      });
      await assert.rejects(
        () => new HotelService(provider).searchHotels(makeHotelInput()),
        (err: unknown) => err instanceof TravelProviderError && err.code === c.code
      );
    }

    const noKey = createApiShHotelProvider({ apiKey: "" });
    await assert.rejects(
      () => new HotelService(noKey).searchHotels(makeHotelInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MISSING_API_KEY"
    );

    const timeout = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () => {
        const e = new Error("abort");
        e.name = "AbortError";
        throw e;
      },
    });
    await assert.rejects(
      () => new HotelService(timeout).searchHotels(makeHotelInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "TIMEOUT"
    );

    const badJson = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () => new Response("<html>502</html>", { status: 200 }),
    });
    await assert.rejects(
      () => new HotelService(badJson).searchHotels(makeHotelInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MALFORMED_RESPONSE"
    );

    const missingHotels = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () => jsonResponse({ total: 0 }),
    });
    await assert.rejects(
      () => new HotelService(missingHotels).searchHotels(makeHotelInput()),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MALFORMED_RESPONSE"
    );
  });

  it("rejects invalid hotel inputs with Zod", () => {
    assert.equal(
      hotelSearchInputSchema.safeParse({
        destination: "Goa",
        checkInDate: "2027-03-10",
        checkOutDate: "2027-03-10",
        guests: 2,
        rooms: 1,
      }).success,
      false
    );
    assert.equal(
      hotelSearchInputSchema.safeParse({
        destination: "Goa",
        checkInDate: "2027-03-10",
        checkOutDate: "2027-03-12",
        guests: 2,
        rooms: 1,
        childrenAges: [4, 6],
      }).success,
      false
    );
  });
});

describe("Budget allocation & low-to-high sorting for flights and hotels", () => {
  it("allocates trip budget across flights, accommodation, food, and activities", () => {
    const comfort = allocateTripBudget({
      budget: 40000,
      nights: 4,
      hasReturnFlight: true,
      style: "Comfortable",
    });
    assert.equal(comfort.flightBudgetTotal, 20000);
    assert.equal(comfort.outboundFlightBudget, 10000);
    assert.equal(comfort.returnFlightBudget, 10000);
    assert.equal(comfort.hotelBudgetTotal, 11200);
    assert.equal(comfort.hotelPerNightBudget, 2800);
    assert.equal(
      comfort.flightBudgetTotal +
        comfort.hotelBudgetTotal +
        comfort.foodBudgetTotal +
        comfort.activitiesAndLocalBudget,
      40000
    );

    const budgetStyle = allocateTripBudget({
      budget: 20000,
      nights: 3,
      hasReturnFlight: true,
      style: "Budget",
    });
    assert.equal(budgetStyle.flightBudgetTotal, 7000);
    assert.equal(budgetStyle.hotelBudgetTotal, 6000);
    assert.equal(budgetStyle.hotelPerNightBudget, 2000);

    const sameDay = allocateTripBudget({
      budget: 10000,
      nights: 0,
      hasReturnFlight: false,
    });
    assert.equal(sameDay.hotelBudgetTotal, 0);
    assert.equal(sameDay.flightBudgetTotal, 3500);
  });

  it("sorts flights low-to-high on CHEAPEST and filters within maxBudget", async () => {
    const unsortedFlightPayload = {
      ...sampleFlightPayload,
      items: [
        { ...sampleFlightPayload.items[0], token: "exp", price: 20497 },
        { ...sampleFlightPayload.items[0], token: "cheap", price: 16096 },
        { ...sampleFlightPayload.items[0], token: "mid", price: 17647 },
        { ...sampleFlightPayload.items[1], token: "noprice", price: null },
      ],
    };

    const provider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async () => jsonResponse(unsortedFlightPayload),
    });

    const filtered = await new FlightService(provider).searchFlights(
      makeFlightInput({ sort: "CHEAPEST", maxBudget: 18000 })
    );
    assert.deepEqual(
      filtered.options.map((o) => o.price.amount),
      [16096, 17647]
    );
    assert.equal(
      filtered.warnings.some((w) => w.includes("allocated flight budget")),
      false
    );

    const fallback = await new FlightService(provider).searchFlights(
      makeFlightInput({ sort: "CHEAPEST", maxBudget: 10000 })
    );
    assert.deepEqual(
      fallback.options.map((o) => o.price.amount),
      [16096, 17647, 20497, null]
    );
    assert.ok(fallback.warnings.some((w) => w.includes("allocated flight budget")));
  });

  it("sorts hotels low-to-high by stay cost and filters within maxBudget", async () => {
    const unsortedHotelPayload = {
      ...sampleHotelPayload,
      hotels: [
        { ...sampleHotelPayload.hotels[0], id: "h_exp", name: "Luxury", price: 6500, price_type: "per_night" },
        { ...sampleHotelPayload.hotels[0], id: "h_mid", name: "Mid", price: 3200, price_type: "per_night" },
        { ...sampleHotelPayload.hotels[0], id: "h_low", name: "Budget", price: 1800, price_type: "per_night" },
        { ...sampleHotelPayload.hotels[1], id: "h_null", name: "NoPrice", price: null },
      ],
    };

    const provider = createApiShHotelProvider({
      apiKey: "k",
      fetchImpl: async () => jsonResponse(unsortedHotelPayload),
    });

    // 4 nights: Budget = 7200, Mid = 12800, Luxury = 26000
    const filtered = await new HotelService(provider).searchHotels(
      makeHotelInput({ sort: "price", maxBudget: 14000 })
    );
    assert.deepEqual(
      filtered.hotels.map((h) => h.id),
      ["h_low", "h_mid"]
    );
    assert.equal(filtered.warnings.some((w) => w.includes("allocated stay budget")), false);

    const fallback = await new HotelService(provider).searchHotels(
      makeHotelInput({ sort: "price", maxBudget: 5000 })
    );
    assert.deepEqual(
      fallback.hotels.map((h) => h.id),
      ["h_low", "h_mid", "h_exp", "h_null"]
    );
    assert.ok(fallback.warnings.some((w) => w.includes("allocated stay budget")));
  });

  it("falls back to nearest airport IATA code for non-airport destinations", async () => {
    assert.equal(resolveFlightLocationFallback("Rishikesh"), "DED");
    assert.equal(resolveFlightLocationFallback("Ooty, Tamil Nadu"), "CJB");
    assert.equal(resolveFlightLocationFallback("DEL"), null);

    const seenTo: string[] = [];
    const provider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async (url) => {
        const parsed = new URL(String(url));
        const to = parsed.searchParams.get("to") ?? "";
        seenTo.push(to);
        if (to === "Ooty, Tamil Nadu") {
          return jsonResponse(
            { success: false, error: 'no airport or city matches "Ooty, Tamil Nadu"' },
            { status: 404 }
          );
        }
        return jsonResponse(sampleFlightPayload);
      },
    });

    const res = await new FlightService(provider).searchFlights(
      makeFlightInput({ origin: "Delhi", destination: "Ooty, Tamil Nadu" })
    );
    assert.deepEqual(seenTo, ["Ooty, Tamil Nadu", "CJB"]);
    assert.equal(res.status, "ok");
    assert.ok(res.warnings.some((w) => w.includes("nearest airport (CJB)")));
  });

  it("proactively resolves city names like Goa to GOI instead of Genoa (GOA)", async () => {
    let seenFrom = "";
    let seenTo = "";
    const provider = createApiShFlightProvider({
      apiKey: "k",
      fetchImpl: async (url) => {
        const parsed = new URL(String(url));
        seenFrom = parsed.searchParams.get("from") ?? "";
        seenTo = parsed.searchParams.get("to") ?? "";
        return jsonResponse(sampleFlightPayload);
      },
    });

    const res = await new FlightService(provider).searchFlights(
      makeFlightInput({ origin: "Delhi", destination: "Goa" })
    );
    assert.equal(seenFrom, "DEL");
    assert.equal(seenTo, "GOI");
    assert.equal(res.status, "ok");
  });

  it("interprets WMO weather codes and validates reschedule, variant, and alternative schemas", () => {
    assert.deepEqual(interpretWmoCode(0), { condition: "Clear sky", severity: "clear" });
    assert.deepEqual(interpretWmoCode(63), { condition: "Rain", severity: "rain" });
    assert.deepEqual(interpretWmoCode(95), { condition: "Thunderstorm", severity: "storm" });

    assert.equal(switchVariantInputSchema.safeParse({ variantId: "budget" }).success, true);
    assert.equal(switchVariantInputSchema.safeParse({ variantId: "invalid" }).success, false);
    assert.equal(
      rescheduleInputSchema.safeParse({ flightDelayHours: 4, weatherInterruption: true }).success,
      true
    );
    assert.equal(
      transportAlternativeInputSchema.safeParse({
        origin: "Visakhapatnam",
        destination: "Araku",
        departureDate: "2027-01-10",
        passengers: 2,
      }).success,
      true
    );
  });
});
