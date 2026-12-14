/**
 * Default Vigour packages and vouchers: seeded once as Shopify products (tag `vigour-package`) in the
 * "packages" collection the shop page shows. Darko edits them in Shopify admin afterwards; English is
 * registered as a translation (Macedonian is the primary language).
 *
 * Since December 2026 these are the packages of Darko's price list, plus the gift voucher.
 */

export const PACKAGE_TAG = "vigour-package";
export const PACKAGES_COLLECTION = {
  handle: "packages",
  mk: { title: "Пакети и ваучери" },
  en: { title: "Packages and vouchers" },
};

type PackageTexts = {
  title: string;
  description: string;
  features: string[];
};

export interface DefaultPackage {
  key: string;
  handle: string; // product handle
  /** One price, or a choice (option name + values with their prices). */
  price: number | { option: { mk: string; en: string }; values: Array<{ mk: string; en: string; price: number }> };
  savings: number; // MKD, 0 = none
  featured: boolean;
  mk: PackageTexts;
  en: PackageTexts;
}

const sessions = (
  min: number,
  five: { price: number; each: number },
  ten: { price: number; each: number },
): Pick<DefaultPackage, "price"> & { mkFeatures: string[]; enFeatures: string[] } => {
  const fmt = (n: number, sep: string) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return {
    price: {
      option: { mk: "Пакет", en: "Package" },
      values: [
        { mk: "5 третмани", en: "5 sessions", price: five.price },
        { mk: "10 третмани", en: "10 sessions", price: ten.price },
      ],
    },
    mkFeatures: [
      `${min} мин по третман`,
      `5 третмани: ${fmt(five.each, ".")} ден. по третман`,
      `10 третмани: ${fmt(ten.each, ".")} ден. по третман`,
      "Термините ги договараме заедно",
    ],
    enFeatures: [
      `${min} min per session`,
      `5 sessions: ${fmt(five.each, ",")} MKD per session`,
      `10 sessions: ${fmt(ten.each, ",")} MKD per session`,
      "We arrange the sessions together",
    ],
  };
};

const maderoPartial = sessions(45, { price: 4500, each: 900 }, { price: 8000, each: 800 });
const maderoFull = sessions(60, { price: 7500, each: 1500 }, { price: 12000, each: 1200 });
const bodyWrap = sessions(30, { price: 4000, each: 800 }, { price: 6500, each: 650 });

const MADERO_MK =
  "Мадеротерапија е масажа со дрвени алатки што ја обликува фигурата, ја подобрува циркулацијата и го намалува целулитот.";
const MADERO_EN =
  "Maderotherapy is a massage with wooden tools that shapes the figure, improves circulation and reduces cellulite.";

/**
 * Section 04 of Darko's price list (December 2026): maderotherapy and body-wrap packages, paid as one package;
 * Darko arranges the sessions with the client. Plus the gift voucher, at the new massage prices.
 * The descriptions are drafts until Darko approves them.
 */
export const DEFAULT_PACKAGES: DefaultPackage[] = [
  {
    key: "madero-partial",
    handle: "maderotherapy-partial-body",
    price: maderoPartial.price,
    savings: 0,
    featured: false,
    mk: {
      title: "Мадеротерапија – парцијално тело",
      description: `${MADERO_MK} Пакет за делот од телото што сакате да го обликувате.`,
      features: maderoPartial.mkFeatures,
    },
    en: {
      title: "Maderotherapy – Partial Body",
      description: `${MADERO_EN} A package for the part of the body you want to shape.`,
      features: maderoPartial.enFeatures,
    },
  },
  {
    key: "madero-full",
    handle: "maderotherapy-full-body",
    price: maderoFull.price,
    savings: 0,
    featured: true,
    mk: {
      title: "Мадеротерапија – цело тело",
      description: `${MADERO_MK} Пакет за целото тело.`,
      features: maderoFull.mkFeatures,
    },
    en: {
      title: "Maderotherapy – Full Body",
      description: `${MADERO_EN} A package for the whole body.`,
      features: maderoFull.enFeatures,
    },
  },
  {
    key: "body-wrap",
    handle: "body-wrap",
    price: bodyWrap.price,
    savings: 0,
    featured: false,
    mk: {
      title: "Облоги за тело (Body wrap)",
      description: "Облогите за тело ја хидрираат и затегнуваат кожата и му помагаат на телото да исфрли вишок вода.",
      features: bodyWrap.mkFeatures,
    },
    en: {
      title: "Body Wrap",
      description: "Body wraps hydrate and firm the skin and help the body shed excess water.",
      features: bodyWrap.enFeatures,
    },
  },
  {
    key: "gift-voucher",
    handle: "gift-voucher",
    price: {
      option: { mk: "Ваучер", en: "Voucher" },
      values: [
        { mk: "Релакс масажа, парцијална, 45 мин", en: "Relax massage, partial, 45 min", price: 1000 },
        { mk: "Релакс масажа, цело тело, 60 мин", en: "Relax massage, full body, 60 min", price: 1500 },
        { mk: "Премиум релакс масажа, 75 мин", en: "Premium relaxation massage, 75 min", price: 2500 },
      ],
    },
    savings: 0,
    featured: false,
    mk: {
      title: "Подарок Ваучер",
      description:
        "Елегантно спакуван физички или дигитален ваучер за роденден, годишнина или внимание кон блиските.",
      features: [
        "Релакс масажа, парцијална, 45 мин",
        "Релакс масажа, цело тело, 60 мин",
        "Премиум релакс масажа, 75 мин",
        "Елегантно печатено пакување",
      ],
    },
    en: {
      title: "Gift Voucher",
      description:
        "An elegantly packaged physical or digital voucher for a birthday, an anniversary or a kind gesture to someone close.",
      features: [
        "Relax massage, partial, 45 min",
        "Relax massage, full body, 60 min",
        "Premium relaxation massage, 75 min",
        "Elegantly printed packaging",
      ],
    },
  },
];

/** The sample packages of the first design, archived by the price-list update (not on Darko's price list). */
export const RETIRED_PACKAGE_HANDLES = ["package-sports-5", "package-relax-10"];

/** The gift voucher's choices before the price-list update: only a voucher still holding these is updated. */
export const OLD_VOUCHER_VALUES = ["Релакс грб 45 мин", "Релакс тело 60 мин", "Премиум ритуал"];

export const packageDescriptionHtml = (p: DefaultPackage, lang: "mk" | "en") => `<p>${p[lang].description}</p>`;
