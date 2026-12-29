import { Router } from "express";
import { isAuth } from "../middleware/isAuth.js";
import { searchFlights } from "../controllers/flight.controller.js";

const flightRouter = Router();

flightRouter.post("/search", isAuth, searchFlights);

export default flightRouter;
