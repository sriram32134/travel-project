import { redis } from "../config/redis.js";
import { geocodingTool } from "../tools/geocoding.tool.js";
import { mapResultSchema } from "../schemas/map.schema.js";

import type { TripInput } from "../schemas/trip.schema.js";
import type { ImageData } from "../schemas/image.schema.js";
import type { MapData } from "../schemas/map.schema.js";

// Default response when coordinates are unavailable
const emptyCoordinates = {
  lat: null,
  lng: null,
};

// Check whether coordinates are valid global latitude/longitude bounds
export const isValidCoordinates = (
  lat: unknown,
  lng: unknown
): boolean => {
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
};

// Get coordinates with Redis caching
const getCoordinates = async (
  place: string,
  destination: string
) => {

  // Skip generic activities without specific locations
  const genericActivities =
    /^(check[- ]?in|check[- ]?out|departure|arrival|breakfast|lunch|dinner|rest|free time|local restaurant|local goan restaurant)\b/i;

  if (genericActivities.test(place.trim())) {
    console.log("Skipping generic activity:", place);

    return emptyCoordinates;
  }

  // Create a unique global Redis cache key
  const key = `geo:global:${destination}:${place}`
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

  try {

    // Step 1: Check Redis cache
    const cached = await redis.get(key);

    if (cached) {
      const coordinates = JSON.parse(cached);

      // Validate cached coordinates
      if (
        isValidCoordinates(
          coordinates.lat,
          coordinates.lng
        )
      ) {
        console.log("Map Cache Hit:", place);

        return {
          lat: coordinates.lat,
          lng: coordinates.lng,
        };
      }

      // Delete incorrect cached coordinates
      await redis.del(key);
    }

    // Step 2: Fetch fresh coordinates from Geoapify
    console.log("Searching coordinates:", place);

    const result = await geocodingTool.invoke({
      place,
      destination,
    });

    // Step 3: Reject invalid coordinates
    if (!isValidCoordinates(result.lat, result.lng)) {

      console.log("Invalid or unavailable location:", place);

      return emptyCoordinates;
    }

    const coordinates = {
      lat: result.lat,
      lng: result.lng,
    };

    // Step 4: Cache valid coordinates for 7 days
    await redis.set(
      key,
      JSON.stringify(coordinates),
      "EX",
      604800
    );

    console.log("Coordinates found:", {
      place,
      country: result.country,
      lat: coordinates.lat,
      lng: coordinates.lng,
    });

    return coordinates;

  } catch (error) {

    console.error(
      "Location search failed:",
      place,
      error
    );

    return emptyCoordinates;
  }
};

// Map Agent
export const mapAgent = async (
  input: TripInput,
  imageData: ImageData
): Promise<MapData> => {

  console.log("Generating map coordinates");

  const itinerary = [];

  // Loop through each day of the itinerary
  for (const day of imageData.itinerary) {

    const activities = [];

    // Loop through each activity
    for (const activity of day.activities) {

      // Get coordinates from Redis or Geoapify
      const coordinates = await getCoordinates(
        activity.placeName,
        input.destination
      );

      // Merge coordinates with existing activity data
      activities.push({
        ...activity,
        ...coordinates,
      });
    }

    // Add updated activities to the day
    itinerary.push({
      ...day,
      activities,
    });
  }

  console.log("Map coordinates generated successfully");

  // Validate final response before returning
  return mapResultSchema.parse({
    ...imageData,
    itinerary,
  });
};