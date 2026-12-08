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

async function gql(admin: AdminGraphql, query: string, variables?: Record<string, unknown>) {
  const res = await admin.graphql(query, variables ? { variables } : undefined);
  const body = await res.json();
  if (body?.errors) throw new Error(`Admin API error: ${JSON.stringify(body.errors)}`);
  return body.data;
}

function serviceFields(s: DefaultService) {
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
  if (s.badge) fields.push({ key: "badge", value: s.badge });
  return fields;
}

/** English is registered only when Macedonian is the store's primary language and English is published. */
async function englishIsTranslation(admin: AdminGraphql) {
  const data = await gql(admin, LOCALES_QUERY);
  const locales: Array<{ locale: string; primary: boolean; published: boolean }> = data?.shopLocales ?? [];
  const primary = locales.find((l) => l.primary)?.locale;
  return primary === "mk" && locales.some((l) => l.locale === "en" && l.published);
}

/** Adds missing English to one default treatment. Returns how many fields were translated. */
async function addMissingEnglish(admin: AdminGraphql, id: string, s: DefaultService) {
  const data = await gql(admin, TRANSLATABLE_QUERY, { id });
  const resource = data?.translatableResource;
  const content: Array<{ key: string; value: string | null; digest: string | null }> = resource?.translatableContent ?? [];
  const hasEnglish = new Set<string>((resource?.translations ?? []).map((t: { key: string }) => t.key));
  const translations = TRANSLATED_FIELDS.flatMap((key) => {
    const c = content.find((x) => x.key === key);
    const stillDefault = c?.value === s.mk[key];
    return c?.digest && stillDefault && !hasEnglish.has(key)
      ? [{ locale: "en", key, value: s.en[key], translatableContentDigest: c.digest }]
      : [];
  });
  if (translations.length === 0) return 0;
  const result = await gql(admin, TRANSLATE_MUTATION, { id, translations });
  const errors = result?.translationsRegister?.userErrors ?? [];
  if (errors.length) throw new Error(`English for ${s.key} not saved: ${JSON.stringify(errors)}`);
  return translations.length;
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

/**
 * Seeds once per shop per server start; never throws (the dashboard must still load).
 * Returns how many treatments were created in this call.
 */
export async function ensureSeedContent(shop: string, admin: AdminGraphql) {
  if (seededShops.has(shop)) return 0;
  try {
    const result = await seedDefaultServices(admin);
    if (result.created.length || result.translatedFields) console.log(`Vigour seed for ${shop}:`, result);
    if (result.errors.length) console.error(`Vigour seed errors for ${shop}:`, result.errors);
    // Until English can be added (Macedonian not primary yet), try again on the next dashboard load
    if (result.englishChecked && result.errors.length === 0) seededShops.add(shop);
    return result.created.length;
  } catch (error) {
    console.error(`Vigour seed for ${shop} failed`, error);
    return 0;
  }
}
