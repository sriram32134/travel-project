import type { Request, Response } from "express";
import { placesSearchQuerySchema } from "../schemas/places.schema.js";
import { searchPlaces } from "../services/places/places.service.js";
import { TravelProviderError } from "../lib/http.js";

export const discoverPlaces = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const validation = placesSearchQuerySchema.safeParse(req.query);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid search query",
        errors: validation.error.issues,
      });
    }

    const result = await searchPlaces(validation.data);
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

    console.error("Places discovery error:", error instanceof Error ? error.message : "Unknown error");
    return res.status(500).json({
      success: false,
      message: "Failed to search destinations",
    });
  }
};
