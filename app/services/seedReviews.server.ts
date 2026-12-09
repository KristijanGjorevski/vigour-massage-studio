/**
 * First-run reviews: creates the default `$app:review` metaobjects (Macedonian) while the shop has
 * no reviews at all, so Darko's edits and deletions are never undone. English is added only to
 * fields that still hold the default Macedonian text and have no English yet.
 */
import { DEFAULT_REVIEWS } from "../content/reviews.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglishTo, englishIsTranslation, gql, type SeedResult } from "./seedContent.server";

const REVIEWS_QUERY = `#graphql
  query VigourReviews {
    metaobjects(type: "$app:review", first: 50) {
      nodes {
        id
        handle
      }
    }
  }`;

const CREATE_MUTATION = `#graphql
  mutation VigourCreateReview($metaobject: MetaobjectCreateInput!) {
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

const TRANSLATED_FIELDS = ["author", "text", "detail"] as const;

export async function seedDefaultReviews(admin: AdminGraphql): Promise<SeedResult> {
  const result: SeedResult = { created: [], translatedFields: 0, englishChecked: false, errors: [] };
  const data = await gql(admin, REVIEWS_QUERY);
  const nodes: Array<{ id: string; handle: string }> = data?.metaobjects?.nodes ?? [];
  const ids = new Map(nodes.map((n) => [n.handle, n.id]));

  if (nodes.length === 0) {
    for (const r of DEFAULT_REVIEWS) {
      const created = await gql(admin, CREATE_MUTATION, {
        metaobject: {
          type: "$app:review",
          handle: r.key,
          fields: [
            { key: "author", value: r.mk.author },
            { key: "text", value: r.mk.text },
            { key: "detail", value: r.mk.detail },
            { key: "rating", value: String(r.rating) },
            { key: "position", value: String(r.position) },
          ],
        },
      });
      const errors = created?.metaobjectCreate?.userErrors ?? [];
      const id: string | undefined = created?.metaobjectCreate?.metaobject?.id;
      if (errors.length || !id) {
        result.errors.push(`${r.key}: ${errors.map((e: { message: string }) => e.message).join("; ") || "not created"}`);
        continue;
      }
      ids.set(r.key, id);
      result.created.push(r.key);
    }
  }

  if (await englishIsTranslation(admin)) {
    result.englishChecked = true;
    for (const r of DEFAULT_REVIEWS) {
      const id = ids.get(r.key);
      if (!id) continue;
      try {
        const fields = TRANSLATED_FIELDS.map((key) => ({ key, mk: r.mk[key], en: r.en[key] }));
        result.translatedFields += await addMissingEnglishTo(admin, id, fields, r.key);
      } catch (error) {
        result.errors.push(String(error));
      }
    }
  }
  return result;
}
