/**
 * E-mails to the client about a booking: the confirmation when they book, and the notices when the studio
 * cancels or moves it to another time. Each is in the language of the page they booked on (`appointment.locale`, Macedonian otherwise).
 * The studio's name, site address and contact details come from Shopify, so nothing here is tied to one studio.
 * Sending goes through mailer.server.ts, which sends nothing unless .env sets it up.
 */
import type { AdminGraphql } from "./serviceCatalog.server";
import { gql } from "./seedContent.server";
import { buildContact, getContact, type StudioContact } from "./studioContact.server";
import { sendMail, type MailResult } from "./mailer.server";

type Lang = "mk" | "en";

export type BookingForEmail = {
  customerName: string;
  customerEmail: string;
  startTime: Date;
  endTime: Date;
  locale?: string | null;
  paymentMethod?: string | null;
  promoCode?: string | null;
  totalPrice?: number | null;
  service: { name: string; key?: string | null; duration: number };
};

const SHOP_QUERY = `#graphql
  query VigourShopForEmail {
    shop {
      name
      primaryDomain {
        url
      }
    }
  }`;

const SERVICE_ID_QUERY = `#graphql
  query VigourServiceId($handle: MetaobjectHandleInput!) {
    metaobjectByHandle(handle: $handle) {
      id
    }
  }`;

const TRANSLATIONS_QUERY = `#graphql
  query VigourServiceEnglish($id: ID!) {
    translatableResource(resourceId: $id) {
      translations(locale: "en") {
        key
        value
      }
    }
  }`;

type Studio = { name: string; siteUrl: string; contact: StudioContact | null };

async function getStudio(admin: AdminGraphql): Promise<Studio> {
  const [shopData, saved] = await Promise.all([
    gql(admin, SHOP_QUERY).catch(() => null),
    getContact(admin).catch(() => null),
  ]);
  const built = saved ? buildContact(saved) : null;
  return {
    name: shopData?.shop?.name || "Vigour Massage Studio",
    siteUrl: String(shopData?.shop?.primaryDomain?.url || "").replace(/\/$/, ""),
    contact: built?.ok ? built.contact : null,
  };
}

/** The treatment's English name from Translate & Adapt ("Relax Massage - Full body"), or null. */
async function englishServiceName(admin: AdminGraphql, key: string | null | undefined): Promise<string | null> {
  if (!key) return null;
  try {
    const found = await gql(admin, SERVICE_ID_QUERY, { handle: { type: "$app:service", handle: key } });
    const id = found?.metaobjectByHandle?.id;
    if (!id) return null;
    const data = await gql(admin, TRANSLATIONS_QUERY, { id });
    const tr = new Map<string, string>(
      (data?.translatableResource?.translations ?? []).map((t: { key: string; value: string }) => [t.key, t.value]),
    );
    const title = tr.get("title");
    if (!title) return null;
    const variant = tr.get("variant");
    return variant ? `${title} - ${variant}` : title;
  } catch {
    return null;
  }
}

const langOf = (locale: string | null | undefined): Lang => (locale === "en" ? "en" : "mk");

