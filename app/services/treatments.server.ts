/**
 * The app's "Третмани" page: reads every treatment (`$app:service` metaobject) with its price, minutes,
 * order and preview clip, saves the numbers, and uploads a clip to Shopify Files and sets it on the
 * treatment. Texts and new treatments are edited in Shopify admin (Content → Metaobjects), where
 * Translate & Adapt picks them up for English.
 */
import type { AdminGraphql } from "./serviceCatalog.server";
import { gql } from "./seedContent.server";

export interface TreatmentRow {
  id: string;
  handle: string;
  title: string;
  variant: string;
  minutes: number | null;
  price: number | null;
  position: number | null;
  contactOnly: boolean;
  clip: { status: string; image: string | null } | null;
}

const TREATMENTS_QUERY = `#graphql
  query VigourTreatments {
    metaobjects(type: "$app:service", first: 100) {
      nodes {
        id
        handle
        fields {
          key
          value
          reference {
            ... on Video {
              fileStatus
              preview {
                image {
                  url(transform: { maxWidth: 160 })
                }
              }
            }
          }
        }
      }
    }
  }`;

const UPDATE_MUTATION = `#graphql
  mutation VigourUpdateTreatment($id: ID!, $metaobject: MetaobjectUpdateInput!) {
    metaobjectUpdate(id: $id, metaobject: $metaobject) {
      metaobject {
        id
      }
      userErrors {
        field
        message
      }
    }
  }`;

const STAGE_MUTATION = `#graphql
  mutation VigourStageClip($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters {
          name
          value
        }
      }
      userErrors {
        field
        message
      }
    }
  }`;

const FILE_CREATE_MUTATION = `#graphql
  mutation VigourCreateClip($files: [FileCreateInput!]!) {
    fileCreate(files: $files) {
      files {
        id
        fileStatus
      }
      userErrors {
        field
        message
      }
    }
  }`;

const FILE_STATUS_QUERY = `#graphql
  query VigourClipStatus($id: ID!) {
    node(id: $id) {
      ... on Video {
        fileStatus
      }
    }
  }`;

const toInt = (value: string | null | undefined) => {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) ? n : null;
};

type FieldNode = {
  key: string;
  value: string | null;
  reference: { fileStatus?: string; preview?: { image?: { url?: string } | null } | null } | null;
};

/** Every treatment, in page order (the same order as the services section). */
export async function listTreatments(admin: AdminGraphql): Promise<TreatmentRow[]> {
  const data = await gql(admin, TREATMENTS_QUERY);
  const nodes: Array<{ id: string; handle: string; fields: FieldNode[] }> = data?.metaobjects?.nodes ?? [];
  const rows = nodes.map((n) => {
    const f = new Map(n.fields.map((x) => [x.key, x]));
    const clip = f.get("preview")?.reference;
    return {
      id: n.id,
      handle: n.handle,
      title: f.get("title")?.value ?? n.handle,
      variant: f.get("variant")?.value ?? "",
      minutes: toInt(f.get("minutes")?.value),
      price: toInt(f.get("price")?.value),
      position: toInt(f.get("position")?.value),
      contactOnly: f.get("contact_only")?.value === "true",
      clip: f.get("preview")?.value
        ? { status: clip?.fileStatus ?? "PROCESSING", image: clip?.preview?.image?.url ?? null }
        : null,
    };
  });
  return rows.sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.title.localeCompare(b.title));
}

async function updateFields(admin: AdminGraphql, id: string, fields: Array<{ key: string; value: string }>) {
  const data = await gql(admin, UPDATE_MUTATION, { id, metaobject: { fields } });
  const errors: Array<{ message: string }> = data?.metaobjectUpdate?.userErrors ?? [];
  return errors.map((e) => e.message);
}

export type NumberChange = { id: string; minutes: number; price: number; position: number };

/** Saves minutes, price and order of the treatments that changed. Returns the errors, empty when all saved. */
export async function saveNumbers(admin: AdminGraphql, changes: NumberChange[]) {
  const errors: string[] = [];
  for (const c of changes) {
    const fieldErrors = await updateFields(admin, c.id, [
      { key: "minutes", value: String(c.minutes) },
      { key: "price", value: String(c.price) },
      { key: "position", value: String(c.position) },
    ]);
    errors.push(...fieldErrors);
  }
  return errors;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Uploads a clip to Shopify Files and sets it as the treatment's preview. Shopify processes the video
 * after the upload; if it refuses the reference until then, this waits for it (up to about a minute).
 * Throws with a message for the page when something fails.
 */
export async function uploadClip(admin: AdminGraphql, treatmentId: string, file: File, alt: string) {
  const staged = await gql(admin, STAGE_MUTATION, {
    input: [
      {
        filename: file.name,
        mimeType: file.type,
        fileSize: String(file.size),
        resource: "VIDEO",
        httpMethod: "POST",
      },
    ],
  });
  const target = staged?.stagedUploadsCreate?.stagedTargets?.[0];
  const stageErrors: Array<{ message: string }> = staged?.stagedUploadsCreate?.userErrors ?? [];
  if (!target || stageErrors.length) throw new Error(`stage: ${stageErrors.map((e) => e.message).join("; ")}`);

  const body = new FormData();
  for (const p of target.parameters as Array<{ name: string; value: string }>) body.append(p.name, p.value);
  body.append("file", file, file.name);
  const uploaded = await fetch(target.url, { method: "POST", body });
  if (!uploaded.ok) throw new Error(`upload: HTTP ${uploaded.status}`);

  const created = await gql(admin, FILE_CREATE_MUTATION, {
    files: [{ originalSource: target.resourceUrl, contentType: "VIDEO", alt }],
  });
  const fileId: string | undefined = created?.fileCreate?.files?.[0]?.id;
  const createErrors: Array<{ message: string }> = created?.fileCreate?.userErrors ?? [];
  if (!fileId || createErrors.length) throw new Error(`file: ${createErrors.map((e) => e.message).join("; ")}`);

  let errors = await updateFields(admin, treatmentId, [{ key: "preview", value: fileId }]);
  for (let i = 0; errors.length && i < 20; i++) {
    await sleep(3000);
    const status = await gql(admin, FILE_STATUS_QUERY, { id: fileId });
    const fileStatus: string | undefined = status?.node?.fileStatus;
    if (fileStatus === "FAILED") throw new Error("Shopify could not process the video");
    if (fileStatus === "READY") errors = await updateFields(admin, treatmentId, [{ key: "preview", value: fileId }]);
  }
  if (errors.length) throw new Error(`preview: ${errors.join("; ")}`);
}

/** Takes the clip off the treatment (the file stays in Shopify Files). */
export async function removeClip(admin: AdminGraphql, treatmentId: string) {
  const errors = await updateFields(admin, treatmentId, [{ key: "preview", value: "" }]);
  if (errors.length) throw new Error(errors.join("; "));
}
