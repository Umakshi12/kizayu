import cors from "cors";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { APP_NAME, CORS_ORIGINS, IS_PROD } from "./config";
import { requireAuth } from "./auth";
import { errorHandler } from "./util";
import { authRouter } from "./routes/auth";
import { circlesRouter } from "./routes/circles";
import { socialRouter } from "./routes/social";
import { dayRouter } from "./routes/day";
import { healthRouter } from "./routes/health";
import { doctorsRouter } from "./routes/doctors";
import { gamesRouter } from "./routes/games";
import { chatRouter } from "./routes/chat";
import { safetyRouter } from "./routes/safety";
import { uploadsRouter } from "./routes/uploads";
import { notificationsRouter } from "./routes/notifications";
import { premiumRouter } from "./routes/premium";
import { supportRouter } from "./routes/support";
import { moderationRouter } from "./routes/moderation";
import { legalRouter } from "./routes/legal";
import { listsRouter } from "./routes/lists";
import { emergencyRouter } from "./routes/emergency";
import { sosPublicRouter, sosRouter } from "./routes/sos";
import { activitiesRouter } from "./routes/activities";
import { prefsRouter } from "./routes/prefs";
import { habitsRouter } from "./routes/habits";
import { checkinsRouter } from "./routes/checkins";
import { eventsRouter } from "./routes/events";
import { challengesRouter } from "./routes/challenges";
import { choresRouter } from "./routes/chores";
import { albumsRouter } from "./routes/albums";
import { brainRouter } from "./routes/brain";
import { studyRouter } from "./routes/study";
import { buddyRouter } from "./routes/buddy";
import { meetingsPublicRouter, meetingsRouter } from "./routes/meetings";
import { homeRouter } from "./routes/home";
import { expensesPublicRouter, expensesRouter } from "./routes/expenses";
import { foodRouter } from "./routes/food";
import { sleepRouter } from "./routes/sleep";
import { fridgeRouter } from "./routes/fridge";
import { okRouter } from "./routes/okcheck";
import { splitRouter } from "./routes/split";
import { UPLOAD_DIR, readStoredFile } from "./services/storage";

export function createApp() {
  const app = express();
  app.set("trust proxy", 1); // correct client IPs behind a load balancer (rate limiting)
  app.disable("x-powered-by");
  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } })); // images are loaded by the app
  // Native apps send no Origin header. In production only listed web origins are allowed.
  app.use(cors({ origin: IS_PROD ? (CORS_ORIGINS.length ? CORS_ORIGINS : false) : true }));

  // Brute-force protection for sign-in and code endpoints, plus a general ceiling.
  const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: IS_PROD ? 30 : 1000, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many attempts. Try again in a few minutes." } });
  app.use("/auth", authLimit);
  app.use(rateLimit({ windowMs: 60 * 1000, limit: IS_PROD ? 300 : 10000, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "Too many requests" } }));

  app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "7d", immutable: true }));
  // A missing/deleted image is a plain 404 (not a sign-in error).
  app.use("/uploads", (req, res, next) => (req.method === "GET" || req.method === "HEAD" ? res.status(404).end() : next()));
  // Files kept in the database (see StoredFile). Public like /uploads, but the names are random and unguessable.
  app.get("/files/:name", async (req, res) => {
    try {
      const f = await readStoredFile(String(req.params.name));
      if (!f) { res.status(404).end(); return; }
      res.setHeader("Content-Type", f.contentType);
      res.setHeader("Cache-Control", "public, max-age=604800, immutable");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.end(Buffer.from(f.bytes));
    } catch { res.status(500).end(); }
  });
  app.use(uploadsRouter); // parses its own larger body, so it's mounted before the 1mb parser
  app.use(express.json({ limit: "1mb" }));

  app.get("/", (_req, res) => res.json({ app: APP_NAME, status: "ok" }));
  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/delete-account", authLimit); // the public deletion page checks passwords, so it gets the sign-in rate limit
  app.use(legalRouter); // public /privacy and /terms pages for the store listings
  app.use(sosPublicRouter); // public private-link page for SOS contacts: /s/<token>
  app.use(expensesPublicRouter); // public: signed, short-lived expense export downloads
  app.use(meetingsPublicRouter); // public: Google sign-in return page and signed Twilio call updates
  app.use(authRouter); // public: signup, login, OTP, Google, password reset (/me is protected inside)

  app.use(requireAuth);
  app.use(circlesRouter, socialRouter, dayRouter, healthRouter, doctorsRouter, gamesRouter, chatRouter, safetyRouter,
    notificationsRouter, premiumRouter, supportRouter, moderationRouter, listsRouter, emergencyRouter, sosRouter, activitiesRouter, prefsRouter, habitsRouter, checkinsRouter, eventsRouter, challengesRouter, choresRouter, albumsRouter, brainRouter, studyRouter, buddyRouter, meetingsRouter, homeRouter, expensesRouter, okRouter, splitRouter, foodRouter, sleepRouter, fridgeRouter);

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));
  app.use(errorHandler);
  return app;
}
