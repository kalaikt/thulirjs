const BOT_MARKERS = [
  "googlebot",
  "bingbot",
  "duckduckbot",
  "gptbot",
  "chatgpt-user",
  "claudebot",
  "perplexitybot",
  "ccbot",
  "bytespider",
  "applebot-extended",
  "google-extended",
];

export function isBot(userAgent: string | undefined): boolean {
  if (!userAgent) return false;
  const ua = userAgent.toLowerCase();
  return BOT_MARKERS.some((marker) => ua.includes(marker));
}
