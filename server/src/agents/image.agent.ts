import { imageTool } from "../tools/image.tool.js";
import { redis } from "../config/redis.js";

import { imageResultSchema } from "../schemas/image.schema.js";

import type { ImageData } from "../schemas/image.schema.js";
import type { TripInput } from "../schemas/trip.schema.js";
import type { BudgetData } from "../schemas/budget.schema.js";


// Maximum individual tourist place searches
const MAX_IMAGES = 5;

// Normalize place names
const normalize = (value: string) =>
  value.normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[‐‑–—]/g, "-")
    .replace(/\s+/g, "-");

// Block unsuitable image providers
const blockedDomains = [
  "instagram.com", "cdninstagram.com",
  "facebook.com", "fbcdn.net", "fbsbx.com",
  "pinterest.com", "pinimg.com",
  "istockphoto.com", "shutterstock.com",
  "gettyimages.com", "alamy.com",
  "dreamstime.com", "depositphotos.com",
  "tiktok.com", "youtube.com", "ytimg.com",
];

// Validate image URL
const isValidImage = (value: unknown): value is string => {

  if (typeof value !== "string") return false;

  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !blockedDomains.some(
        (domain) =>
          url.hostname === domain ||
          url.hostname.endsWith(`.${domain}`)
      ) &&
      !/crawler|tracking|pixel|placeholder/i.test(url.pathname)
    );

  } catch {
    return false;
  }
};

// Skip generic places and transport activities
const isTouristPlace = (place: string) => {

  const name = normalize(place).replace(/-/g, " ");

  return !!name &&
    !/\b(hotel|guesthouse|hostel|homestay|restaurant|cafe|shacks?|eatery|airport|flight|taxi|breakfast|lunch|dinner|check in|check out|railway station|bus stand|lobby|reception)\b/i.test(name) &&
    !/^local\b/i.test(name);
};

// Give recognizable attractions higher priority
const priority = (place: string) =>
  /\b(beach|fort|waterfalls?|temple|church|cathedral|basilica|museum|sanctuary|palace|lake|mountain|monument|national park|market|garden|viewpoint|cave|island|zoo|wildlife)\b/i
    .test(normalize(place).replace(/-/g, " ")) ? 2 : 1;

// Fetch and cache an image
const getImage = async (
  place: string,
  destination: string
): Promise<string> => {

  const key = `image:${normalize(destination)}:${normalize(place)}`;

  // 1. Check Redis cache
  const cached = await redis.get(key).catch(() => null);

  if (isValidImage(cached)) {
    console.log("Image Cache Hit:", place);
    return cached;
  }

  try {

    // 2. Search image using Tavily
    console.log("Searching image:", place);

    const response = await imageTool.invoke({
      query: `${place}, ${destination} tourist photography`,
    });

    // 3. Select first valid image
    const imageUrl = (response.images ?? [])
      .map((image: { url: string } | string) =>
        typeof image === "string" ? image : image.url
      )
      .find(isValidImage) || "";

    // 4. Cache image for 24 hours
    if (imageUrl) {
      await redis.set(key, imageUrl, "EX", 86400)
        .catch(() => console.warn("Image cache unavailable"));
    }

    return imageUrl;

  } catch (error) {

    console.error("Image search failed:", place, error);

    return "";
  }
};

// Main Image Agent
export const imageAgent = async (
  input: TripInput,
  budgetData: BudgetData
): Promise<ImageData> => {

  console.log("Generating trip images");

  // 1. Fetch destination cover image
  let coverImage = await getImage(
    input.destination,
    input.destination
  );

  // 2. Extract tourist places from each day
  const dailyPlaces = budgetData.itinerary.map((day) =>
    day.activities
      .map((activity) => activity.placeName)
      .filter((place) =>
        isTouristPlace(place) &&
        normalize(place) !== normalize(input.destination)
      )
      .sort((a, b) => priority(b) - priority(a))
  );

  // 3. Select one unique attraction from each day
  const selected = new Map<string, string>();

  for (const places of dailyPlaces) {

    if (selected.size >= MAX_IMAGES) break;

    const place = places.find(
      (item) => !selected.has(normalize(item))
    );

    if (place) selected.set(normalize(place), place);
  }

  // Fill remaining image slots
  for (const place of dailyPlaces.flat()) {

    if (selected.size >= MAX_IMAGES) break;

    selected.set(normalize(place), place);
  }

  // 4. Fetch selected tourist place images
  const images = new Map<string, string>();

  for (const [key, place] of selected) {

    const image = await getImage(place, input.destination);

    if (image) images.set(key, image);
  }

  // 5. Fallback if cover image is unavailable
  coverImage ||= images.values().next().value ?? "";

  // 6. Add images to activities
  const itinerary = budgetData.itinerary.map((day) => ({
    ...day,
    activities: day.activities.map((activity) => ({
      ...activity,
      imageUrl:
        images.get(normalize(activity.placeName)) || coverImage,
    })),
  }));

  console.log("Trip images generated successfully");

  // 7. Validate final response
  return imageResultSchema.parse({
    ...budgetData,
    coverImage,
    itinerary,
  });
};

/*
  IMAGE AGENT FLOW

         Trip Input + Budget Data
                    |
           Extract Tourist Places
                    |
           Select 5 Unique Places
                    |
               Redis Cache
               /         \
             HIT         MISS
              |            |
         Cached URL    Tavily Search
              |            |
              |       Filter Image URLs
              |            |
              |        Cache Image
               \          /
                Image URLs
                    |
          Add Images to Itinerary
                    |
               Image Data
*/

