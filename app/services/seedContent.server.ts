/**
 * First-run content for a shop: creates the default treatments as `$app:service` metaobjects
 * (Macedonian), and adds their English translations once Macedonian is the primary language.
 *
 * Creating runs only while none of the default treatments exist, so it never overwrites Darko's
 * edits and never brings back a treatment he deleted. English is added only to fields that still
 * hold the default Macedonian text and have no English yet, so his own translations stay.
 */
import { DEFAULT_SERVICES, type DefaultService } from "../content/defaults.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { updateCatalog } from "./catalogUpdate.server";
import { ensureOpeningHours } from "./openingHours.server";
import { seedDefaultPackages } from "./seedPackages.server";
import { seedDefaultPrograms } from "./seedPrograms.server";
import { seedDefaultReviews } from "./seedReviews.server";
import { seedDefaultSiteTexts } from "./seedSiteTexts.server";

const HANDLES_QUERY = `#graphql
  query VigourServiceHandles {
    metaobjects(type: "$app:service", first: 50) {
      nodes {
        id
        handle
      }
    }
  }`;

const CREATE_MUTATION = `#graphql
  mutation VigourCreateService($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject {
        id
        handle
      }
      userErrors {
        field
        message
        code
      }
    }
  }`;

const LOCALES_QUERY = `#graphql
  query VigourLocales {
    shopLocales {
      locale
      primary
      published
    }
  }`;

const TRANSLATABLE_QUERY = `#graphql
  query VigourTranslatable($id: ID!) {
    translatableResource(resourceId: $id) {
      translatableContent {
        key
        value
        digest
      }
      translations(locale: "en") {
        key
      }
    }
  }`;

const TRANSLATE_MUTATION = `#graphql
  mutation VigourTranslate($id: ID!, $translations: [TranslationInput!]!) {
    translationsRegister(resourceId: $id, translations: $translations) {
      userErrors {
        field
        message
      }
    }
  }`;

const TRANSLATED_FIELDS = ["title", "variant", "description", "benefit"] as const;

export async function gql(admin: AdminGraphql, query: string, variables?: Record<string, unknown>) {
  const res = await admin.graphql(query, variables ? { variables } : undefined);
  const body = await res.json();
  if (body?.errors) throw new Error(`Admin API error: ${JSON.stringify(body.errors)}`);
  return body.data;
}

/** The Macedonian fields of a default treatment, as the metaobject stores them. */
export function serviceFields(s: DefaultService) {
  const fields = [
    { key: "title", value: s.mk.title },
    { key: "variant", value: s.mk.variant },
    { key: "description", value: s.mk.description },
    { key: "benefit", value: s.mk.benefit },
    { key: "category", value: s.category },
    { key: "minutes", value: String(s.minutes) },
    { key: "price", value: String(s.price) },
    { key: "position", value: String(s.position) },
  ];
  if (s.bodyArea) fields.push({ key: "body_area", value: s.bodyArea });
  if (s.badge) fields.push({ key: "badge", value: s.badge });
  if (s.contactOnly) fields.push({ key: "contact_only", value: "true" });
  return fields;
}

/** English is registered only when Macedonian is the store's primary language and English is published. */
export async function englishIsTranslation(admin: AdminGraphql) {
  const data = await gql(admin, LOCALES_QUERY);
  const locales: Array<{ locale: string; primary: boolean; published: boolean }> = data?.shopLocales ?? [];
  const primary = locales.find((l) => l.primary)?.locale;
  return primary === "mk" && locales.some((l) => l.locale === "en" && l.published);
}

export type EnglishField = { key: string; mk: string; en: string };

/** Ignores whitespace between tags and at the ends, which Shopify may change when it saves HTML. */
const sameText = (a: string, b: string) => {
  const norm = (s: string) => s.replace(/>\s+</g, "><").trim();
  return norm(a) === norm(b);
};

/**
 * Adds English to the fields of one Shopify resource that still hold the default Macedonian text
 * and have no English yet, so the merchant's own edits and translations stay. With `replace`, the
 * English of those fields is set even when they have one (the price-list update rewrote their text).
 * Returns how many fields were translated.
 */
export async function addMissingEnglishTo(
  admin: AdminGraphql,
  id: string,
  fields: EnglishField[],
  label: string,
  { replace = false } = {},
) {
  const data = await gql(admin, TRANSLATABLE_QUERY, { id });
  const resource = data?.translatableResource;
  const content: Array<{ key: string; value: string | null; digest: string | null }> = resource?.translatableContent ?? [];
  const hasEnglish = new Set<string>((resource?.translations ?? []).map((t: { key: string }) => t.key));
  const translations = fields.flatMap((f) => {
    const c = content.find((x) => x.key === f.key);
    const stillDefault = c?.value != null && sameText(c.value, f.mk);
    return c?.digest && stillDefault && (replace || !hasEnglish.has(f.key))
      ? [{ locale: "en", key: f.key, value: f.en, translatableContentDigest: c.digest }]
      : [];
  });
  if (translations.length === 0) return 0;
  const result = await gql(admin, TRANSLATE_MUTATION, { id, translations });
  const errors = result?.translationsRegister?.userErrors ?? [];
  if (errors.length) throw new Error(`English for ${label} not saved: ${JSON.stringify(errors)}`);
  return translations.length;
}

/** Adds missing English to one default treatment. Returns how many fields were translated. */
export function addMissingEnglish(admin: AdminGraphql, id: string, s: DefaultService, options?: { replace?: boolean }) {
  const fields = TRANSLATED_FIELDS.map((key) => ({ key, mk: s.mk[key], en: s.en[key] }));
  return addMissingEnglishTo(admin, id, fields, s.key, options);
}

