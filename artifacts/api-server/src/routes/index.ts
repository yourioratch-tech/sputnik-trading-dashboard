import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import marketRouter from "./market.js";
import newsRouter from "./news.js";
import sessionRouter from "./session.js";
import tradesRouter from "./trades.js";
import alertsRouter from "./alerts.js";
import watchlistRouter from "./watchlist.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(marketRouter);
router.use(newsRouter);
router.use(sessionRouter);
router.use(tradesRouter);
router.use(alertsRouter);
router.use(watchlistRouter);

export default router;
