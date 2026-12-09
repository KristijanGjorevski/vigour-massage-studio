/**
 * Default Vigour packages and vouchers: seeded once as Shopify products (tag `vigour-package`) in the
 * "packages" collection the shop page shows. Darko edits them in Shopify admin afterwards; English is
 * registered as a translation (Macedonian is the primary language).
 *
 * These are the sample cards from the first design, until Darko sends the real offers.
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

export const DEFAULT_PACKAGES: DefaultPackage[] = [
  {
    key: "sports-5",
    handle: "package-sports-5",
    price: 4250,
    savings: 750,
    featured: false,
    mk: {
      title: "5× Спортска Масажа",
      description: "Идеален пакет за активни спортисти или луѓе со постојана канцелариска вкочанетост во грбот и рамената.",
      features: [
        "5 третмани по 45 минути",
        "Фокус: грб, трапези, лопатки",
        "Важност: 3 месеци од купување",
        "Бесплатни совети за мобилност",
      ],
    },
    en: {
      title: "5× Sports Massage",
      description: "An ideal package for active athletes or anyone with constant office stiffness in the back and shoulders.",
      features: [
        "5 treatments of 45 minutes",
        "Focus: back, trapezius, shoulder blades",
        "Valid for 3 months from purchase",
        "Free mobility tips",
      ],
    },
  },
  {
    key: "relax-10",
    handle: "package-relax-10",
    price: 12000,
    savings: 1000,
    featured: true,
    mk: {
      title: "10× Релакс Масажа",
      description: "Комплетна програма за регенерација на телото и умствена релаксација во текот на целата сезона.",
      features: [
        "10 третмани по 60 минути",
        "Третман на целото тело",
        "Важност: 6 месеци од купување",
        "Приоритетен избор на термини",
      ],
    },
    en: {
      title: "10× Relax Massage",
      description: "A complete program for body regeneration and mental relaxation throughout the whole season.",
      features: [
        "10 treatments of 60 minutes",
        "Full-body treatment",
        "Valid for 6 months from purchase",
        "Priority choice of appointment times",
      ],
    },
  },
  {
    key: "gift-voucher",
    handle: "gift-voucher",
    price: {
      option: { mk: "Ваучер", en: "Voucher" },
      values: [
        { mk: "Релакс грб 45 мин", en: "Relax back 45 min", price: 800 },
        { mk: "Релакс тело 60 мин", en: "Relax full body 60 min", price: 1300 },
        { mk: "Премиум ритуал", en: "Premium ritual", price: 2500 },
      ],
    },
    savings: 0,
    featured: false,
    mk: {
      title: "Подарок Ваучер",
      description:
        "Елегантно спакуван физички или дигитален ваучер за роденден, годишнина или внимание кон блиските.",
      features: ["Релакс грб 45 мин", "Релакс тело 60 мин", "Премиум ритуал", "Елегантно печатено пакување"],
    },
    en: {
      title: "Gift Voucher",
      description:
        "An elegantly packaged physical or digital voucher for a birthday, an anniversary or a kind gesture to someone close.",
      features: ["Relax back 45 min", "Relax full body 60 min", "Premium ritual", "Elegantly printed packaging"],
    },
  },
];

export const packageDescriptionHtml = (p: DefaultPackage, lang: "mk" | "en") => `<p>${p[lang].description}</p>`;
