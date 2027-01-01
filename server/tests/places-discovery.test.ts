import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { placesSearchQuerySchema } from "../src/schemas/places.schema.js";
import {
  searchPlaces,
  stateMatchesFilter,
} from "../src/services/places/places.service.js";
import { TravelProviderError } from "../src/lib/http.js";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Places Discovery service — Worldwide Geoapify", () => {
  const internationalAttractions = [
    {
      query: "Eiffel Tower",
      name: "Eiffel Tower",
      city: "Paris",
      state: "Île-de-France",
      country: "France",
      lat: 48.8584,
      lon: 2.2945,
      nearby: "Louvre Museum",
    },
    {
      query: "Statue of Liberty",
      name: "Statue of Liberty",
      city: "New York",
      state: "New York",
      country: "United States",
      lat: 40.6892,
      lon: -74.0445,
      nearby: "Ellis Island",
    },
    {
      query: "Colosseum",
      name: "Colosseum",
      city: "Rome",
      state: "Lazio",
      country: "Italy",
      lat: 41.8902,
      lon: 12.4922,
      nearby: "Roman Forum",
    },
    {
      query: "Burj Khalifa",
      name: "Burj Khalifa",
      city: "Dubai",
      state: "Dubai",
      country: "United Arab Emirates",
      lat: 25.1972,
      lon: 55.2744,
      nearby: "The Dubai Fountain",
    },
    {
      query: "Sydney Opera House",
      name: "Sydney Opera House",
      city: "Sydney",
      state: "New South Wales",
      country: "Australia",
      lat: -33.8568,
      lon: 151.2153,
      nearby: "Sydney Harbour Bridge",
    },
  ];

  for (const tc of internationalAttractions) {
    it(`resolves '${tc.query}' globally to ${tc.city}, ${tc.country} with no India filter`, async () => {
      let seenGeocodeUrl = "";
      const res = await searchPlaces(
        placesSearchQuerySchema.parse({ q: tc.query, limit: 5, offset: 0 }),
        {
          apiKey: "test_geoapify_key",
          enableImageLookup: false,
          cacheGet: async () => null,
          cacheSet: async () => undefined,
          fetchImpl: async (url) => {
            const u = String(url);
            if (u.includes("/v1/geocode/search")) {
              seenGeocodeUrl = u;
              return jsonRes({
                results: [
                  {
                    place_id: `p_${tc.city}`,
                    name: tc.name,
                    city: tc.city,
                    state: tc.state,
                    country: tc.country,
                    result_type: "amenity",
                    category: "tourism.attraction",
                    lat: tc.lat,
                    lon: tc.lon,
                    rank: { confidence: 0.95, importance: 0.9 },
                  },
                ],
              });
            }
            return jsonRes({
              features: [
                {
                  properties: {
                    place_id: `n_${tc.city}`,
                    name: tc.nearby,
                    city: tc.city,
                    state: tc.state,
                    country: tc.country,
                    categories: ["tourism.attraction"],
                    lat: tc.lat + 0.01,
                    lon: tc.lon + 0.01,
                  },
                },
              ],
            });
          },
        }
      );

      assert.equal(seenGeocodeUrl.includes("countrycode"), false);
      assert.equal(res.mode, "attraction");
      assert.equal(res.resolvedCity, tc.city);
      assert.equal(res.resolvedCountry, tc.country);
      assert.equal(res.primary?.name, tc.name);
      assert.equal(res.primary?.country, tc.country);
      assert.equal(res.results[0]?.name, tc.nearby);
      assert.equal(res.results[0]?.country, tc.country);
    });
  }

  it("resolves Indian attraction 'Gateway of India' to Mumbai, India and deduplicates nearby", async () => {
    const res = await searchPlaces(
      placesSearchQuerySchema.parse({ q: "Gateway of India", limit: 3, offset: 0 }),
      {
        apiKey: "test_geoapify_key",
        enableImageLookup: false,
        cacheGet: async () => null,
        cacheSet: async () => undefined,
        fetchImpl: async (url) => {
          if (String(url).includes("/v1/geocode/search")) {
            return jsonRes({
              results: [
                {
                  place_id: "p_gateway",
                  name: "Gateway of India",
                  city: "Mumbai",
                  state: "Maharashtra",
                  country: "India",
                  result_type: "amenity",
                  category: "tourism.attraction",
                  lat: 18.922,
                  lon: 72.8347,
                  rank: { confidence: 0.95, importance: 0.85 },
                },
              ],
            });
          }
          return jsonRes({
            features: [
              {
                properties: {
                  place_id: "p_gateway",
                  name: "Gateway of India",
                  city: "Mumbai",
                  state: "Maharashtra",
                  country: "India",
                  categories: ["tourism.attraction"],
                },
              },
              {
                properties: {
                  place_id: "p_csmvs",
                  name: "Chhatrapati Shivaji Maharaj Vastu Sangrahalaya",
                  city: "Mumbai",
                  state: "Maharashtra",
                  country: "India",
                  categories: ["entertainment.museum"],
                },
              },
              {
                properties: {
                  place_id: "p_csmvs_dup",
                  name: "Chhatrapati Shivaji Maharaj Vastu Sangrahalaya",
                  city: "Mumbai",
                  state: "Maharashtra",
                  country: "India",
                  categories: ["entertainment.museum"],
                },
              },
              {
                properties: {
                  place_id: "p_marine",
                  name: "Marine Drive",
                  city: "Mumbai",
                  state: "Maharashtra",
                  country: "India",
                  categories: ["tourism.sights"],
                },
              },
            ],
          });
        },
      }
    );

    assert.equal(res.mode, "attraction");
    assert.equal(res.resolvedCity, "Mumbai");
    assert.equal(res.resolvedCountry, "India");
    assert.equal(res.primary?.name, "Gateway of India");
    assert.equal(res.results.length, 1);
    assert.equal(res.pagination.hasMore, true);
    assert.equal(res.pagination.nextOffset, 3);
  });

  it("resolves city searches 'Paris' and 'Mumbai' using bbox rect without country filter", async () => {
    for (const city of [
      {
        q: "Paris",
        state: "Île-de-France",
        country: "France",
        lat: 48.8566,
        lon: 2.3522,
        bbox: { lon1: 2.22, lat1: 48.81, lon2: 2.47, lat2: 48.9 },
        poi: "Louvre Museum",
      },
      {
        q: "Mumbai",
        state: "Maharashtra",
        country: "India",
        lat: 19.076,
        lon: 72.8777,
        bbox: { lon1: 72.77, lat1: 18.89, lon2: 72.98, lat2: 19.27 },
        poi: "Elephanta Caves",
      },
    ]) {
      const res = await searchPlaces(
        placesSearchQuerySchema.parse({ q: city.q, limit: 2, offset: 0 }),
        {
          apiKey: "test_geoapify_key",
          enableImageLookup: false,
          cacheGet: async () => null,
          cacheSet: async () => undefined,
          fetchImpl: async (url) => {
            const u = String(url);
            if (u.includes("/v1/geocode/search")) {
              assert.equal(u.includes("countrycode"), false);
              return jsonRes({
                results: [
                  {
                    place_id: `c_${city.q}`,
                    name: city.q,
                    city: city.q,
                    state: city.state,
                    country: city.country,
                    result_type: "city",
                    lat: city.lat,
                    lon: city.lon,
                    bbox: city.bbox,
                    rank: { confidence: 1, importance: 0.9 },
                  },
                ],
              });
            }
            assert.ok(u.includes("filter=rect"));
            return jsonRes({
              features: [
                {
                  properties: {
                    place_id: `poi_${city.q}_1`,
                    name: city.poi,
                    city: city.q,
                    state: city.state,
                    country: city.country,
                    categories: ["tourism.attraction"],
                  },
                },
              ],
            });
          },
        }
      );

      assert.equal(res.mode, "city");
      assert.equal(res.resolvedCity, city.q);
      assert.equal(res.resolvedCountry, city.country);
      assert.equal(res.results[0]?.name, city.poi);
    }
  });

  it("handles empty matches, cache hits, and missing API key cleanly", async () => {
    const empty = await searchPlaces(
      placesSearchQuerySchema.parse({ q: "ZzzNonExistentPlace999" }),
      {
        apiKey: "k",
        enableImageLookup: false,
        cacheGet: async () => null,
        cacheSet: async () => undefined,
        fetchImpl: async () => jsonRes({ results: [] }),
      }
    );
    assert.equal(empty.mode, "empty");
    assert.equal(empty.resolvedCountry, null);

    const cachedPayload = {
      success: true,
      mode: "city",
      query: "Tokyo",
      resolvedCity: "Tokyo",
      resolvedState: "Tokyo",
      resolvedCountry: "Japan",
      primary: null,
      results: [],
      pagination: { limit: 12, offset: 0, count: 0, hasMore: false, nextOffset: null },
      meta: { provider: "geoapify", cached: false, durationMs: 30 },
    };

    let fetchCalled = false;
    const cached = await searchPlaces(
      placesSearchQuerySchema.parse({ q: "Tokyo" }),
      {
        apiKey: "k",
        cacheGet: async () => JSON.stringify(cachedPayload),
        fetchImpl: async () => {
          fetchCalled = true;
          return jsonRes({});
        },
      }
    );
    assert.equal(fetchCalled, false);
    assert.equal(cached.meta.cached, true);
    assert.equal(cached.resolvedCountry, "Japan");

    await assert.rejects(
      () =>
        searchPlaces(placesSearchQuerySchema.parse({ q: "London" }), {
          apiKey: "",
          cacheGet: async () => null,
        }),
      (err: unknown) => err instanceof TravelProviderError && err.code === "MISSING_API_KEY"
    );
  });

  it("filters results strictly to the requested state when stateFilter is set", async () => {
    assert.equal(stateMatchesFilter("Odisha", "Orissa"), true);
    assert.equal(stateMatchesFilter("Karnataka", "Kerala"), false);

    const res = await searchPlaces(
      placesSearchQuerySchema.parse({
        q: "Kerala, India",
        stateFilter: "Kerala",
        limit: 12,
      }),
      {
        apiKey: "test_key",
        enableImageLookup: false,
        cacheGet: async () => null,
        cacheSet: async () => undefined,
        fetchImpl: async (url) => {
          const u = String(url);
          if (u.includes("/v1/geocode/search")) {
            return jsonRes({
              results: [
                {
                  name: "Kerala",
                  state: "Kerala",
                  country: "India",
                  result_type: "state",
                  lat: 10.8505,
                  lon: 76.2711,
                  rank: { confidence: 0.95, importance: 0.9 },
                },
              ],
            });
          }
          return jsonRes({
            features: [
              {
                properties: {
                  place_id: "kl_1",
                  name: "Munnar Tea Gardens",
                  city: "Munnar",
                  state: "Kerala",
                  country: "India",
                  categories: ["tourism.sights"],
                  lat: 10.0889,
                  lon: 77.0595,
                },
              },
              {
                properties: {
                  place_id: "tn_1",
                  name: "Kanyakumari Beach",
                  city: "Kanyakumari",
                  state: "Tamil Nadu",
                  country: "India",
                  categories: ["beach"],
                  lat: 8.0883,
                  lon: 77.5385,
                },
              },
            ],
          });
        },
      }
    );

    assert.equal(res.results.length, 1);
    assert.equal(res.results[0]?.name, "Munnar Tea Gardens");
  });
});
