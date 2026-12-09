/**
 * First-run packages for a shop: creates the default packages and the gift voucher as Online Store
 * products (tag `vigour-package`) and the "packages" collection the shop page block reads. English is
 * added as a translation, like the programs.
 *
 * Creating runs only while the shop has no `vigour-package` product, so it never overwrites the
 * merchant's edits and never brings back a package they deleted.
 */
import {
  DEFAULT_PACKAGES,
  PACKAGE_TAG,
  PACKAGES_COLLECTION,
  packageDescriptionHtml,
  type DefaultPackage,
} from "../content/packages.server";
import type { AdminGraphql } from "./serviceCatalog.server";
import { addMissingEnglishTo, englishIsTranslation, gql } from "./seedContent.server";
import {
  CREATE_COLLECTION_MUTATION,
  CREATE_PROGRAM_MUTATION as PRODUCT_SET_MUTATION,
  messages,
  onlineStorePublication,
  publish,
} from "./seedPrograms.server";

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
  features: metafield(namespace: "$app", key: "features") {
    id
  }`;

// Search finds packages the merchant renamed; the handle lookups find just-created ones
const STATE_QUERY = `#graphql
  query VigourPackageState {
    products(first: 50, query: "tag:${PACKAGE_TAG}") {
      nodes {${PRODUCT_FIELDS}
      }
    }
${DEFAULT_PACKAGES.map(
  (p, i) => `    p${i}: productByIdentifier(identifier: { handle: "${p.handle}" }) {${PRODUCT_FIELDS}
    }`,
).join("\n")}
    collection: collectionByIdentifier(identifier: { handle: "${PACKAGES_COLLECTION.handle}" }) {
      id
    }
  }`;

type OptionNode = { id: string; name: string; optionValues: Array<{ id: string; name: string }> };
type ProductNode = { id: string; handle: string; options: OptionNode[]; features: { id: string } | null };
type PackageState = { products: ProductNode[]; collectionId: string | null };

async function readState(admin: AdminGraphql): Promise<PackageState> {
  const data = await gql(admin, STATE_QUERY);
  const byHandle = DEFAULT_PACKAGES.map((_, i) => data?.[`p${i}`]).filter(Boolean);
  const products = new Map<string, ProductNode>();
  for (const n of [...(data?.products?.nodes ?? []), ...byHandle]) products.set(n.id, n);
  return { products: [...products.values()], collectionId: data?.collection?.id ?? null };
}

function packageInput(p: DefaultPackage) {
  const variant = (optionName: string, name: string, price: number) => ({
    optionValues: [{ optionName, name }],
    price: String(price),
    inventoryItem: { requiresShipping: false, tracked: false },
  });
  const choice = typeof p.price === "number" ? null : p.price;
  const metafields = [
    { namespace: "$app", key: "features", type: "list.single_line_text_field", value: JSON.stringify(p.mk.features) },
    { namespace: "$app", key: "featured", type: "boolean", value: String(p.featured) },
  ];
  if (p.savings > 0) metafields.push({ namespace: "$app", key: "savings", type: "number_integer", value: String(p.savings) });
  return {
    title: p.mk.title,
    handle: p.handle,
    descriptionHtml: packageDescriptionHtml(p, "mk"),
    tags: [PACKAGE_TAG],
    status: "ACTIVE",
    productOptions: choice
      ? [{ name: choice.option.mk, position: 1, values: choice.values.map((v) => ({ name: v.mk })) }]
      : [{ name: "Title", position: 1, values: [{ name: "Default Title" }] }],
    variants: choice
      ? choice.values.map((v) => variant(choice.option.mk, v.mk, v.price))
      : [variant("Title", "Default Title", p.price as number)],
    metafields,
  };
}

export interface PackageSeedResult {
  created: string[];
  collectionCreated: boolean;
  translatedFields: number;
  /** False while Macedonian is not the primary language: English is added on a later run. */
  englishChecked: boolean;
  errors: string[];
}

async function createDefaults(admin: AdminGraphql, state: PackageState, result: PackageSeedResult) {
  // Without the Online Store the packages could not be bought: create nothing, try again later
  const publicationId = await onlineStorePublication(admin);
  if (!publicationId) {
    result.errors.push("Online Store publication not found: packages not created");
    return;
  }

  for (const p of DEFAULT_PACKAGES) {
    const data = await gql(admin, PRODUCT_SET_MUTATION, { input: packageInput(p) });
    const id: string | undefined = data?.productSet?.product?.id;
    const errors = data?.productSet?.userErrors ?? [];
    if (errors.length || !id) {
      result.errors.push(`package ${p.key}: ${messages(errors) || "not created"}`);
      continue;
    }
    result.created.push(p.key);
    try {
      await publish(admin, id, publicationId);
    } catch (error) {
      result.errors.push(`package ${p.key}: ${(error as Error).message}`);
    }
  }

  if (state.collectionId) return;
  const title = PACKAGES_COLLECTION.mk.title;
  const data = await gql(admin, CREATE_COLLECTION_MUTATION, {
    collection: {
      title,
      handle: PACKAGES_COLLECTION.handle,
      // Oldest first: the order the defaults are created in. The merchant can sort by hand instead.
      sortOrder: "CREATED",
      sources: [
        {
          source: {
            title,
            inclusion: {
              matchType: "ALL",
              conditions: [{ productTag: { relation: "TAGGED_WITH", values: [PACKAGE_TAG], matchType: "ANY" } }],
            },
          },
        },
      ],
    },
  });
  const id: string | undefined = data?.collectionCreate?.collection?.id;
  const errors = data?.collectionCreate?.userErrors ?? [];
  if (errors.length || !id) {
    result.errors.push(`packages collection: ${messages(errors) || "not created"}`);
    return;
  }
  result.collectionCreated = true;
  try {
    await publish(admin, id, publicationId);
  } catch (error) {
    result.errors.push(`packages collection: ${(error as Error).message}`);
  }
}

/** Every resource of the default packages that has text, with its Macedonian and English. */
function englishTargets(state: PackageState) {
  const targets: Array<{ id: string; label: string; fields: Array<{ key: string; mk: string; en: string }> }> = [];
  for (const p of DEFAULT_PACKAGES) {
    const product = state.products.find((n) => n.handle === p.handle);
    if (!product) continue;
    targets.push({
      id: product.id,
      label: p.key,
      fields: [
        { key: "title", mk: p.mk.title, en: p.en.title },
        { key: "body_html", mk: packageDescriptionHtml(p, "mk"), en: packageDescriptionHtml(p, "en") },
      ],
    });
    if (product.features) {
      targets.push({
        id: product.features.id,
        label: `${p.key} features`,
        fields: [{ key: "value", mk: JSON.stringify(p.mk.features), en: JSON.stringify(p.en.features) }],
      });
    }
    if (typeof p.price === "number") continue;
    const choice = p.price;
    const option = product.options.find((o) => o.name === choice.option.mk);
    if (!option) continue;
    targets.push({
      id: option.id,
      label: `${p.key} option`,
      fields: [{ key: "name", mk: choice.option.mk, en: choice.option.en }],
    });
    for (const v of choice.values) {
      const value = option.optionValues.find((o) => o.name === v.mk);
      if (value) targets.push({ id: value.id, label: `${p.key} ${v.en}`, fields: [{ key: "name", mk: v.mk, en: v.en }] });
    }
  }
  if (state.collectionId) {
    const c = PACKAGES_COLLECTION;
    targets.push({ id: state.collectionId, label: "packages collection", fields: [{ key: "title", mk: c.mk.title, en: c.en.title }] });
  }
  return targets;
}

export async function seedDefaultPackages(admin: AdminGraphql): Promise<PackageSeedResult> {
  const result: PackageSeedResult = {
    created: [],
    collectionCreated: false,
    translatedFields: 0,
    englishChecked: false,
    errors: [],
  };
  let state = await readState(admin);
  if (state.products.length === 0) {
    await createDefaults(admin, state, result);
    state = await readState(admin);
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
