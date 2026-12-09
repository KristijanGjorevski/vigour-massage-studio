/**
 * Studio contact details (phone, Viber, Instagram, address, map), kept in Shopify as an app-data
 * metafield (`vigour.contact`, JSON, on the app installation) like the opening hours. The client edits
 * them on the app's "Контакт" page; storefront blocks read `app.metafields.vigour.contact.value`.
 *
 * Besides what the client typed, the saved value holds the links worked out from it (`phone_link`,
 * `viber_number`, `instagram_url`, `map_url`, `map_embed_url`), so the Liquid stays simple.
 * An empty field hides its button or line on the storefront.
 */
import type { AdminGraphql } from "./serviceCatalog.server";
import { gql } from "./seedContent.server";

/** What the client types on the Контакт page. */
export interface ContactInput {
  phone: string;
  viber: string;
  instagram: string;
  address_mk: string;
  address_en: string;
  map_query: string;
}

export interface StudioContact extends ContactInput {
  phone_link: string;
  viber_number: string;
  instagram_url: string;
  map_url: string;
  map_embed_url: string;
}

export const EMPTY_CONTACT: ContactInput = {
  phone: "",
  viber: "",
  instagram: "",
  address_mk: "",
  address_en: "",
  map_query: "",
};

const CONTACT_QUERY = `#graphql
  query VigourContact {
    currentAppInstallation {
      id
      contact: metafield(namespace: "vigour", key: "contact") {
        jsonValue
      }
    }
  }`;

const SET_MUTATION = `#graphql
  mutation VigourSetContact($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      userErrors {
        field
        message
      }
    }
  }`;

const MAX_LENGTH = 200;

/**
 * "+389 70 123 456", "070 123 456" or "38970123456" → "+38970123456". Local numbers (leading 0)
 * get Macedonia's +389. Returns null when it doesn't look like a phone number.
 */
export function phoneToInternational(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (!/^[+(\d][\d\s()./-]*$/.test(trimmed)) return null;
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("00")) digits = digits.slice(2);
  else if (!trimmed.startsWith("+")) {
    if (digits.startsWith("0")) digits = `389${digits.slice(1)}`;
    else if (!digits.startsWith("389")) return null;
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** "@studio.name" or an instagram.com link → "studio.name". Null when not valid. */
export function instagramHandle(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const fromUrl = trimmed.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  const handle = (fromUrl ? fromUrl[1] : trimmed).replace(/^@/, "").replace(/\/+$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(handle) ? handle : null;
}

export type ContactResult = { ok: true; contact: StudioContact } | { ok: false; errors: Partial<Record<keyof ContactInput, string>> };

/** Checks what the client typed and works out the links. */
export function buildContact(input: ContactInput): ContactResult {
  const clean = Object.fromEntries(
    Object.entries({ ...EMPTY_CONTACT, ...input }).map(([k, v]) => [k, String(v ?? "").trim().replace(/\s+/g, " ")]),
  ) as unknown as ContactInput;
  const errors: Partial<Record<keyof ContactInput, string>> = {};
  for (const key of Object.keys(EMPTY_CONTACT) as Array<keyof ContactInput>) {
    if (clean[key].length > MAX_LENGTH) errors[key] = `Најмногу ${MAX_LENGTH} знаци.`;
  }

  const phoneLink = phoneToInternational(clean.phone);
  if (phoneLink === null) errors.phone = "Внесете телефонски број, на пр. +389 70 123 456 или 070 123 456.";
  const viberLink = clean.viber ? phoneToInternational(clean.viber) : phoneLink;
  if (viberLink === null && clean.viber) errors.viber = "Внесете го бројот на Viber, на пр. +389 70 123 456.";
  const handle = instagramHandle(clean.instagram);
  if (handle === null) errors.instagram = "Внесете го корисничкото име, на пр. studio.name.";

  if (Object.keys(errors).length) return { ok: false, errors };

  const query = encodeURIComponent(clean.map_query);
  return {
    ok: true,
    contact: {
      ...clean,
      instagram: handle ?? "",
      phone_link: phoneLink ?? "",
      viber_number: (viberLink ?? "").replace(/^\+/, ""),
      instagram_url: handle ? `https://www.instagram.com/${handle}/` : "",
      map_url: query ? `https://www.google.com/maps/search/?api=1&query=${query}` : "",
      map_embed_url: query ? `https://maps.google.com/maps?q=${query}&z=15&output=embed` : "",
    },
  };
}

/** The saved details (only what the client typed), or empty fields when nothing is saved yet. */
export async function getContact(admin: AdminGraphql): Promise<ContactInput> {
  const data = await gql(admin, CONTACT_QUERY);
  const saved = (data?.currentAppInstallation?.contact?.jsonValue ?? {}) as Partial<ContactInput>;
  return Object.fromEntries(
    (Object.keys(EMPTY_CONTACT) as Array<keyof ContactInput>).map((k) => [k, typeof saved[k] === "string" ? saved[k] : ""]),
  ) as unknown as ContactInput;
}

/** Saves checked details to Shopify. Throws when Shopify refuses them. */
export async function saveContact(admin: AdminGraphql, contact: StudioContact) {
  const data = await gql(admin, CONTACT_QUERY);
  const ownerId: string | undefined = data?.currentAppInstallation?.id;
  if (!ownerId) throw new Error("App installation not found");
  const result = await gql(admin, SET_MUTATION, {
    metafields: [{ ownerId, namespace: "vigour", key: "contact", type: "json", value: JSON.stringify(contact) }],
  });
  const errors = result?.metafieldsSet?.userErrors ?? [];
  if (errors.length) throw new Error(errors.map((e: { message: string }) => e.message).join("; "));
}
