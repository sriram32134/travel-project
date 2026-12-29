import "dotenv/config";
import { tool } from "@langchain/core/tools";
import { z } from "zod";

export const geocodingTool = tool(
  async ({ place, destination }) => {

    // Search tourist places within India only
    const params = new URLSearchParams({
      text: `${place}, ${destination}, India`,
      apiKey: process.env.GEOAPIFY_API_KEY!,
      format: "json",
      limit: "5",
      filter: "countrycode:in",
    });

    const response = await fetch(
      `https://api.geoapify.com/v1/geocode/search?${params}`
    );

    if (!response.ok) {
      throw new Error("Geocoding failed");
    }

    const data = await response.json();

    // Find a reliable matching location
    const location = data.results.find((item: any) => {
      const name = item.name?.toLowerCase().trim();

      return (
        item.country_code === "in" &&
        name === place.toLowerCase().trim() &&
        item.rank?.confidence >= 0.5 &&
        item.result_type !== "city"
      );
    });

    // Never return incorrect fallback coordinates
    if (!location) {
      return {
        lat: null,
        lng: null,
      };
    }

    console.log("Location found:", {
      place,
      address: location.formatted,
      lat: location.lat,
      lng: location.lon,
    });

    return {
      lat: location.lat,
      lng: location.lon,
    };
  },
  {
    name: "geocoding_tool",
    description: "Get coordinates of tourist places in India",
    schema: z.object({
      place: z.string(),
      destination: z.string(),
    }),
  }
);