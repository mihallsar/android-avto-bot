import app from "./app";
import { logger } from "./lib/logger";
import { createBot } from "./bot/index";
import type { Request, Response, NextFunction } from "express";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const bot = createBot();

const domain = (process.env["REPLIT_DOMAINS"] ?? "").split(",")[0]?.trim();

if (!domain) {
  throw new Error("REPLIT_DOMAINS is not set — cannot configure webhook");
}

const webhookPath = "/api/bot/webhook";
const webhookUrl = `https://${domain}${webhookPath}`;

const processedUpdates = new Set<number>();
const MAX_CACHE = 500;

app.use(webhookPath, (req: Request, res: Response, next: NextFunction) => {
  if (req.method !== "POST") { next(); return; }

  const updateId: unknown = req.body?.update_id;
  if (typeof updateId === "number") {
    if (processedUpdates.has(updateId)) {
      logger.warn({ updateId }, "Duplicate update ignored");
      res.sendStatus(200);
      return;
    }
    processedUpdates.add(updateId);
    if (processedUpdates.size > MAX_CACHE) {
      const first = processedUpdates.values().next().value;
      if (first !== undefined) processedUpdates.delete(first);
    }
  }
  next();
});

app.use(bot.webhookCallback(webhookPath));

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  try {
    await bot.telegram.setWebhook(webhookUrl, { drop_pending_updates: true });
    logger.info({ webhookUrl }, "Webhook registered");
  } catch (e) {
    logger.error({ err: e }, "Failed to register webhook");
    process.exit(1);
  }
});

process.once("SIGINT", async () => {
  await bot.telegram.deleteWebhook();
  process.exit(0);
});
process.once("SIGTERM", async () => {
  await bot.telegram.deleteWebhook();
  process.exit(0);
});
