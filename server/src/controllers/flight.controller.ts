import type { Request, Response } from "express";
import { flightSearchInputSchema } from "../schemas/flight.schema.js";
import { flightService } from "../services/flights/flight.service.js";
import {
  suggestAlternativeTransport,
  transportAlternativeInputSchema,
} from "../services/flights/flight-alternatives.service.js";
import { TravelProviderError } from "../lib/http.js";

export const searchFlights = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = flightSearchInputSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid flight search parameters",
        errors: validation.error.issues,
      });
    }

    const result = await flightService.searchFlights(validation.data);
    return res.status(200).json(result);
  } catch (error: unknown) {
    if (error instanceof TravelProviderError) {
      return res.status(error.statusCode).json({
        success: false,
        code: error.code,
        message: error.message,
        retryable: error.retryable,
      });
    }

    console.error("Flight search failed:", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({
      success: false,
      message: "Failed to search flights",
    });
  }
};

export const getFlightAlternatives = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = transportAlternativeInputSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid alternative transport parameters",
        errors: validation.error.issues,
      });
    }

    const alternatives = await suggestAlternativeTransport(validation.data);
    return res.status(200).json({
      success: true,
      alternatives,
    });
  } catch (error: unknown) {
    console.error(
      "Alternative transport suggestion failed:",
      error instanceof Error ? error.message : "Unknown error"
    );
    return res.status(500).json({
      success: false,
      message: "Failed to generate alternative transport options",
    });
  }
};