function formatWhen(date: Date, lang: Lang) {
  const locale = lang === "en" ? "en-GB" : "mk";
  return {
    date: new Intl.DateTimeFormat(locale, {
      timeZone: "Europe/Skopje",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date),
    time: new Intl.DateTimeFormat(locale, { timeZone: "Europe/Skopje", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date),
  };
}

/** 1300 → "1.300 ден." / "1,300 MKD", like the storefront. */
function formatPrice(amount: number, lang: Lang) {
  const digits = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : ".");
  return lang === "en" ? `${digits} MKD` : `${digits} ден.`;
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

const T = {
  mk: {
    hello: (name: string) => `Здраво ${name},`,
    confirmedSubject: (date: string, time: string, studio: string) => `Потврда за термин: ${date} во ${time} · ${studio}`,
    confirmedIntro: "Вашиот термин е потврден. Ве очекуваме!",
    cancelledSubject: (date: string, time: string, studio: string) => `Терминот е откажан: ${date} во ${time} · ${studio}`,
    cancelledIntro: (service: string, date: string, time: string) =>
      `За жал, вашиот термин за „${service}“ на ${date} во ${time} е откажан.`,
    movedSubject: (date: string, time: string, studio: string) => `Терминот е презакажан: ${date} во ${time} · ${studio}`,
    movedIntro: (service: string, date: string, time: string) =>
      `Вашиот термин за „${service}“ е презакажан. Наместо на ${date} во ${time}, ве очекуваме во новиот термин:`,
    reason: "Причина",
    sorry: "Ви се извинуваме за непријатноста.",
    bookAgain: "Резервирај нов термин",
    treatment: "Третман",
    date: "Датум",
    time: "Час",
    payment: "Плаќање",
    toPay: "За плаќање",
    address: "Адреса",
    openMap: "Отвори во Google Maps",
    minutes: (n: number) => `${n} мин`,
    payCard: "Со картичка во студиото (−5%)",
    payStudio: "Во студиото",
    promo: (code: string) => `${code} (−10% прв термин)`,
    change: "Ако треба да го промените или откажете терминот, јавете ни се на",
    questions: "За прашања, јавете ни се на",
    viber: "или пишете ни на Viber",
    goodbye: "Поздрав,",
  },
  en: {
    hello: (name: string) => `Hello ${name},`,
    confirmedSubject: (date: string, time: string, studio: string) => `Booking confirmed: ${date} at ${time} · ${studio}`,
    confirmedIntro: "Your booking is confirmed. We look forward to seeing you!",
    cancelledSubject: (date: string, time: string, studio: string) => `Booking cancelled: ${date} at ${time} · ${studio}`,
    cancelledIntro: (service: string, date: string, time: string) =>
      `Unfortunately, your booking for "${service}" on ${date} at ${time} has been cancelled.`,
    movedSubject: (date: string, time: string, studio: string) => `Booking moved: ${date} at ${time} · ${studio}`,
    movedIntro: (service: string, date: string, time: string) =>
      `Your booking for "${service}" has been moved. Instead of ${date} at ${time}, we look forward to seeing you at the new time:`,
    reason: "Reason",
    sorry: "We apologise for the inconvenience.",
    bookAgain: "Book a new time",
    treatment: "Treatment",
    date: "Date",
    time: "Time",
    payment: "Payment",
    toPay: "To pay",
    address: "Address",
    openMap: "Open in Google Maps",
    minutes: (n: number) => `${n} min`,
    payCard: "By card in the studio (−5%)",
    payStudio: "In the studio",
    promo: (code: string) => `${code} (−10% first visit)`,
    change: "If you need to change or cancel your booking, call us on",
    questions: "For any questions, call us on",
    viber: "or message us on Viber",
    goodbye: "Best regards,",
  },
} as const;

/** Builds the HTML and plain-text bodies from the same lines. `rows` become a small table. */
function render(opts: {
  lang: Lang;
  studio: Studio;
  greeting: string;
  paragraphs: string[];
  rows?: Array<[string, string]>;
  link?: { label: string; url: string };
  footer: string[];
}) {
  const { studio } = opts;
  const text = [
    opts.greeting,
    "",
    ...opts.paragraphs.flatMap((p) => [p, ""]),
    ...(opts.rows?.length ? [...opts.rows.map(([k, v]) => `${k}: ${v}`), ""] : []),
    ...(opts.link ? [`${opts.link.label}: ${opts.link.url}`, ""] : []),
    ...opts.footer.flatMap((p) => [p, ""]),
    T[opts.lang].goodbye,
    studio.name,
  ].join("\n");

  const rowsHtml = opts.rows?.length
    ? `<table role="presentation" style="border-collapse:collapse;margin:8px 0 20px;width:100%;max-width:480px">${opts.rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 16px 6px 0;color:#6b6b6b;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:6px 0;color:#1f1f1f;font-weight:600">${escapeHtml(v)}</td></tr>`,
        )
        .join("")}</table>`
    : "";
  const p = (s: string) => `<p style="margin:0 0 16px">${escapeHtml(s)}</p>`;
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f4f1ec">
<div style="max-width:560px;margin:0 auto;padding:32px 24px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1f1f1f">
<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;color:#243F3A;font-weight:700;margin-bottom:20px">${escapeHtml(studio.name)}</div>
<div style="background:#ffffff;border-radius:12px;padding:28px 24px">
${p(opts.greeting)}
${opts.paragraphs.map(p).join("\n")}
${rowsHtml}
${opts.link ? `<p style="margin:0 0 20px"><a href="${escapeHtml(opts.link.url)}" style="display:inline-block;background:#243F3A;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:24px;font-weight:600">${escapeHtml(opts.link.label)}</a></p>` : ""}
${opts.footer.map(p).join("\n")}
<p style="margin:0">${escapeHtml(T[opts.lang].goodbye)}<br>${escapeHtml(studio.name)}</p>
</div></div></body></html>`;
  return { text, html };
}

/** "call us on +389 … or message us on Viber", led by `lead` (change/cancel, or questions). */
function contactLine(lang: Lang, studio: Studio, lead: "change" | "questions") {
  const c = studio.contact;
  if (!c?.phone) return null;
  const viber = c.viber_number ? ` ${T[lang].viber}` : "";
  return `${T[lang][lead]} ${c.phone}${viber}.`;
}

