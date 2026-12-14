/**
 * One-time updates of a shop's treatments and packages, for when the studio's offer changes in a way
 * the first-run seeding (seedContent.server.ts) cannot bring to a shop that already has content.
 *
 * Version 2 (December 2026) is Darko's new price list:
 * - every default treatment gets the price list's texts, minutes, price, category and order; the old
 *   "sports" treatments become the Deep Tissue massage (same handles, so old booking links still work);
 * - the treatments that are new are created; foot massage is removed (its bookings stay in the database);
 * - the packages are updated (seedPackages.server.ts: updatePackagesToPriceList).
 *
 * The version reached is kept as an app-data metafield (`vigour.catalog_version`) on the app
 * installation. Each update runs once: when every step succeeded, the version is saved; until then it
 * is tried again on the next dashboard load, and each step is safe to repeat.
 */
import { DEFAULT_SERVICES, RETIRED_SERVICE_KEYS } from "../content/defaults.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglish, englishIsTranslation, gql, serviceFields } from "./seedContent.server";
import { updatePackagesToPriceList } from "./seedPackages.server";

export const CATALOG_VERSION = 2;

const STATE_QUERY = `#graphql
  query VigourCatalogState {
    currentAppInstallation {
      id
      version: metafield(namespace: "vigour", key: "catalog_version") {
        value
      }
    }
    metaobjects(type: "$app:service", first: 100) {
      nodes {
        id
        handle
      }
    }
  }`;

const UPSERT_MUTATION = `#graphql
  mutation VigourUpsertService($handle: MetaobjectHandleInput!, $metaobject: MetaobjectUpsertInput!) {
    metaobjectUpsert(handle: $handle, metaobject: $metaobject) {
      metaobject {
        id
      }
      userErrors {
        field
        message
      }
    }
  }`;

const DELETE_MUTATION = `#graphql
  mutation VigourDeleteService($id: ID!) {
    metaobjectDelete(id: $id) {
      userErrors {
        field
        message
      }
    }
  }`;

const SET_VERSION_MUTATION = `#graphql
  mutation VigourSetCatalogVersion($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors {
        field
        message
      }
    }
  }`;

/** Fields a default treatment may have; the ones it lacks are cleared (e.g. a badge it no longer has). */
const CLEARED_IF_UNSET = ["badge", "contact_only"];

export interface CatalogUpdateResult {
  from: number;
  updated: string[];
  removed: string[];
  translatedFields: number;
  errors: string[];
}

async function updateServices(admin: AdminGraphql, ids: Map<string, string>, result: CatalogUpdateResult) {
  const english = await englishIsTranslation(admin);
  for (const s of DEFAULT_SERVICES) {
    const fields = serviceFields(s);
    for (const key of CLEARED_IF_UNSET) {
      if (!fields.some((f) => f.key === key)) fields.push({ key, value: "" });
    }
    const data = await gql(admin, UPSERT_MUTATION, {
      handle: { type: "$app:service", handle: s.key },
      metaobject: { fields },
    });
    const errors = data?.metaobjectUpsert?.userErrors ?? [];
    const id: string | undefined = data?.metaobjectUpsert?.metaobject?.id;
    if (errors.length || !id) {
      result.errors.push(`${s.key}: ${errors.map((e: { message: string }) => e.message).join("; ") || "not saved"}`);
      continue;
    }
    result.updated.push(s.key);
    if (!english) continue;
    try {
      // The Macedonian text changed, so the English is set again even where it existed
      result.translatedFields += await addMissingEnglish(admin, id, s, { replace: true });
    } catch (error) {
      result.errors.push(String(error));
    }
  }
  if (!english) result.errors.push("English not added yet: Macedonian is not the primary language");

  for (const key of RETIRED_SERVICE_KEYS) {
    const id = ids.get(key);
    if (!id) continue;
    const data = await gql(admin, DELETE_MUTATION, { id });
    const errors = data?.metaobjectDelete?.userErrors ?? [];
    if (errors.length) result.errors.push(`remove ${key}: ${errors.map((e: { message: string }) => e.message).join("; ")}`);
    else result.removed.push(key);
  }
}

/**
 * Brings the shop's treatments and packages up to CATALOG_VERSION. Returns null when there was nothing
 * to do. Throws only when Shopify can't be asked at all; step errors are listed in the result.
 *
 * `freshShop`: the defaults were just created from the current lists, so only the version is saved.
 */
export async function updateCatalog(admin: AdminGraphql, { freshShop = false } = {}): Promise<CatalogUpdateResult | null> {
  const data = await gql(admin, STATE_QUERY);
  const ownerId: string | undefined = data?.currentAppInstallation?.id;
  const from = Number.parseInt(data?.currentAppInstallation?.version?.value ?? "1", 10) || 1;
  if (from >= CATALOG_VERSION || !ownerId) return null;

  const result: CatalogUpdateResult = { from, updated: [], removed: [], translatedFields: 0, errors: [] };
  if (!freshShop) {
    const ids = new Map<string, string>(
      (data?.metaobjects?.nodes ?? []).map((n: { id: string; handle: string }) => [n.handle, n.id]),
    );
    await updateServices(admin, ids, result);
    const packages = await updatePackagesToPriceList(admin);
    result.errors.push(...packages.errors);
    if (packages.created.length || packages.archived.length || packages.voucherUpdated) {
      console.log("Vigour price-list update, packages:", {
        created: packages.created,
        archived: packages.archived,
        voucherUpdated: packages.voucherUpdated,
      });
    }
  }

  if (result.errors.length === 0) {
    const saved = await gql(admin, SET_VERSION_MUTATION, {
      metafields: [
        { ownerId, namespace: "vigour", key: "catalog_version", type: "number_integer", value: String(CATALOG_VERSION) },
      ],
    });
    const errors = saved?.metafieldsSet?.userErrors ?? [];
    if (errors.length) result.errors.push(`catalog version not saved: ${JSON.stringify(errors)}`);
  }
  return result;
}
