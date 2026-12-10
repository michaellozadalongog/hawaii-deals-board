// Every 6 hours, hand the price checks to the background worker
// (scheduled functions only get 30 seconds; the worker gets 15 minutes).
export const config = { schedule: "0 */6 * * *" };

export default async () => {
  const base = process.env.URL;
  if (!base || !process.env.ANTHROPIC_API_KEY) return;
  await fetch(`${base}/.netlify/functions/watch-check-background`, { method: "POST" }).catch(() => {});
};
