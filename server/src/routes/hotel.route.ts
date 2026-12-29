import { Router } from "express";
import { isAuth } from "../middleware/isAuth.js";
import { searchHotels } from "../controllers/hotel.controller.js";

const hotelRouter = Router();

hotelRouter.post("/search", isAuth, searchHotels);

export default hotelRouter;
