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
 * Version 3 (December 2026) groups the services page by body area: each default treatment gets its
 * `body_area`, only where the field is still empty, so nothing the studio changed is overwritten.
 *
 * Version 4 (December 2026) takes the area wording of the updated price list ("парцијална грб / нозе",
 * lower case): the variant of a default treatment changes, with its English, only where it still holds
 * the version 2 text.
 *
 * The version reached is kept as an app-data metafield (`vigour.catalog_version`) on the app
 * installation. Each update runs once: when every step succeeded, the version is saved; until then it
 * is tried again on the next dashboard load, and each step is safe to repeat.
 */
import { DEFAULT_SERVICES, RETIRED_SERVICE_KEYS } from "../content/defaults.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglish, addMissingEnglishTo, englishIsTranslation, gql, serviceFields } from "./seedContent.server";
import { updatePackagesToPriceList } from "./seedPackages.server";

export const CATALOG_VERSION = 4;

/** Version 4: the variants as version 2 wrote them, by treatment (Macedonian, English). */
const VERSION_2_VARIANTS: Record<string, { mk: string; en: string }> = {
  "neck-shoulders": { mk: "Горен дел на грбот", en: "Upper back" },
  "relax-back": { mk: "Парцијална", en: "Partial" },
  "relax-full": { mk: "Цело тело", en: "Full body" },
  "sports-back": { mk: "Парцијална", en: "Partial" },
  "sports-full": { mk: "Цело тело", en: "Full body" },
  "recovery-neck": { mk: "Врат и рамена", en: "Neck & shoulders" },
  "recovery-partial": { mk: "Парцијално тело", en: "Partial body" },
  "recovery-full": { mk: "Цело тело", en: "Full body" },
};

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
        bodyArea: field(key: "body_area") {
          value
        }
        variant: field(key: "variant") {
          value
        }
      }
    }
  }`;

const UPDATE_MUTATION = `#graphql
  mutation VigourUpdateService($id: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $id, metaobject: $metaobject) {
      userErrors {
        field
        message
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
const CLEARED_IF_UNSET = ["badge", "contact_only", "body_area"];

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

/** Version 3: the body area of each default treatment whose field is still empty. */
async function setBodyAreas(
  admin: AdminGraphql,
  nodes: Array<{ id: string; handle: string; bodyArea?: { value: string | null } | null }>,
  result: CatalogUpdateResult,
) {
  for (const s of DEFAULT_SERVICES) {
    const node = nodes.find((n) => n.handle === s.key);
    if (!node || !s.bodyArea || node.bodyArea?.value) continue;
    const data = await gql(admin, UPDATE_MUTATION, {
      id: node.id,
      metaobject: { fields: [{ key: "body_area", value: s.bodyArea }] },
    });
    const errors = data?.metaobjectUpdate?.userErrors ?? [];
    if (errors.length) result.errors.push(`${s.key} body area: ${errors.map((e: { message: string }) => e.message).join("; ")}`);
    else result.updated.push(s.key);
  }
}

type ServiceNode = { id: string; handle: string; variant?: { value: string | null } | null };

/**
 * Version 4: the price list's area wording. A variant still holding the version 2 text gets the new one;
 * the English follows wherever the Macedonian is the new text. Anything else was changed in the shop: kept.
 */
async function updateVariants(admin: AdminGraphql, nodes: ServiceNode[], result: CatalogUpdateResult) {
  const english = await englishIsTranslation(admin);
  for (const s of DEFAULT_SERVICES) {
    const old = VERSION_2_VARIANTS[s.key];
    const node = nodes.find((n) => n.handle === s.key);
    if (!old || !node) continue;
    const current = (node.variant?.value ?? "").trim();
    if (current === old.mk) {
      const data = await gql(admin, UPDATE_MUTATION, {
        id: node.id,
        metaobject: { fields: [{ key: "variant", value: s.mk.variant }] },
      });
      const errors = data?.metaobjectUpdate?.userErrors ?? [];
      if (errors.length) {
        result.errors.push(`${s.key} variant: ${errors.map((e: { message: string }) => e.message).join("; ")}`);
        continue;
      }
      result.updated.push(s.key);
    } else if (current !== s.mk.variant) {
      continue;
    }
    if (!english) continue;
    try {
      const fields = [{ key: "variant", mk: s.mk.variant, en: s.en.variant }];
      result.translatedFields += await addMissingEnglishTo(admin, node.id, fields, s.key, { replace: true });
    } catch (error) {
      result.errors.push(String(error));
    }
  }
  if (!english) result.errors.push("English not added yet: Macedonian is not the primary language");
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
  if (!freshShop && from < 2) {
    const ids = new Map<string, string>(
      (data?.metaobjects?.nodes ?? []).map((n: { id: string; handle: string }) => [n.handle, n.id]),
    );
    // Version 2 writes every default field, body area and variant included: versions 3 and 4 have nothing left to do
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
  if (!freshShop && from === 2) {
    await setBodyAreas(admin, data?.metaobjects?.nodes ?? [], result);
  }
  if (!freshShop && from >= 2 && from < 4) {
    await updateVariants(admin, data?.metaobjects?.nodes ?? [], result);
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
