/**
 * Studio opening hours, kept in Shopify as an app-data metafield (`vigour.opening_hours`, JSON, on the
 * app installation: only this app can write it, hidden in admin). The client edits them on the app's
 * "Работно време" page; booking reads them here and the storefront contact section reads
 * `app.metafields.vigour.opening_hours` in Liquid. (A shop metafield reached the storefront minutes late,
 * and per language.)
 *
 * Shape: { "days": [7 entries] }, index 0 = Sunday (as Date.getDay()); each entry is null (closed)
 * or { "open": "HH:MM", "close": "HH:MM" } in studio time, with open before close.
 */
import { DEFAULT_OPENING_HOURS } from "../content/defaults.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { gql } from "./seedContent.server";

export type DayHours = { open: string; close: string } | null;
export interface OpeningHours {
  days: DayHours[];
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const CACHE_MS = 60_000;

const HOURS_QUERY = `#graphql
  query VigourOpeningHours {
    currentAppInstallation {
      id
      openingHours: metafield(namespace: "vigour", key: "opening_hours") {
        jsonValue
      }
    }
  }`;

const SET_MUTATION = `#graphql
  mutation VigourSetOpeningHours($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
      }
      userErrors {
        field
        message
      }
    }
  }`;

export function timeToMinutes(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** The hours if the value has the right shape, otherwise null. */
export function parseOpeningHours(value: unknown): OpeningHours | null {
  const days = (value as { days?: unknown } | null)?.days;
  if (!Array.isArray(days) || days.length !== 7) return null;
  const parsed: DayHours[] = [];
  for (const day of days) {
    if (day === null) {
      parsed.push(null);
      continue;
    }
    const { open, close } = (day ?? {}) as { open?: unknown; close?: unknown };
    if (typeof open !== "string" || typeof close !== "string") return null;
    if (!TIME_RE.test(open) || !TIME_RE.test(close) || timeToMinutes(open) >= timeToMinutes(close)) return null;
    parsed.push({ open, close });
  }
  return { days: parsed };
}

const cache = new Map<string, { hours: OpeningHours; at: number }>();

async function readFromShopify(admin: AdminGraphql) {
  const data = await gql(admin, HOURS_QUERY);
  const installation = data?.currentAppInstallation;
  return {
    ownerId: installation?.id as string | undefined,
    hours: parseOpeningHours(installation?.openingHours?.jsonValue),
    isSet: installation?.openingHours != null,
  };
}

/**
 * The shop's opening hours, at most a minute old. Falls back to the last known hours, then the
 * defaults, so booking keeps working when Shopify can't be reached.
 */
export async function getOpeningHours(
  shop: string,
  admin?: AdminGraphql,
  { fresh = false }: { fresh?: boolean } = {},
): Promise<OpeningHours> {
  const hit = cache.get(shop);
  if (!fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.hours;
  if (admin) {
    try {
      const { hours } = await readFromShopify(admin);
      const result = hours ?? DEFAULT_OPENING_HOURS;
      cache.set(shop, { hours: result, at: Date.now() });
      return result;
    } catch (error) {
      console.error(`Vigour opening hours for ${shop}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return hit?.hours ?? DEFAULT_OPENING_HOURS;
}

/** Saves the hours to Shopify. Throws when they are not valid or Shopify refuses them. */
export async function saveOpeningHours(shop: string, admin: AdminGraphql, hours: OpeningHours, installationId?: string) {
  const valid = parseOpeningHours(hours);
  if (!valid) throw new Error("Invalid opening hours");
  const ownerId = installationId ?? (await readFromShopify(admin)).ownerId;
  if (!ownerId) throw new Error("App installation not found");
  const data = await gql(admin, SET_MUTATION, {
    metafields: [{ ownerId, namespace: "vigour", key: "opening_hours", type: "json", value: JSON.stringify(valid) }],
  });
  const errors = data?.metafieldsSet?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
  cache.set(shop, { hours: valid, at: Date.now() });
}

/** First run: saves the default hours when the shop has none yet. Returns true when it saved them. */
export async function ensureOpeningHours(shop: string, admin: AdminGraphql) {
  const { ownerId, isSet } = await readFromShopify(admin);
  if (isSet) return false;
  await saveOpeningHours(shop, admin, DEFAULT_OPENING_HOURS, ownerId);
  return true;
}
