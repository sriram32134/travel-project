import { Router } from "express";
import { isAuth } from "../middleware/isAuth.js";
import { placesLimiter } from "../middleware/rateLimit.js";
import { discoverPlaces } from "../controllers/places.controller.js";

const placesRouter = Router();

placesRouter.get("/search", isAuth, placesLimiter, discoverPlaces);

export default placesRouter;
