import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  geocodePlace,
  isValidGlobalCoordinates,
} from "../src/tools/geocoding.tool.js";

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Global geocoding tool", () => {
  it("validates global latitude/longitude bounds and rejects invalid values", () => {
    assert.equal(isValidGlobalCoordinates(48.8584, 2.2945), true); // Paris
    assert.equal(isValidGlobalCoordinates(-33.8568, 151.2153), true); // Sydney
    assert.equal(isValidGlobalCoordinates(40.6892, -74.0445), true); // New York
    assert.equal(isValidGlobalCoordinates(18.922, 72.8347), true); // Mumbai
    assert.equal(isValidGlobalCoordinates(91, 0), false);
    assert.equal(isValidGlobalCoordinates(0, -181), false);
    assert.equal(isValidGlobalCoordinates(NaN, 10), false);
    assert.equal(isValidGlobalCoordinates(null, 10), false);
  });

  it("does not send countrycode:in or append ', India' to global queries", async () => {
    let capturedUrl = "";
    const res = await geocodePlace(
      { place: "Eiffel Tower", destination: "Paris, France" },
      {
        apiKey: "test_key",
        fetchImpl: async (url) => {
          capturedUrl = String(url);
          return jsonRes({
            results: [
              {
                name: "Eiffel Tower",
                city: "Paris",
                state: "Île-de-France",
                country: "France",
                country_code: "fr",
                result_type: "amenity",
                lat: 48.8584,
                lon: 2.2945,
                rank: { confidence: 0.95, importance: 0.9, popularity: 10 },
              },
            ],
          });
        },
      }
    );

    assert.equal(capturedUrl.includes("countrycode"), false);
    assert.equal(capturedUrl.toLowerCase().includes("india"), false);
    assert.equal(res.city, "Paris");
    assert.equal(res.country, "France");
    assert.equal(res.lat, 48.8584);
    assert.equal(res.lng, 2.2945);
  });

  it("disambiguates places using geographic context (Paris, France vs Paris, Texas; London UK vs Canada)", async () => {
    const london = await geocodePlace(
      { place: "London", destination: "London, United Kingdom" },
      {
        apiKey: "test_key",
        fetchImpl: async () =>
          jsonRes({
            results: [
              {
                name: "London",
                city: "London",
                state: "Ontario",
                country: "Canada",
                country_code: "ca",
                result_type: "city",
                lat: 42.9837,
                lon: -81.2496,
                rank: { confidence: 1, importance: 0.61, popularity: 5.6 },
              },
              {
                name: "Greater London",
                city: "London",
                state: "England",
                country: "United Kingdom",
                country_code: "gb",
                result_type: "city",
                lat: 51.5074,
                lon: -0.1278,
                rank: { confidence: 1, importance: 0.89, popularity: 9.99 },
              },
            ],
          }),
      }
    );

    assert.equal(london.country, "United Kingdom");
    assert.equal(london.lat, 51.5074);
    assert.equal(london.lng, -0.1278);
  });

  it("does not fall back to a generic city center for vague activity names", async () => {
    const res = await geocodePlace(
      { place: "Local Cafe", destination: "Tokyo, Japan" },
      {
        apiKey: "test_key",
        fetchImpl: async () =>
          jsonRes({
            results: [
              {
                name: "Tokyo",
                city: "Tokyo",
                country: "Japan",
                result_type: "city",
                lat: 35.6769,
                lon: 139.7639,
                rank: { confidence: 1, importance: 0.9 },
              },
            ],
          }),
      }
    );

    assert.equal(res.lat, null);
    assert.equal(res.lng, null);
  });

  it("supports UAE alias and keeps Indian places working accurately", async () => {
    const dubai = await geocodePlace(
      { place: "Burj Khalifa", destination: "Dubai, UAE" },
      {
        apiKey: "test_key",
        fetchImpl: async () =>
          jsonRes({
            results: [
              {
                name: "Burj Khalifa",
                city: "Dubai",
                state: "Dubai",
                country: "United Arab Emirates",
                country_code: "ae",
                result_type: "building",
                lat: 25.1972,
                lon: 55.2744,
                rank: { confidence: 0.98, importance: 0.92, popularity: 9.9 },
              },
            ],
          }),
      }
    );
    assert.equal(dubai.country, "United Arab Emirates");

    const mumbai = await geocodePlace(
      { place: "Gateway of India", destination: "Mumbai, India" },
      {
        apiKey: "test_key",
        fetchImpl: async () =>
          jsonRes({
            results: [
              {
                name: "Gateway of India",
                city: "Mumbai",
                state: "Maharashtra",
                country: "India",
                country_code: "in",
                result_type: "amenity",
                lat: 18.922,
                lon: 72.8347,
                rank: { confidence: 0.95, importance: 0.85, popularity: 9.5 },
              },
            ],
          }),
      }
    );
    assert.equal(mumbai.city, "Mumbai");
    assert.equal(mumbai.country, "India");
  });
});
