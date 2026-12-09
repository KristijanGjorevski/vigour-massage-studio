/**
 * First-run programs for a shop: creates the default programs as Online Store products (tag
 * `vigour-program`), their exercise videos as `$app:exercise` metaobjects, and the "programs"
 * collection the storefront block reads. English is added as a translation, like the treatments.
 *
 * Creating runs only while the shop has no `vigour-program` product, so it never overwrites the
 * merchant's edits and never brings back a program they deleted.
 */
import {
  DEFAULT_EXERCISES,
  DEFAULT_PROGRAMS,
  PACKAGE_OPTION,
  PROGRAM_TAG,
  PROGRAMS_COLLECTION,
  programDescriptionHtml,
  type DefaultProgram,
} from "../content/programs.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglishTo, englishIsTranslation, gql } from "./seedContent.server";

const PRODUCT_FIELDS = `
  id
  handle
  options {
    id
    name
    optionValues {
      id
      name
    }
  }
  studioNote: metafield(namespace: "$app", key: "studio_note") {
    id
  }`;

// Search finds programs the merchant renamed; the handle lookups find just-created ones, which
// search can miss for a few seconds.
const STATE_QUERY = `#graphql
  query VigourProgramState {
    products(first: 50, query: "tag:${PROGRAM_TAG}") {
      nodes {${PRODUCT_FIELDS}
      }
    }
${DEFAULT_PROGRAMS.map(
  (p, i) => `    p${i}: productByIdentifier(identifier: { handle: "${p.handle}" }) {${PRODUCT_FIELDS}
    }`,
).join("\n")}
    exercises: metaobjects(type: "$app:exercise", first: 100) {
      nodes {
        id
        handle
      }
    }
    collection: collectionByIdentifier(identifier: { handle: "${PROGRAMS_COLLECTION.handle}" }) {
      id
    }
  }`;

const PUBLICATIONS_QUERY = `#graphql
  query VigourPublications {
    publications(first: 20) {
      nodes {
        id
        catalog {
          title
        }
        channels(first: 5) {
          nodes {
            handle
          }
        }
      }
    }
  }`;

const CREATE_EXERCISE_MUTATION = `#graphql
  mutation VigourCreateExercise($metaobject: MetaobjectCreateInput!) {
    metaobjectCreate(metaobject: $metaobject) {
      metaobject {
        id
        handle
      }
      userErrors {
        field
        message
      }
    }
  }`;

