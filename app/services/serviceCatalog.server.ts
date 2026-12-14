/**
 * Treatments live in Shopify as `$app:service` metaobjects (Darko edits them in admin).
 * The Service table mirrors them, keyed by handle, because appointments, revenue and the
 * Google Calendar text need a row. Rows are never deleted (appointments cascade): a
 * treatment that is gone from Shopify is marked inactive instead.
 *
 * If Shopify can't be reached, or has no treatments yet, the table is used as it is,
 * so booking never breaks.
 */
import prisma from "../db.server";
import { defaultServiceRows } from "../content/defaults.server";

/** The part of the Admin API client we use (authenticate.admin / appProxy both provide it). */
export interface AdminGraphql {
  graphql: (query: string, options?: { variables?: Record<string, unknown> }) => Promise<Response>;
}

export interface ServiceEntry {
  key: string;
  title: string;
  variant: string;
  description: string;
  minutes: number;
  price: number;
  position: number;
}

const SERVICES_QUERY = `#graphql
  query VigourServices {
    metaobjects(type: "$app:service", first: 50) {
      nodes {
        id
        handle
        fields {
          key
          value
        }
      }
    }
  }`;

// Prices change rarely: refresh the list every 15 minutes; a booking always checks once more.
const SYNC_TTL_MS = 15 * 60_000;
const lastSync = new Map<string, number>();

/** Treatment name used in the dashboard and Google Calendar: "Релакс Масажа - Цело тело". */
export function serviceName(entry: Pick<ServiceEntry, "title" | "variant">) {
  return entry.variant ? `${entry.title} - ${entry.variant}` : entry.title;
}

function toInt(value: string | undefined) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : NaN;
}

/** Reads the bookable treatments from Shopify. Returns null when Shopify can't be asked. */
export async function fetchServiceEntries(admin: AdminGraphql): Promise<ServiceEntry[] | null> {
  try {
    const res = await admin.graphql(SERVICES_QUERY);
    const body = await res.json();
    const nodes: Array<{ handle: string; fields: Array<{ key: string; value: string | null }> }> =
      body?.data?.metaobjects?.nodes;
    if (!Array.isArray(nodes)) {
      console.error("Vigour service sync: unexpected response", body?.errors ?? body);
      return null;
    }
    const entries: ServiceEntry[] = [];
    for (const node of nodes) {
      const f = Object.fromEntries(node.fields.map((x) => [x.key, x.value ?? ""]));
      const minutes = toInt(f.minutes);
      const price = toInt(f.price);
      // Skip half-filled entries rather than offering a 0-minute or free treatment
      if (!f.title || !(minutes > 0) || !(price >= 0)) continue;
      // Booked by Viber / phone (home visit): not offered in the booking form
      if (f.contact_only === "true") continue;
      entries.push({
        key: node.handle,
        title: f.title,
        variant: f.variant ?? "",
        description: f.description ?? "",
        minutes,
        price,
        position: Number.isFinite(toInt(f.position)) ? toInt(f.position) : 999,
      });
    }
    return entries;
  } catch (error) {
    console.error("Vigour service sync: Admin API call failed", error);
    return null;
  }
}

/** Mirrors the Shopify treatments into the Service table. */
export async function applyServiceEntries(shop: string, entries: ServiceEntry[]) {
  // No treatments in Shopify yet (not seeded): keep the table as it is
  if (entries.length === 0) return;

  const keys = entries.map((e) => e.key);
  await prisma.$transaction([
    ...entries.map((e) => {
      const data = {
        name: serviceName(e),
        description: e.description || null,
        price: e.price,
        duration: e.minutes,
        sortOrder: e.position,
        active: true,
      };
      return prisma.service.upsert({
        where: { shop_key: { shop, key: e.key } },
        create: { shop, key: e.key, ...data },
        update: data,
      });
    }),
    prisma.service.updateMany({
      where: { shop, OR: [{ key: null }, { key: { notIn: keys } }] },
      data: { active: false },
    }),
  ]);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Brings the table up to date with Shopify. Cached for 15 minutes per shop; `force` skips the
 * cache (used right before a booking is priced, so the price charged is the price shown).
 *
 * An empty list leaves the table as it is and is not cached, so the next request asks again:
 * right after treatments are created, Shopify's list can still be empty for a moment.
 * `retriesIfEmpty` asks again within this call (used just after the defaults are created).
 */
export async function syncServices(
  shop: string,
  admin: AdminGraphql | undefined,
  { force = false, retriesIfEmpty = 0, retryDelayMs = 1000 } = {},
) {
  if (!admin) return;
  const now = Date.now();
  if (!force && now - (lastSync.get(shop) ?? 0) < SYNC_TTL_MS) return;
  let entries = await fetchServiceEntries(admin);
  for (let i = 0; i < retriesIfEmpty && entries?.length === 0; i++) {
    await sleep(retryDelayMs);
    entries = await fetchServiceEntries(admin);
  }
  if (!entries) return; // Shopify unreachable: try again on the next request
  if (entries.length === 0) {
    lastSync.delete(shop); // nothing to copy yet: ask again on the next request
    return;
  }
  await applyServiceEntries(shop, entries);
  lastSync.set(shop, now);
}

/** Active treatments in page order; seeds the defaults for a brand-new shop. */
export async function getActiveServices(shop: string) {
  const query = { where: { shop, active: true }, orderBy: [{ sortOrder: "asc" as const }, { price: "asc" as const }] };
  let services = await prisma.service.findMany(query);
  if (services.length === 0 && (await prisma.service.count({ where: { shop } })) === 0) {
    await prisma.service.createMany({ data: defaultServiceRows(shop) });
    services = await prisma.service.findMany(query);
  }
  return services;
}

/** For tests only. */
export function resetServiceSyncCache() {
  lastSync.clear();
}
