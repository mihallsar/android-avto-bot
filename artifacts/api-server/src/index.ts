import app from "./app";
import { logger } from "./lib/logger";
import { createBot } from "./bot/index";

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

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
});

async function startBot() {
  const bot = createBot();

  try {
    await bot.telegram.deleteWebhook({ drop_pending_updates: true });
    logger.info("Webhook cleared");
  } catch (err) {
    logger.warn({ err }, "Could not clear webhook, continuing anyway");
  }

  await new Promise((resolve) => setTimeout(resolve, 1000));

  bot
    .launch({ dropPendingUpdates: true })
    .then(() => logger.info("Bot polling stopped"))
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("409")) {
        logger.warn("Another bot instance is running — retrying in 10s");
        setTimeout(startBot, 10_000);
      } else {
        logger.error({ err }, "Bot crashed");
        process.exit(1);
      }
    });

  logger.info("Telegram bot started (long polling)");

  process.once("SIGINT", () => bot.stop("SIGINT"));
  process.once("SIGTERM", () => bot.stop("SIGTERM"));
}

startBot().catch((err) => {
  logger.error({ err }, "Failed to start bot");
  process.exit(1);
});
