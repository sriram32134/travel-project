import type { Request, Response } from "express";
import { redis } from "../config/redis.js";
import {
  rescheduleInputSchema,
  switchVariantInputSchema,
  tripInputSchema,
} from "../schemas/trip.schema.js";
import { tripTravelSelectionsSchema } from "../schemas/travel-selections.schema.js";

import {
  generateTrip,
  getUserTrips,
  getTripById,
  deleteUserTrip,
  getMatchingPackages,
  saveTripTravelSelections,
  switchTripVariant,
  getTripWeather,
  rescheduleTrip,
} from "../services/trip.service.js";



// Generate Trip
export const createTrip = async (
  req: Request,
  res: Response
) => {

  try {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = tripInputSchema.safeParse(
      req.body
    );

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid trip details",
        errors: validation.error.issues,
      });
    }

    // Generate and save trip
    const trip = await generateTrip(
      validation.data,
      req.user.id
    );

    // Invalidate user's trips cache
    try {

      await redis.del(`trips:${req.user.id}`);

    } catch (error) {

      console.error("Cache delete error:", error);

    }

    return res.status(201).json({
      success: true,
      message: "Trip generated successfully",
      trip,
    });

  } catch (error) {

    console.error("Trip generation failed:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to generate trip",
    });

  }
};


// Get all saved trips
export const getMyTrips = async (
  req: Request,
  res: Response
) => {

  try {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    // User-specific cache key
    const cacheKey = `trips:${req.user.id}`;

    // Check Redis cache
    try {

      const cachedTrips = await redis.get(cacheKey);

      if (cachedTrips) {

        console.log("Trips Cache Hit");

        return res.status(200).json({
          success: true,
          trips: JSON.parse(cachedTrips),
        });

      }

    } catch (error) {

      console.error("Cache read error:", error);

    }

    console.log("Trips Cache Miss");

    // Fetch trips from PostgreSQL
    const trips = await getUserTrips(req.user.id);

    // Save trips in Redis for 10 minutes
    try {

      await redis.set(
        cacheKey,
        JSON.stringify(trips),
        "EX",
        600
      );

    } catch (error) {

      console.error("Cache write error:", error);

    }

    return res.status(200).json({
      success: true,
      trips,
    });

  } catch (error) {

    console.error("Get trips error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch trips",
    });

  }
};


// Get single trip details
export const getSingleTrip = async (
  req: Request,
  res: Response
) => {

  try {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string" || !id) {
      return res.status(400).json({
        success: false,
        message: "Invalid trip ID",
      });
    }

    const trip = await getTripById(
      id,
      req.user.id
    );

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: "Trip not found",
      });
    }

    return res.status(200).json({
      success: true,
      trip,
    });

  } catch (error) {

    console.error("Get trip error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch trip",
    });

  }
};


// Delete saved trip
export const deleteTrip = async (
  req: Request,
  res: Response
) => {

  try {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const { id } = req.params;

    if (typeof id !== "string" || !id) {
      return res.status(400).json({
        success: false,
        message: "Invalid trip ID",
      });
    }

    const deleted = await deleteUserTrip(
      id,
      req.user.id
    );

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Trip not found",
      });
    }

    // Invalidate user's trips cache
    try {

      await redis.del(`trips:${req.user.id}`);

    } catch (error) {

      console.error("Cache delete error:", error);

    }

    return res.status(200).json({
      success: true,
      message: "Trip deleted successfully",
    });

  } catch (error) {

    console.error("Delete trip error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete trip",
    });

  }
};


export const getTripPackages = async (
  req: Request,
  res: Response
) => {

  try {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const tripId = req.params.id;

    if (typeof tripId !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid trip ID",
      });
    }

    const packages = await getMatchingPackages(
      tripId,
      req.user.id
    );

    if (packages === null) {
      return res.status(404).json({
        success: false,
        message: "Trip not found",
      });
    }

    return res.status(200).json({
      success: true,
      packages,
    });

  } catch (error) {

    console.error("Get matching packages error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch matching packages",
    });

  }

};


// Save or update selected flights & hotels for a trip
export const updateTripTravelSelections = async (
  req: Request,
  res: Response
) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const tripId = req.params.id;
    if (typeof tripId !== "string" || !tripId) {
      return res.status(400).json({
        success: false,
        message: "Invalid trip ID",
      });
    }

    const validation = tripTravelSelectionsSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid travel selection data",
        errors: validation.error.issues,
      });
    }

    const trip = await saveTripTravelSelections(
      tripId,
      req.user.id,
      validation.data
    );

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: "Trip not found",
      });
    }

    // Invalidate user's trips cache
    try {
      await redis.del(`trips:${req.user.id}`);
    } catch (error) {
      console.error("Cache delete error:", error);
    }

    return res.status(200).json({
      success: true,
      message: "Travel selections saved",
      trip,
    });
  } catch (error) {
    console.error("Update travel selections error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to save travel selections",
    });
  }
};

// Switch active itinerary variant (budget / balanced / relaxed)
export const selectTripVariant = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const tripId = req.params.id;
    if (typeof tripId !== "string" || !tripId) {
      return res.status(400).json({ success: false, message: "Invalid trip ID" });
    }

    const validation = switchVariantInputSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid itinerary variant",
        errors: validation.error.issues,
      });
    }

    const trip = await switchTripVariant(
      tripId,
      req.user.id,
      validation.data.variantId
    );
    if (!trip) {
      return res.status(404).json({ success: false, message: "Trip not found" });
    }

    try {
      await redis.del(`trips:${req.user.id}`);
    } catch (error) {
      console.error("Cache delete error:", error);
    }

    return res.status(200).json({
      success: true,
      trip,
    });
  } catch (error) {
    console.error("Switch variant error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to switch itinerary variant",
    });
  }
};

// Get live weather forecast for all trip dates
export const fetchTripWeather = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const tripId = req.params.id;
    if (typeof tripId !== "string" || !tripId) {
      return res.status(400).json({ success: false, message: "Invalid trip ID" });
    }

    const weather = await getTripWeather(tripId, req.user.id);
    if (!weather) {
      return res.status(404).json({ success: false, message: "Trip not found" });
    }

    return res.status(200).json({
      success: true,
      weather,
    });
  } catch (error) {
    console.error("Fetch weather error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch live weather forecast",
    });
  }
};

// Reschedule itinerary across all dates for flight delay or weather interruption
export const rescheduleTripPlan = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }
    const tripId = req.params.id;
    if (typeof tripId !== "string" || !tripId) {
      return res.status(400).json({ success: false, message: "Invalid trip ID" });
    }

    const validation = rescheduleInputSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid reschedule parameters",
        errors: validation.error.issues,
      });
    }

    const result = await rescheduleTrip(tripId, req.user.id, validation.data);
    if (!result) {
      return res.status(404).json({ success: false, message: "Trip not found" });
    }

    try {
      await redis.del(`trips:${req.user.id}`);
    } catch (error) {
      console.error("Cache delete error:", error);
    }

    return res.status(200).json({
      success: true,
      message: "Itinerary rescheduled within budget",
      trip: result.trip,
      weather: result.weather,
    });
  } catch (error) {
    console.error("Reschedule trip error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to reschedule trip itinerary",
    });
  }
};