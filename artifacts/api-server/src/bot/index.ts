import { Telegraf, Markup } from "telegraf";
import { message } from "telegraf/filters";
import { logger } from "../lib/logger";
import { formatPost } from "./formatter";

const CHANNEL_ID = "@Bluavido";

const voteKeyboard = Markup.inlineKeyboard([
  Markup.button.callback("👌", "vote_up"),
  Markup.button.callback("👎", "vote_down"),
]);

function isForwarded(msg: Record<string, unknown>): boolean {
  return (
    "forward_origin" in msg ||
    "forward_from" in msg ||
    "forward_from_chat" in msg ||
    "forward_date" in msg
  );
}

export function createBot(): Telegraf {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is required");
  }

  const bot = new Telegraf(token);

  bot.on(message("text"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & { text: string };

    if (!isForwarded(msg)) {
      await ctx.reply(
        "Перешлите мне запись из канала или группы, и я её отформатирую и опубликую в @Bluavido 🚘",
      );
      return;
    }

    const formatted = formatPost(msg.text);

    try {
      await bot.telegram.sendMessage(CHANNEL_ID, formatted, {
        ...voteKeyboard,
      });
      await ctx.reply("✅ Запись опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send message to channel");
      await ctx.reply(
        "❌ Не удалось опубликовать. Убедитесь, что бот добавлен администратором в канал @Bluavido",
      );
    }
  });

  bot.on(message("photo"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & {
      caption?: string;
      photo: Array<{ file_id: string }>;
    };

    if (!isForwarded(msg)) {
      await ctx.reply(
        "Перешлите мне запись из канала или группы, и я её отформатирую и опубликую в @Bluavido 🚘",
      );
      return;
    }

    const caption = (msg.caption as string | undefined) ?? "";
    const formatted = formatPost(caption);
    const photos = msg.photo;
    const bestPhoto = photos[photos.length - 1]!;

    try {
      await bot.telegram.sendPhoto(CHANNEL_ID, bestPhoto.file_id, {
        caption: formatted,
        ...voteKeyboard,
      });
      await ctx.reply("✅ Запись с фото опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send photo to channel");
      await ctx.reply(
        "❌ Не удалось опубликовать. Убедитесь, что бот добавлен администратором в канал @Bluavido",
      );
    }
  });

  bot.on(message("video"), async (ctx) => {
    const msg = ctx.message as Record<string, unknown> & {
      caption?: string;
      video: { file_id: string };
    };

    if (!isForwarded(msg)) {
      await ctx.reply(
        "Перешлите мне запись из канала или группы, и я её отформатирую и опубликую в @Bluavido 🚘",
      );
      return;
    }

    const caption = (msg.caption as string | undefined) ?? "";
    const formatted = formatPost(caption);

    try {
      await bot.telegram.sendVideo(CHANNEL_ID, msg.video.file_id, {
        caption: formatted,
        ...voteKeyboard,
      });
      await ctx.reply("✅ Запись с видео опубликована в канале!");
    } catch (err) {
      logger.error({ err }, "Failed to send video to channel");
      await ctx.reply(
        "❌ Не удалось опубликовать. Убедитесь, что бот добавлен администратором в канал @Bluavido",
      );
    }
  });

  bot.on("callback_query", async (ctx) => {
    await ctx.answerCbQuery("Спасибо за оценку!");
  });

  bot.catch((err) => {
    logger.error({ err }, "Bot error");
  });

  return bot;
}
