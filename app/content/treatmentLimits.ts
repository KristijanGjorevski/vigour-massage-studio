/**
 * Limits for the app's "Третмани" page, shared by its form (browser) and its action (server).
 * Minutes follow the metaobject field's validations in shopify.app.toml.
 */
export const LIMITS = {
  minutes: { min: 15, max: 240 },
  price: { min: 0, max: 100_000 },
  position: { min: 0, max: 999 },
};

/** Clips are short previews: kept small so the services page stays fast. */
export const MAX_CLIP_BYTES = 50 * 1024 * 1024;
export const CLIP_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
