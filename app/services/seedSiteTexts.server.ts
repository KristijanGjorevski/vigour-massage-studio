/**
 * Site texts and FAQ: creates the default `$app:site_text` entries that are missing (by handle), so a
 * release that adds a text gets it on the storefront, and the default `$app:faq` entries while the
 * shop has no FAQ at all, so Darko's deleted questions stay deleted. Existing entries are never
 * changed. English is added only to fields that still hold the default Macedonian text and have no
 * English yet.
 *
 * To hide a site text, Darko empties it; a deleted one comes back on the next seed.
 */
import { DEFAULT_FAQS, DEFAULT_SITE_TEXTS } from "../content/siteTexts.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglishTo, englishIsTranslation, gql, type SeedResult } from "./seedContent.server";

const HANDLES_QUERY = `#graphql
  query VigourSiteTexts {
    texts: metaobjects(type: "$app:site_text", first: 100) {
      nodes {
        id
        handle
      }
    }
    faqs: metaobjects(type: "$app:faq", first: 50) {
      nodes {
        id
        handle
      }
    }
  }`;

const CREATE_MUTATION = `#graphql
  mutation VigourCreateSiteText($metaobject: MetaobjectCreateInput!) {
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

type Node = { id: string; handle: string };

async function create(
  admin: AdminGraphql,
  type: string,
  handle: string,
  fields: Array<{ key: string; value: string }>,
  result: SeedResult,
) {
  const created = await gql(admin, CREATE_MUTATION, { metaobject: { type, handle, fields } });
  const errors = created?.metaobjectCreate?.userErrors ?? [];
  const id: string | undefined = created?.metaobjectCreate?.metaobject?.id;
  if (errors.length || !id) {
    result.errors.push(`${handle}: ${errors.map((e: { message: string }) => e.message).join("; ") || "not created"}`);
    return undefined;
  }
  result.created.push(handle);
  return id;
}

export async function seedDefaultSiteTexts(admin: AdminGraphql): Promise<SeedResult> {
  const result: SeedResult = { created: [], translatedFields: 0, englishChecked: false, errors: [] };
  const data = await gql(admin, HANDLES_QUERY);
  const texts: Node[] = data?.texts?.nodes ?? [];
  const faqs: Node[] = data?.faqs?.nodes ?? [];
  const textIds = new Map(texts.map((n) => [n.handle, n.id]));
  const faqIds = new Map(faqs.map((n) => [n.handle, n.id]));

  for (const t of DEFAULT_SITE_TEXTS) {
    if (textIds.has(t.key)) continue;
    const fields = [
      { key: "label", value: t.label },
      { key: "text", value: t.mk },
    ];
    const id = await create(admin, "$app:site_text", t.key, fields, result);
    if (id) textIds.set(t.key, id);
  }

  if (faqs.length === 0) {
    for (const f of DEFAULT_FAQS) {
      const fields = [
        { key: "question", value: f.mk.question },
        { key: "answer", value: f.mk.answer },
        { key: "position", value: String(f.position) },
      ];
      const id = await create(admin, "$app:faq", f.key, fields, result);
      if (id) faqIds.set(f.key, id);
    }
  }

  if (await englishIsTranslation(admin)) {
    result.englishChecked = true;
    for (const t of DEFAULT_SITE_TEXTS) {
      const id = textIds.get(t.key);
      if (!id) continue;
      try {
        result.translatedFields += await addMissingEnglishTo(admin, id, [{ key: "text", mk: t.mk, en: t.en }], t.key);
      } catch (error) {
        result.errors.push(String(error));
      }
    }
    for (const f of DEFAULT_FAQS) {
      const id = faqIds.get(f.key);
      if (!id) continue;
      try {
        const fields = (["question", "answer"] as const).map((key) => ({ key, mk: f.mk[key], en: f.en[key] }));
        result.translatedFields += await addMissingEnglishTo(admin, id, fields, f.key);
      } catch (error) {
        result.errors.push(String(error));
      }
    }
  }
  return result;
}
