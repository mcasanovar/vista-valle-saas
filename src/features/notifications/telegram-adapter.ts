import "server-only";

import { getServerEnvironment } from "@/config/server";

export type TelegramMessage = Readonly<{
  chatId: string;
  idempotencyKey: string;
  text: string;
}>;

/**
 * Same contract as `EmailDeliveryError`, so the delivery worker applies one
 * retry policy whatever the channel. The safe code never carries the bot
 * token, the chat id or the provider's response body.
 */
export class TelegramDeliveryError extends Error {
  constructor(
    readonly kind: "permanent" | "transient",
    readonly safeCode: "delivery_permanent" | "delivery_transient"
  ) {
    super("Telegram delivery unavailable");
  }
}

export type TelegramTransport = Readonly<{
  send: (message: TelegramMessage) => Promise<void>;
}>;

export type TelegramNotificationAdapter = Readonly<{
  deliver: (message: TelegramMessage) => Promise<void>;
}>;

export type TelegramNotificationSettings = Readonly<{
  botToken: string;
  chatId: string;
}>;

/**
 * Telegram answers 429 when a bot exceeds its rate limit and 5xx when it is
 * unavailable; both are worth another attempt. Any other 4xx (a revoked
 * token, a chat the bot cannot write to) will keep failing on retry.
 */
export function classifyTelegramHttpFailure(
  status: number
): TelegramDeliveryError {
  const transient = status === 429 || status >= 500;
  return new TelegramDeliveryError(
    transient ? "transient" : "permanent",
    transient ? "delivery_transient" : "delivery_permanent"
  );
}

/**
 * The alert is opt-in: it only exists when both values are configured. A
 * missing token or chat id is not an error, it means the channel is off.
 */
export function getTelegramNotificationSettings(
  environment: Pick<
    ReturnType<typeof getServerEnvironment>,
    "TELEGRAM_BOT_TOKEN" | "TELEGRAM_CHAT_ID"
  > = getServerEnvironment()
): TelegramNotificationSettings | null {
  if (!environment.TELEGRAM_BOT_TOKEN || !environment.TELEGRAM_CHAT_ID) {
    return null;
  }
  return Object.freeze({
    botToken: environment.TELEGRAM_BOT_TOKEN,
    chatId: environment.TELEGRAM_CHAT_ID,
  });
}

/** Typed server-only boundary for the Telegram Bot API. */
export function createTelegramNotificationAdapter(
  transport: TelegramTransport | null
): TelegramNotificationAdapter | null {
  if (!transport) return null;
  return Object.freeze({
    deliver: async (message) => {
      try {
        await transport.send(message);
      } catch (error) {
        if (error instanceof TelegramDeliveryError) throw error;
        throw new TelegramDeliveryError("transient", "delivery_transient");
      }
    },
  });
}

/**
 * Only a production context with both settings talks to Telegram; the mock
 * context records messages in memory, like the email adapter does.
 */
export function getTelegramNotificationAdapter(): TelegramNotificationAdapter | null {
  const environment = getServerEnvironment();
  if (environment.VISTA_VALLE_CONFIG_CONTEXT !== "production") {
    return createMockTelegramNotificationAdapter();
  }
  const settings = getTelegramNotificationSettings(environment);
  if (!settings) return null;
  return createTelegramNotificationAdapter(
    createTelegramBotApiTransport(settings)
  );
}

/**
 * Bot API `sendMessage` call. The token only ever appears in the request
 * URL; a failure surfaces as a classified error that does not carry it.
 */
export function createTelegramBotApiTransport(
  settings: Pick<TelegramNotificationSettings, "botToken">
): TelegramTransport {
  return Object.freeze({
    send: async (message: TelegramMessage) => {
      const response = await fetch(
        `https://api.telegram.org/bot${settings.botToken}/sendMessage`,
        {
          body: JSON.stringify({
            chat_id: message.chatId,
            disable_web_page_preview: true,
            text: message.text,
          }),
          headers: { "Content-Type": "application/json" },
          method: "POST",
        }
      );
      if (!response.ok) {
        throw classifyTelegramHttpFailure(response.status);
      }
    },
  });
}

export function createMockTelegramNotificationAdapter(
  send: (message: TelegramMessage) => Promise<void> = async () => undefined
) {
  const delivered: TelegramMessage[] = [];
  return Object.freeze({
    deliver: async (message: TelegramMessage) => {
      await send(message);
      delivered.push(Object.freeze({ ...message }));
    },
    listDelivered: () => Object.freeze([...delivered]),
  });
}
