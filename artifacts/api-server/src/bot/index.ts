import { Telegraf, Markup } from "telegraf";
import { message } from "telegraf/filters";
import { logger } from "../lib/logger";
import { formatPost } from "./formatter";

const CHANNEL_ID = "@Bluavido";
const SIGNATURE = "От ANDROID AVTO с любовью 🚘";

const voteKeyboard = Markup.inlineKeyboard([
  Markup.button.callback("👌", "vote_up"),
  Markup.button.callback("👎", "vote_down"),
]);

function isForwarded(msg: Record<string, unknown>): boolean {
  return (
    "forward_origin" in msg ||
    "forward_from" in msg ||
    "forward_from_chat" in msg ||
    "forward_date" in msg ||
    "forward_sender_name" in msg
  );
}

const NOT_FORWARDED_MSG =
  "Перешлите мне запись из канала или группы, и я её отформатирую и опубликую в @Bluavido 🚘";

const FAIL_MSG =
  "❌ Не удалось опубликовать. Убедитесь, что бот добавлен администратором в канал @Bluavido";

const processedUpdates = new Set<number>();
const MAX_CACHE = 500;

export function createBot(): Telegraf {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is required");

  const bot = new Telegraf(token);

  bot.use(async (ctx, next) => {
    const updateId = ctx.update.update_id;
    if (processedUpdates.has(updateId)) {
      logger.warn({ updateId }, "Duplicate update ignored");
      return;
    }
    processedUpdates.add(updateId);
    if (processedUpdates.size > MAX_CACHE) {
      const first = processedUpdates.values().next().value;
      if (first !== undefined) processedUpdates.delete(first);
    }
    return next();
  });

  bot.on(message("text"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & { text: string };

    logger.info({ keys: Object.keys(msg) }, "Incoming text message keys");

    if (!isForwarded(msg)) { await ctx.reply(NOT_FORWARDED_MSG); return; }

    const formatted = formatPost(msg.text);
    try {
      await bot.telegram.sendMessage(CHANNEL_ID, formatted);
      await ctx.reply("✅ Запись опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send text to channel");
      await ctx.reply(FAIL_MSG);
    }
  });

  bot.on(message("document"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & {
      caption?: string;
      document: { file_id: string; file_name?: string; mime_type?: string };
    };

    logger.info({ keys: Object.keys(msg) }, "Incoming document message keys");

    if (!isForwarded(msg)) { await ctx.reply(NOT_FORWARDED_MSG); return; }

    const doc = msg.document;
    const isApk =
      doc.file_name?.toLowerCase().endsWith(".apk") ||
      doc.mime_type === "application/vnd.android.package-archive";

    if (!isApk) {
      await ctx.reply("⚠️ Это не APK-файл. Перешлите запись с APK-вложением.");
      return;
    }

    try {
      await bot.telegram.sendDocument(CHANNEL_ID, doc.file_id, {
        caption: SIGNATURE,
        ...voteKeyboard,
      });
      await ctx.reply("✅ APK-файл опубликован в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send document to channel");
      await ctx.reply(FAIL_MSG);
    }
  });

  bot.on(message("photo"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & {
      caption?: string;
      photo: Array<{ file_id: string }>;
    };

    logger.info({ keys: Object.keys(msg) }, "Incoming photo message keys");

    if (!isForwarded(msg)) { await ctx.reply(NOT_FORWARDED_MSG); return; }

    const caption = (msg.caption as string | undefined) ?? "";
    const formatted = formatPost(caption);
    const bestPhoto = msg.photo[msg.photo.length - 1]!;

    try {
      await bot.telegram.sendPhoto(CHANNEL_ID, bestPhoto.file_id, {
        caption: formatted,
      });
      await ctx.reply("✅ Запись с фото опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send photo to channel");
      await ctx.reply(FAIL_MSG);
    }
  });

  bot.on(message("video"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & {
      caption?: string;
      video: { file_id: string };
    };

    logger.info({ keys: Object.keys(msg) }, "Incoming video message keys");

    if (!isForwarded(msg)) { await ctx.reply(NOT_FORWARDED_MSG); return; }

    const caption = (msg.caption as string | undefined) ?? "";
    const formatted = formatPost(caption);

    try {
      await bot.telegram.sendVideo(CHANNEL_ID, msg.video.file_id, {
        caption: formatted,
      });
      await ctx.reply("✅ Запись с видео опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send video to channel");
      await ctx.reply(FAIL_MSG);
    }
  });

  bot.on("callback_query", async (ctx) => {
    await ctx.answerCbQuery("Спасибо за оценку!");
  });

  bot.catch((err) => { logger.error({ err }, "Bot error"); });

  return bot;
}