export const CREATE_PROGRAM_MUTATION = `#graphql
  mutation VigourCreateProgram($input: ProductSetInput!) {
    productSet(synchronous: true, input: $input) {
      product {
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

export const CREATE_COLLECTION_MUTATION = `#graphql
  mutation VigourCreateCollection($collection: CollectionCreateInput!) {
    collectionCreate(collection: $collection) {
      collection {
        id
        handle
      }
      userErrors {
        field
        message
      }
    }
  }`;

const PUBLISH_MUTATION = `#graphql
  mutation VigourPublish($id: ID!, $input: [PublicationInput!]!) {
    publishablePublish(id: $id, input: $input) {
      userErrors {
        field
        message
      }
    }
  }`;

type OptionNode = { id: string; name: string; optionValues: Array<{ id: string; name: string }> };
type ProductNode = { id: string; handle: string; options: OptionNode[]; studioNote: { id: string } | null };
type ProgramState = {
  products: ProductNode[];
  exerciseIds: Map<string, string>;
  collectionId: string | null;
};

export const messages = (errors: Array<{ message: string }>) => errors.map((e) => e.message).join("; ");

async function readState(admin: AdminGraphql): Promise<ProgramState> {
  const data = await gql(admin, STATE_QUERY);
  const byHandle = DEFAULT_PROGRAMS.map((_, i) => data?.[`p${i}`]).filter(Boolean);
  const products = new Map<string, ProductNode>();
  for (const n of [...(data?.products?.nodes ?? []), ...byHandle]) products.set(n.id, n);
  return {
    products: [...products.values()],
    exerciseIds: new Map((data?.exercises?.nodes ?? []).map((n: { id: string; handle: string }) => [n.handle, n.id])),
    collectionId: data?.collection?.id ?? null,
  };
}

/** The Online Store's publication; null when the shop has none. Needs the read_publications scope. */
export async function onlineStorePublication(admin: AdminGraphql): Promise<string | null> {
  const data = await gql(admin, PUBLICATIONS_QUERY);
  type Pub = { id: string; catalog: { title: string } | null; channels: { nodes: Array<{ handle: string }> } };
  const pubs: Pub[] = data?.publications?.nodes ?? [];
  const online = pubs.find(
    (p) => p.channels?.nodes?.some((c) => c.handle === "online_store") || p.catalog?.title === "Online Store",
  );
  return online?.id ?? null;
}

export async function publish(admin: AdminGraphql, id: string, publicationId: string) {
  const data = await gql(admin, PUBLISH_MUTATION, { id, input: [{ publicationId }] });
  const errors = data?.publishablePublish?.userErrors ?? [];
  if (errors.length) throw new Error(`not published: ${messages(errors)}`);
}

function programInput(p: DefaultProgram, exerciseIds: Map<string, string>) {
  const o = PACKAGE_OPTION.mk;
  const variant = (name: string, price: number) => ({
    optionValues: [{ optionName: o.name, name }],
    price: String(price),
    inventoryItem: { requiresShipping: false, tracked: false },
  });
  const exercises = p.exercises.map((key) => exerciseIds.get(key)).filter(Boolean);
  const metafields = [
    { namespace: "$app", key: "level", type: "single_line_text_field", value: p.level },
    { namespace: "$app", key: "weeks", type: "number_integer", value: String(p.weeks) },
    { namespace: "$app", key: "videos", type: "number_integer", value: String(p.videos) },
    { namespace: "$app", key: "daily_minutes", type: "number_integer", value: String(p.dailyMinutes) },
    { namespace: "$app", key: "studio_note", type: "single_line_text_field", value: p.mk.studioNote },
  ];
  if (exercises.length) {
    metafields.push({
      namespace: "$app",
      key: "exercises",
      type: "list.metaobject_reference",
      value: JSON.stringify(exercises),
    });
  }
  return {
    title: p.mk.title,
    handle: p.handle,
    descriptionHtml: programDescriptionHtml(p, "mk"),
    tags: [PROGRAM_TAG],
    status: "ACTIVE",
    productOptions: [{ name: o.name, position: 1, values: [{ name: o.online }, { name: o.plus }] }],
    variants: [variant(o.online, p.price.online), variant(o.plus, p.price.plus)],
    metafields,
  };
}

export interface ProgramSeedResult {
  created: string[];
  exercisesCreated: string[];
  collectionCreated: boolean;
  translatedFields: number;
  /** False while Macedonian is not the primary language: English is added on a later run. */
  englishChecked: boolean;
  errors: string[];
}

async function createDefaults(admin: AdminGraphql, state: ProgramState, result: ProgramSeedResult) {
  // Without the Online Store the programs could not be bought: create nothing, try again later
  const publicationId = await onlineStorePublication(admin);
  if (!publicationId) {
    result.errors.push("Online Store publication not found: programs not created");
    return;
  }

  const neededExercises = new Set(DEFAULT_PROGRAMS.flatMap((p) => p.exercises));
  for (const e of DEFAULT_EXERCISES) {
    if (!neededExercises.has(e.key) || state.exerciseIds.has(e.key)) continue;
    const data = await gql(admin, CREATE_EXERCISE_MUTATION, {
      metaobject: {
        type: "$app:exercise",
        handle: e.key,
        fields: [
          { key: "title", value: e.mk.title },
          { key: "minutes", value: String(e.minutes) },
        ],
      },
    });
    const id: string | undefined = data?.metaobjectCreate?.metaobject?.id;
    const errors = data?.metaobjectCreate?.userErrors ?? [];
    if (errors.length || !id) {
      result.errors.push(`exercise ${e.key}: ${messages(errors) || "not created"}`);
      continue;
    }
    state.exerciseIds.set(e.key, id);
    result.exercisesCreated.push(e.key);
  }

  for (const p of DEFAULT_PROGRAMS) {
    const data = await gql(admin, CREATE_PROGRAM_MUTATION, { input: programInput(p, state.exerciseIds) });
    const id: string | undefined = data?.productSet?.product?.id;
    const errors = data?.productSet?.userErrors ?? [];
    if (errors.length || !id) {
      result.errors.push(`program ${p.key}: ${messages(errors) || "not created"}`);
      continue;
    }
    result.created.push(p.key);
    try {
      await publish(admin, id, publicationId);
    } catch (error) {
      result.errors.push(`program ${p.key}: ${(error as Error).message}`);
    }
  }

  if (!state.collectionId) {
    const title = PROGRAMS_COLLECTION.mk.title;
    const data = await gql(admin, CREATE_COLLECTION_MUTATION, {
      collection: {
        title,
        handle: PROGRAMS_COLLECTION.handle,
        // Oldest first: the order the defaults are created in. The merchant can sort by hand instead.
        sortOrder: "CREATED",
        sources: [
          {
            source: {
              title,
              inclusion: {
                matchType: "ALL",
                conditions: [{ productTag: { relation: "TAGGED_WITH", values: [PROGRAM_TAG], matchType: "ANY" } }],
              },
            },
          },
        ],
      },
    });
    const id: string | undefined = data?.collectionCreate?.collection?.id;
    const errors = data?.collectionCreate?.userErrors ?? [];
    if (errors.length || !id) {
      result.errors.push(`collection: ${messages(errors) || "not created"}`);
      return;
    }
    result.collectionCreated = true;
    try {
      await publish(admin, id, publicationId);
    } catch (error) {
      result.errors.push(`collection: ${(error as Error).message}`);
    }
  }
}

/** Every resource of the default programs that has text, with its Macedonian and English. */
function englishTargets(state: ProgramState) {
  const targets: Array<{ id: string; label: string; fields: Array<{ key: string; mk: string; en: string }> }> = [];
  const mk = PACKAGE_OPTION.mk;
  const en = PACKAGE_OPTION.en;

  for (const p of DEFAULT_PROGRAMS) {
    const product = state.products.find((n) => n.handle === p.handle);
    if (!product) continue;
    targets.push({
      id: product.id,
      label: p.key,
      fields: [
        { key: "title", mk: p.mk.title, en: p.en.title },
        { key: "body_html", mk: programDescriptionHtml(p, "mk"), en: programDescriptionHtml(p, "en") },
      ],
    });
    const option = product.options.find((o) => o.name === mk.name);
    if (option) {
      targets.push({ id: option.id, label: `${p.key} option`, fields: [{ key: "name", mk: mk.name, en: en.name }] });
      for (const [mkName, enName] of [
        [mk.online, en.online],
        [mk.plus, en.plus],
      ]) {
        const value = option.optionValues.find((v) => v.name === mkName);
        if (value) targets.push({ id: value.id, label: `${p.key} ${enName}`, fields: [{ key: "name", mk: mkName, en: enName }] });
      }
    }
    if (product.studioNote) {
      targets.push({
        id: product.studioNote.id,
        label: `${p.key} studio note`,
        fields: [{ key: "value", mk: p.mk.studioNote, en: p.en.studioNote }],
      });
    }
  }

  for (const e of DEFAULT_EXERCISES) {
    const id = state.exerciseIds.get(e.key);
    if (id) targets.push({ id, label: `exercise ${e.key}`, fields: [{ key: "title", mk: e.mk.title, en: e.en.title }] });
  }

  if (state.collectionId) {
    const c = PROGRAMS_COLLECTION;
    targets.push({ id: state.collectionId, label: "collection", fields: [{ key: "title", mk: c.mk.title, en: c.en.title }] });
  }
  return targets;
}

export async function seedDefaultPrograms(admin: AdminGraphql): Promise<ProgramSeedResult> {
  const result: ProgramSeedResult = {
    created: [],
    exercisesCreated: [],
    collectionCreated: false,
    translatedFields: 0,
    englishChecked: false,
    errors: [],
  };
  let state = await readState(admin);
  if (state.products.length === 0) {
    await createDefaults(admin, state, result);
    // Keep the IDs of just-created exercises: Shopify's list can miss them for a few seconds
    const created = state.exerciseIds;
    state = await readState(admin);
    for (const [key, id] of created) if (!state.exerciseIds.has(key)) state.exerciseIds.set(key, id);
  }

  if (await englishIsTranslation(admin)) {
    result.englishChecked = true;
    for (const t of englishTargets(state)) {
      try {
        result.translatedFields += await addMissingEnglishTo(admin, t.id, t.fields, t.label);
      } catch (error) {
        result.errors.push(String(error));
      }
    }
  }
  return result;
}
