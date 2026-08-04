import type { Express } from "express";
import {
  getInstallEnvironment,
  getInstallProgress,
  isInstallRunning,
  startInstallJob,
  subscribeInstallStream,
} from "./installerService.js";

export function registerInstallRoutes(app: Express): void {
  app.get("/api/install/environment", async (_req, res) => {
    try {
      res.json(await getInstallEnvironment());
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.get("/api/install/progress", (_req, res) => {
    res.json(getInstallProgress());
  });

  app.get("/api/install/stream", (req, res) => {
    subscribeInstallStream(res);
  });

  app.post("/api/install/start", async (req, res) => {
    if (isInstallRunning()) {
      res.status(409).json({ error: "Kurulum zaten devam ediyor" });
      return;
    }
    const body = req.body ?? {};
    try {
      const state = await startInstallJob({
        installNode: body.installNode !== false,
        installVbcable: Boolean(body.installVbcable),
        installDeps: body.installDeps !== false,
        runBuild: Boolean(body.runBuild),
        preloadSherpa: body.preloadSherpa !== false,
      });
      res.json(state);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });
}
