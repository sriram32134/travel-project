import { tripGraph } from "../graph/trip.graph.js";
import type { TripInput } from "../schemas/trip.schema.js";
import type { TripTravelSelections } from "../schemas/travel-selections.schema.js";
import { prisma } from "../config/prisma.js";
import type { Prisma, Trip } from "../generated/prisma/client.js";

export const generateTrip = async (
  input: TripInput,
  userId: string
) => {

  console.log("Starting trip generation");

  // 1. Execute all AI agents using LangGraph
  const result = await tripGraph.invoke({
    input,
  });

  // 2. Combine generated data
  const tripData = {
    ...result.research,
    ...result.itinerary,
    ...result.map,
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

      itinerary: tripData,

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