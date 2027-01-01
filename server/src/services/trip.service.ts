import { tripGraph } from "../graph/trip.graph.js";
import type {
  RescheduleRequestInput,
  TripInput,
} from "../schemas/trip.schema.js";
import type { TripTravelSelections } from "../schemas/travel-selections.schema.js";
import type { ResearchData } from "../schemas/research.schema.js";
import type { MapData } from "../schemas/map.schema.js";
import {
  generateItineraryVariants,
  type TripItineraryVariant,
  type VariantId,
} from "../agents/variants.agent.js";
import { rescheduleTripItinerary } from "../agents/reschedule.agent.js";
import { getTripWeatherReport } from "./weather/weather.service.js";
import { prisma } from "../config/prisma.js";
import type { Prisma, Trip } from "../generated/prisma/client.js";

export const generateTrip = async (
  input: TripInput,
  userId: string
) => {

  console.log("Starting trip generation");

  // 1. Execute primary 5-agent LangGraph workflow
  const result = await tripGraph.invoke({
    input,
  });

  // 2. Generate 3 itinerary variants (Budget Saver, Balanced Explorer, Relaxed & Scenic)
  const variants = await generateItineraryVariants(
    input,
    result.research,
    result.map
  );

  // 3. Combine generated data
  const tripData = {
    ...result.research,
    ...result.itinerary,
    ...result.map,
    variants,
    activeVariantId: "balanced" as VariantId,
  };

  // 3. Save trip in PostgreSQL
  const trip = await prisma.trip.create({
    data: {
      title: tripData.title,
      origin: input.origin,
      destination: input.destination,

      startDate: new Date(input.startDate),
      endDate: new Date(input.endDate),

      travellers: input.travellers,
      budget: input.budget,

      preferences: {
        style: input.style,
        interests: input.interests,
        notes: input.notes ?? "",
      },

      itinerary: tripData as unknown as Prisma.InputJsonValue,

      userId,
    },
  });

  console.log("Trip saved successfully");

  // 4. Return frontend-friendly response
  return {
    ...tripData,

    id: trip.id,
    origin: trip.origin,
    destination: trip.destination,

    startDate: input.startDate,
    endDate: input.endDate,

    travellers: trip.travellers,
    budget: Number(trip.budget),
    currency: trip.currency,
    style: input.style,

    createdAt: trip.createdAt.toISOString(),
  };
};


// Convert database trip into frontend-compatible format
const formatTrip = (trip: Trip) => {

  const tripData = trip.itinerary;

  // Validate stored itinerary
  if (
    !tripData ||
    typeof tripData !== "object" ||
    Array.isArray(tripData)
  ) {
    throw new Error("Invalid saved trip data");
  }

  const prefs =
    trip.preferences &&
    typeof trip.preferences === "object" &&
    !Array.isArray(trip.preferences)
      ? (trip.preferences as Record<string, unknown>)
      : {};
  const style =
    prefs.style === "Budget" ||
    prefs.style === "Comfortable" ||
    prefs.style === "Luxury"
      ? prefs.style
      : undefined;

  return {
    ...tripData,

    id: trip.id,
    title: trip.title,
    origin: trip.origin,
    destination: trip.destination,

    startDate: trip.startDate.toISOString().slice(0, 10),
    endDate: trip.endDate.toISOString().slice(0, 10),

    travellers: trip.travellers,

    // Convert Prisma Decimal into JavaScript number
    budget: Number(trip.budget),

    currency: trip.currency,
    style,
    createdAt: trip.createdAt.toISOString(),
  };
};

// Get all trips belonging to the logged-in user
export const getUserTrips = async (userId: string) => {

  const trips = await prisma.trip.findMany({
    where: {
      userId,
    },

    orderBy: {
      createdAt: "desc",
    },
  });

  return trips.map(formatTrip);
};

// Get a single trip
export const getTripById = async (
  tripId: string,
  userId: string
) => {

  const trip = await prisma.trip.findFirst({
    where: {
      id: tripId,
      userId,
    },
  });

  if (!trip) {
    return null;
  }

  return formatTrip(trip);
};

