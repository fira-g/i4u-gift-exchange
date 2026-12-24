import { Router } from "express";
import * as player from "../controllers/player.js";
import * as admin from "../controllers/admin.js";

export function routes(notify) {
  const router = Router();
  // Writes run one at a time so simultaneous requests cannot clash (run one server instance).
  let queue = Promise.resolve();
  const write = (handler) => async (req, res) => {
    const job = queue.then(() => handler(req));
    queue = job.catch(() => {});
    const result = await job;
    notify();
    res.json(result ?? {});
  };
  const read = (handler) => async (req, res) => res.json(await handler(req));

  router.get("/public", read(player.publicView));
  router.get("/me", read(player.me));
  router.post("/join", write(player.join));
  router.post("/play", write(player.play));
  router.use("/admin", admin.requireOrganizer);
  router.get("/admin", read(admin.dashboard));
  router.post("/admin", write(admin.action));
  return router;
}