/** Treatment, date, time, payment, amount and address of a booking: the table in the confirmation. */
function bookingRows(booking: BookingForEmail, lang: Lang, studio: Studio, serviceName: string) {
  const t = T[lang];
  const when = formatWhen(booking.startTime, lang);
  const payment =
    (booking.paymentMethod === "card" ? t.payCard : t.payStudio) + (booking.promoCode ? ` · ${t.promo(booking.promoCode)}` : "");
  const address = lang === "en" ? studio.contact?.address_en || studio.contact?.address_mk : studio.contact?.address_mk;
  const minutes = Math.round((booking.endTime.getTime() - booking.startTime.getTime()) / 60_000) || booking.service.duration;

  const rows: Array<[string, string]> = [
    [t.treatment, `${serviceName} (${t.minutes(minutes)})`],
    [t.date, when.date],
    [t.time, when.time],
    [t.payment, payment],
  ];
  if (booking.totalPrice != null) rows.push([t.toPay, formatPrice(booking.totalPrice, lang)]);
  if (address) rows.push([t.address, address]);
  return rows;
}

/** The confirmation right after a booking. */
export async function sendBookingConfirmation(admin: AdminGraphql, booking: BookingForEmail): Promise<MailResult> {
  const lang = langOf(booking.locale);
  const t = T[lang];
  const [studio, english] = await Promise.all([
    getStudio(admin),
    lang === "en" ? englishServiceName(admin, booking.service.key) : Promise.resolve(null),
  ]);
  const when = formatWhen(booking.startTime, lang);
  const serviceName = english || booking.service.name;

  const { text, html } = render({
    lang,
    studio,
    greeting: t.hello(booking.customerName),
    paragraphs: [t.confirmedIntro],
    rows: bookingRows(booking, lang, studio, serviceName),
    link: studio.contact?.map_url ? { label: t.openMap, url: studio.contact.map_url } : undefined,
    footer: [contactLine(lang, studio, "change")].filter((s): s is string => !!s),
  });
  return sendMail({ to: booking.customerEmail, subject: t.confirmedSubject(when.date, when.time, studio.name), text, html });
}

/**
 * The notice when the studio moves a booking to another time from the dashboard. `booking` has the new
 * time, `previousStart` the old one; `reason` is optional.
 */
export async function sendRescheduleNotice(
  admin: AdminGraphql,
  booking: BookingForEmail,
  previousStart: Date,
  reason?: string | null,
): Promise<MailResult> {
  const lang = langOf(booking.locale);
  const t = T[lang];
  const [studio, english] = await Promise.all([
    getStudio(admin),
    lang === "en" ? englishServiceName(admin, booking.service.key) : Promise.resolve(null),
  ]);
  const before = formatWhen(previousStart, lang);
  const when = formatWhen(booking.startTime, lang);
  const serviceName = english || booking.service.name;
  const cleanReason = (reason || "").trim().slice(0, 500);

  const { text, html } = render({
    lang,
    studio,
    greeting: t.hello(booking.customerName),
    paragraphs: [
      t.movedIntro(serviceName, before.date, before.time),
      ...(cleanReason ? [`${t.reason}: ${cleanReason}`] : []),
    ],
    rows: bookingRows(booking, lang, studio, serviceName),
    link: studio.contact?.map_url ? { label: t.openMap, url: studio.contact.map_url } : undefined,
    footer: [contactLine(lang, studio, "change")].filter((s): s is string => !!s),
  });
  return sendMail({ to: booking.customerEmail, subject: t.movedSubject(when.date, when.time, studio.name), text, html });
}

/** The notice when the studio cancels a booking from the dashboard. `reason` is optional. */
export async function sendCancellationNotice(
  admin: AdminGraphql,
  booking: BookingForEmail,
  reason?: string | null,
): Promise<MailResult> {
  const lang = langOf(booking.locale);
  const t = T[lang];
  const [studio, english] = await Promise.all([
    getStudio(admin),
    lang === "en" ? englishServiceName(admin, booking.service.key) : Promise.resolve(null),
  ]);
  const when = formatWhen(booking.startTime, lang);
  const serviceName = english || booking.service.name;
  const bookingUrl = studio.siteUrl ? `${studio.siteUrl}${lang === "en" ? "/en" : ""}/pages/booking` : "";
  const cleanReason = (reason || "").trim().slice(0, 500);

  const { text, html } = render({
    lang,
    studio,
    greeting: t.hello(booking.customerName),
    paragraphs: [
      t.cancelledIntro(serviceName, when.date, when.time),
      ...(cleanReason ? [`${t.reason}: ${cleanReason}`] : []),
      t.sorry,
    ],
    link: bookingUrl ? { label: t.bookAgain, url: bookingUrl } : undefined,
    footer: [contactLine(lang, studio, "questions")].filter((s): s is string => !!s),
  });
  return sendMail({ to: booking.customerEmail, subject: t.cancelledSubject(when.date, when.time, studio.name), text, html });
}
