import { Router } from "express";
import { isAuth } from "../middleware/isAuth.js";
import {
  getFlightAlternatives,
  searchFlights,
} from "../controllers/flight.controller.js";

const flightRouter = Router();

flightRouter.post("/search", isAuth, searchFlights);
flightRouter.post("/alternatives", isAuth, getFlightAlternatives);

export default flightRouter;