// Delete a trip belonging to the logged-in user
export const deleteUserTrip = async (
  tripId: string,
  userId: string
) => {

  const result = await prisma.trip.deleteMany({
    where: {
      id: tripId,
      userId,
    },
  });

  return result.count > 0;
};

// Persist flight & hotel options/selections inside existing Trip.itinerary JSON
// without altering the generated itinerary or requiring a Prisma migration.
export const saveTripTravelSelections = async (
  tripId: string,
  userId: string,
  travelSelections: TripTravelSelections
) => {
  const trip = await prisma.trip.findFirst({
    where: {
      id: tripId,
      userId,
    },
  });

  if (!trip) {
    return null;
  }

  const existingData =
    trip.itinerary &&
    typeof trip.itinerary === "object" &&
    !Array.isArray(trip.itinerary)
      ? (trip.itinerary as Record<string, unknown>)
      : {};

  const updated = await prisma.trip.update({
    where: {
      id: trip.id,
    },
    data: {
      itinerary: {
        ...existingData,
        travelSelections,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  return formatTrip(updated);
};

export const getMatchingPackages = async (
  tripId: string,
  userId: string
) => {

  // Get user's trip
  const trip = await prisma.trip.findFirst({
    where: {
      id: tripId,
      userId,
    },
  });

  if (!trip) {
    return null;
  }

  // Calculate days and nights
  const nights = Math.round(
    (trip.endDate.getTime() - trip.startDate.getTime()) /
    (1000 * 60 * 60 * 24)
  );

  const days = nights + 1;

  // Find matching packages
  const packages = await prisma.travelPackage.findMany({
    where: {
      origin: {
        equals: trip.origin.trim(),
        mode: "insensitive",
      },

      destination: {
        equals: trip.destination.trim(),
        mode: "insensitive",
      },

      days,
      nights,

      isActive: true,

      currency: trip.currency,

      minTravellers: {
        lte: trip.travellers,
      },

      maxTravellers: {
        gte: trip.travellers,
      },
    },
  });

  // Calculate total package price
  const matchedPackages = packages.map((pkg) => {

    const price = Number(pkg.price);

    const totalPrice =
      pkg.pricingType === "PER_PERSON"
        ? price * trip.travellers
        : price;

    return {
      ...pkg,
      price,
      totalPrice,
    };

  });

  // Filter packages according to user's budget
  return matchedPackages
    .filter(
      (pkg) => pkg.totalPrice <= Number(trip.budget)
    )
    .sort(
      (a, b) => a.totalPrice - b.totalPrice
    );

};

export const switchTripVariant = async (
  tripId: string,
  userId: string,
  variantId: VariantId
) => {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
  });
  if (!trip) return null;

  const existingData =
    trip.itinerary &&
    typeof trip.itinerary === "object" &&
    !Array.isArray(trip.itinerary)
      ? (trip.itinerary as Record<string, unknown>)
      : {};

  const variants = Array.isArray(existingData.variants)
    ? (existingData.variants as TripItineraryVariant[])
    : [];
  const target = variants.find((v) => v.id === variantId);
  if (!target) {
    throw new Error(`Itinerary variant "${variantId}" not found for this trip`);
  }

  const updated = await prisma.trip.update({
    where: { id: trip.id },
    data: {
      itinerary: {
        ...existingData,
        activeVariantId: target.id,
        estimated: target.estimated,
        budgetBreakdown: target.budgetBreakdown,
        itinerary: target.itinerary,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  return formatTrip(updated);
};

export const getTripWeather = async (tripId: string, userId: string) => {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
  });
  if (!trip) return null;

  const existingData =
    trip.itinerary &&
    typeof trip.itinerary === "object" &&
    !Array.isArray(trip.itinerary)
      ? (trip.itinerary as Record<string, unknown>)
      : {};

  const itinerary = Array.isArray(existingData.itinerary)
    ? (existingData.itinerary as MapData["itinerary"])
    : [];
  const firstPoint = itinerary
    .flatMap((d) => d.activities ?? [])
    .find((a) => typeof a.lat === "number" && typeof a.lng === "number");

  return getTripWeatherReport({
    destination: trip.destination,
    startDate: trip.startDate.toISOString().slice(0, 10),
    endDate: trip.endDate.toISOString().slice(0, 10),
    fallbackCoords:
      firstPoint && firstPoint.lat !== null && firstPoint.lng !== null
        ? { lat: firstPoint.lat, lng: firstPoint.lng }
        : null,
  });
};

export const rescheduleTrip = async (
  tripId: string,
  userId: string,
  request: RescheduleRequestInput
) => {
  const trip = await prisma.trip.findFirst({
    where: { id: tripId, userId },
  });
  if (!trip) return null;

  const existingData =
    trip.itinerary &&
    typeof trip.itinerary === "object" &&
    !Array.isArray(trip.itinerary)
      ? (trip.itinerary as Record<string, unknown>)
      : {};

  const prefs =
    trip.preferences &&
    typeof trip.preferences === "object" &&
    !Array.isArray(trip.preferences)
      ? (trip.preferences as Record<string, unknown>)
      : {};

  const style =
    prefs.style === "Budget" ||
    prefs.style === "Comfortable" ||
    prefs.style === "Luxury"
      ? prefs.style
      : "Comfortable";

  const tripInput: TripInput = {
    origin: trip.origin,
    destination: trip.destination,
    startDate: trip.startDate.toISOString().slice(0, 10),
    endDate: trip.endDate.toISOString().slice(0, 10),
    travellers: trip.travellers,
    budget: Number(trip.budget),
    style,
    interests: Array.isArray(prefs.interests)
      ? prefs.interests.filter((x): x is string => typeof x === "string")
      : [],
    notes: typeof prefs.notes === "string" ? prefs.notes : "",
  };

  const research: ResearchData = {
    summary: typeof existingData.summary === "string" ? existingData.summary : "",
    highlights: Array.isArray(existingData.highlights)
      ? (existingData.highlights as string[])
      : [],
    attractions: Array.isArray(existingData.attractions)
      ? (existingData.attractions as string[])
      : [],
    stays: Array.isArray(existingData.stays)
      ? (existingData.stays as string[])
      : [],
    food: Array.isArray(existingData.food)
      ? (existingData.food as string[])
      : [],
    transport: Array.isArray(existingData.transport)
      ? (existingData.transport as string[])
      : [],
    tips: Array.isArray(existingData.tips)
      ? (existingData.tips as string[])
      : [],
    sources: Array.isArray(existingData.sources)
      ? (existingData.sources as ResearchData["sources"])
      : [],
  };

  const currentItinerary = Array.isArray(existingData.itinerary)
    ? (existingData.itinerary as MapData["itinerary"])
    : [];

  const rescheduled = await rescheduleTripItinerary({
    tripInput,
    research,
    currentItinerary,
    request,
  });

  const activeVariantId =
    existingData.activeVariantId === "budget" ||
    existingData.activeVariantId === "relaxed"
      ? existingData.activeVariantId
      : ("balanced" as VariantId);

  const existingVariants = Array.isArray(existingData.variants)
    ? (existingData.variants as TripItineraryVariant[])
    : [];

  const updatedVariants = existingVariants.map((variant) =>
    variant.id === activeVariantId
      ? {
          ...variant,
          estimated: rescheduled.estimated,
          budgetBreakdown: rescheduled.budgetBreakdown,
          itinerary: rescheduled.itinerary,
        }
      : variant
  );

  const updated = await prisma.trip.update({
    where: { id: trip.id },
    data: {
      itinerary: {
        ...existingData,
        estimated: rescheduled.estimated,
        budgetBreakdown: rescheduled.budgetBreakdown,
        itinerary: rescheduled.itinerary,
        ...(updatedVariants.length > 0 ? { variants: updatedVariants } : {}),
        rescheduleInfo: rescheduled.rescheduleInfo,
      } as unknown as Prisma.InputJsonValue,
    },
  });

  return {
    trip: formatTrip(updated),
    weather: rescheduled.weather,
  };
};