export interface SeedResult {
  created: string[];
  translatedFields: number;
  /** False while Macedonian is not the primary language: English is added on a later run. */
  englishChecked: boolean;
  errors: string[];
}

export async function seedDefaultServices(admin: AdminGraphql): Promise<SeedResult> {
  const result: SeedResult = { created: [], translatedFields: 0, englishChecked: false, errors: [] };
  const data = await gql(admin, HANDLES_QUERY);
  const ids = new Map<string, string>(
    (data?.metaobjects?.nodes ?? []).map((n: { id: string; handle: string }) => [n.handle, n.id]),
  );

  if (!DEFAULT_SERVICES.some((s) => ids.has(s.key))) {
    for (const s of DEFAULT_SERVICES) {
      const created = await gql(admin, CREATE_MUTATION, {
        metaobject: { type: "$app:service", handle: s.key, fields: serviceFields(s) },
      });
      const errors = created?.metaobjectCreate?.userErrors ?? [];
      const id: string | undefined = created?.metaobjectCreate?.metaobject?.id;
      if (errors.length || !id) {
        result.errors.push(`${s.key}: ${errors.map((e: { message: string }) => e.message).join("; ") || "not created"}`);
        continue;
      }
      ids.set(s.key, id);
      result.created.push(s.key);
    }
  }

  if (await englishIsTranslation(admin)) {
    result.englishChecked = true;
    for (const s of DEFAULT_SERVICES) {
      const id = ids.get(s.key);
      if (!id) continue;
      try {
        result.translatedFields += await addMissingEnglish(admin, id, s);
      } catch (error) {
        result.errors.push(String(error));
      }
    }
  }
  return result;
}

const seededShops = new Set<string>();
// A run in progress per shop: two dashboard loads at once share it instead of both creating the
// same products (Shopify would give the second ones a "-1" handle). The app runs as one server
// process (single SQLite database), so an in-process lock is enough.
const seedRuns = new Map<string, Promise<number>>();

/**
 * Seeds once per shop per server start; never throws (the dashboard must still load).
 * Returns how many treatments were created in this call (or in the run it joined).
 */
export function ensureSeedContent(shop: string, admin: AdminGraphql): Promise<number> {
  if (seededShops.has(shop)) return Promise.resolve(0);
  let run = seedRuns.get(shop);
  if (!run) {
    run = seedShop(shop, admin).finally(() => seedRuns.delete(shop));
    seedRuns.set(shop, run);
  }
  return run;
}

async function seedShop(shop: string, admin: AdminGraphql) {
  let created = 0;
  let freshShop = false;
  let done = true;
  try {
    const result = await seedDefaultServices(admin);
    if (result.created.length || result.translatedFields) console.log(`Vigour seed for ${shop}:`, result);
    if (result.errors.length) console.error(`Vigour seed errors for ${shop}:`, result.errors);
    // Until English can be added (Macedonian not primary yet), try again on the next dashboard load
    done = result.englishChecked && result.errors.length === 0;
    created = result.created.length;
    freshShop = created === DEFAULT_SERVICES.length;
  } catch (error) {
    console.error(`Vigour seed for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    const programs = await seedDefaultPrograms(admin);
    if (programs.created.length || programs.collectionCreated || programs.translatedFields) {
      console.log(`Vigour programs seed for ${shop}:`, programs);
    }
    if (programs.errors.length) console.error(`Vigour programs seed errors for ${shop}:`, programs.errors);
    done = done && programs.englishChecked && programs.errors.length === 0;
  } catch (error) {
    // e.g. the write_publications scope is not approved yet: try again on the next dashboard load
    console.error(`Vigour programs seed for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    const packages = await seedDefaultPackages(admin);
    if (packages.created.length || packages.collectionCreated || packages.translatedFields) {
      console.log(`Vigour packages seed for ${shop}:`, packages);
    }
    if (packages.errors.length) console.error(`Vigour packages seed errors for ${shop}:`, packages.errors);
    done = done && packages.englishChecked && packages.errors.length === 0;
  } catch (error) {
    console.error(`Vigour packages seed for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    const reviews = await seedDefaultReviews(admin);
    if (reviews.created.length || reviews.translatedFields) console.log(`Vigour reviews seed for ${shop}:`, reviews);
    if (reviews.errors.length) console.error(`Vigour reviews seed errors for ${shop}:`, reviews.errors);
    done = done && reviews.englishChecked && reviews.errors.length === 0;
  } catch (error) {
    console.error(`Vigour reviews seed for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    const texts = await seedDefaultSiteTexts(admin);
    if (texts.created.length || texts.translatedFields) console.log(`Vigour site texts seed for ${shop}:`, texts);
    if (texts.errors.length) console.error(`Vigour site texts seed errors for ${shop}:`, texts.errors);
    done = done && texts.englishChecked && texts.errors.length === 0;
  } catch (error) {
    console.error(`Vigour site texts seed for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    // After the packages: a shop seeded before a price-list change gets the new treatments and packages
    const update = await updateCatalog(admin, { freshShop });
    if (update) console.log(`Vigour catalog update for ${shop}:`, update);
    if (update?.errors.length) done = false;
  } catch (error) {
    console.error(`Vigour catalog update for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  try {
    if (await ensureOpeningHours(shop, admin)) console.log(`Vigour opening hours for ${shop}: defaults saved`);
  } catch (error) {
    console.error(`Vigour opening hours for ${shop} failed: ${error instanceof Error ? error.message : String(error)}`);
    done = false;
  }
  if (done) seededShops.add(shop);
  return created;
}
