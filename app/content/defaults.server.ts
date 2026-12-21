/**
 * Default Vigour treatments: the one list used to seed the booking database and the `$app:service`
 * metaobjects in Shopify (Darko edits them on the app's "Третмани" page or in admin; English via
 * Translate & Adapt). It follows Darko's price list of December 2026 (sections 01–03 and the home
 * visit); the maderotherapy and body-wrap packages from section 04 are products (packages.server.ts).
 *
 * `key` is the metaobject handle and the stable id in booking links (`?service=relax-full`). The
 * old "sports" handles now hold the Deep Tissue massage, so links made before the rename still work.
 * `dbName` is the name a brand-new Service table row gets before Shopify is first read.
 * The card texts (description, benefit) are drafts until Darko approves them.
 */

/** The tabs of the services section: the price list's sections 01, 02 and 03. */
export type ServiceCategory = "massage" | "recovery" | "therapy";
export type ServiceBadge = "popular" | "intense" | "premium";
/** The group on the services page: neck & shoulders, back / partial body, full body, or targeted therapy (any area). */
export type BodyArea = "neck" | "partial" | "full" | "any";

type Texts = { title: string; variant: string; description: string; benefit: string };

export interface DefaultService {
  key: string;
  dbName: string;
  minutes: number;
  price: number; // MKD
  category: ServiceCategory;
  /** Empty for the home visit: it comes after the groups. */
  bodyArea?: BodyArea;
  badge?: ServiceBadge;
  /** Booked by Viber or phone, not online (the home visit): the card shows Viber, the booking form leaves it out. */
  contactOnly?: boolean;
  position: number;
  mk: Texts;
  en: Texts;
}

const recovery = (area: { mk: string; en: string }) => ({
  mk: `Терапевтска масажа комбинирана со техники избрани според вашите потреби (акупунктура, електростимулација, вендузи, киропрактика), ${area.mk}.`,
  en: `Therapeutic massage combined with techniques chosen for your needs (acupuncture, electrostimulation, cupping, chiropractic), ${area.en}.`,
});
const recoveryNeck = recovery({ mk: "за вратот и рамената", en: "for the neck and shoulders" });
const recoveryPartial = recovery({ mk: "за делот од телото што ви треба", en: "for the part of the body you need" });
const recoveryFull = recovery({ mk: "за целото тело", en: "for the whole body" });

export const DEFAULT_SERVICES: DefaultService[] = [
  // 01 Massage treatments
  {
    key: "neck-shoulders",
    dbName: "Масажа на врат и рамена - горен дел на грбот",
    minutes: 30,
    price: 900,
    category: "massage",
    bodyArea: "neck",
    position: 1,
    mk: {
      title: "Масажа на врат и рамена",
      variant: "горен дел на грбот",
      description:
        "Краток, фокусиран третман за вратот, рамената и горниот дел на грбот, што ја ослободува напнатоста од седење и работа на компјутер.",
      benefit: "Брзо олеснување",
    },
    en: {
      title: "Neck & Shoulders",
      variant: "upper back",
      description:
        "A short, focused treatment for the neck, shoulders and upper back that releases the tension of sitting and computer work.",
      benefit: "Quick relief",
    },
  },
  {
    key: "relax-back",
    dbName: "Релакс масажа - парцијална грб / нозе",
    minutes: 45,
    price: 1000,
    category: "massage",
    bodyArea: "partial",
    position: 2,
    mk: {
      title: "Релакс масажа",
      variant: "парцијална грб / нозе",
      description:
        "Нежни, флуидни движења на делот од телото што ви треба најмногу, најчесто грбот и вратот, за опуштање и подобра циркулација.",
      benefit: "Олеснување на грб",
    },
    en: {
      title: "Relax Massage",
      variant: "partial back / legs",
      description:
        "Gentle, flowing strokes on the area you need most, usually the back and neck, to unwind and improve circulation.",
      benefit: "Back relief",
    },
  },
  {
    key: "relax-full",
    dbName: "Релакс масажа - цело тело",
    minutes: 60,
    price: 1500,
    category: "massage",
    bodyArea: "full",
    badge: "popular",
    position: 3,
    mk: {
      title: "Релакс масажа",
      variant: "цело тело",
      description:
        "Нежни, флуидни движења за ослободување од стрес, смирување на нервниот систем и подобрување на циркулацијата на целото тело.",
      benefit: "Длабока релаксација",
    },
    en: {
      title: "Relax Massage",
      variant: "full body",
      description:
        "Gentle, flowing strokes that release stress, calm the nervous system and improve circulation through the whole body.",
      benefit: "Deep relaxation",
    },
  },
  {
    key: "sports-back",
    dbName: "Длабинска масажа - парцијална грб / нозе",
    minutes: 45,
    price: 1300,
    category: "massage",
    bodyArea: "partial",
    position: 4,
    mk: {
      title: "Длабинска масажа",
      variant: "парцијална грб / нозе",
      description:
        "Силен, длабок притисок на грбот, рамената и вратот, за мускулни јазли, вкочанетост и болка од долго седење или тренинг.",
      benefit: "Терапевтски притисок",
    },
    en: {
      title: "Deep Tissue Massage",
      variant: "partial back / legs",
      description:
        "Firm, deep pressure on the back, shoulders and neck for muscle knots, stiffness and pain from long sitting or training.",
      benefit: "Therapeutic pressure",
    },
  },
  {
    key: "sports-full",
    dbName: "Длабинска масажа - цело тело",
    minutes: 60,
    price: 1800,
    category: "massage",
    bodyArea: "full",
    badge: "intense",
    position: 5,
    mk: {
      title: "Длабинска масажа",
      variant: "цело тело",
      description:
        "Длабоко-ткивен притисок, истегнување и работа на мускулните јазли (trigger points) низ целото тело, за побрзо закрепнување по тренинг или напор.",
      benefit: "Длабоко ткиво",
    },
    en: {
      title: "Deep Tissue Massage",
      variant: "full body",
      description:
        "Deep-tissue pressure, stretching and work on muscle knots (trigger points) through the whole body, for faster recovery after training or effort.",
      benefit: "Deep tissue",
    },
  },
  {
    key: "premium-full",
    dbName: "Премиум релакс масажа - Цело тело, напред и назад",
    minutes: 75,
    price: 2500,
    category: "massage",
    bodyArea: "full",
    badge: "premium",
    position: 6,
    mk: {
      title: "Премиум релакс масажа",
      variant: "Цело тело, напред и назад",
      description:
        "Нашиот најкомплетен релакс ритуал: бавни, нежни техники за целото тело, рацете, нозете, вратот и скалпот.",
      benefit: "Комплетна регенерација",
    },
    en: {
      title: "Premium Relaxation Massage",
      variant: "Full body, front & back",
      description:
        "Our most complete relaxation ritual: slow, gentle techniques for the whole body, arms, legs, neck and scalp.",
      benefit: "Complete regeneration",
    },
  },
  {
    key: "premium-deep",
    dbName: "Премиум длабинска масажа - Цело тело, напред и назад",
    minutes: 90,
    price: 3000,
    category: "massage",
    bodyArea: "full",
    badge: "premium",
    position: 7,
    mk: {
      title: "Премиум длабинска масажа",
      variant: "Цело тело, напред и назад",
      description:
        "Нашиот најдолг третман за длабоко ткиво: темелна работа на секоја мускулна група, напред и назад, за тело под голем напор.",
      benefit: "Целосно закрепнување",
    },
    en: {
      title: "Premium Deep Tissue Massage",
      variant: "Full body, front & back",
      description:
        "Our longest deep-tissue treatment: thorough work on every muscle group, front and back, for a body under heavy strain.",
      benefit: "Full recovery",
    },
  },
  // 02 Specialized treatments
  {
    key: "recovery-neck",
    dbName: "Регенеративен третман - врат и рамена",
    minutes: 50,
    price: 1500,
    category: "recovery",
    bodyArea: "neck",
    position: 8,
    mk: { title: "Регенеративен третман", variant: "врат и рамена", description: recoveryNeck.mk, benefit: "Прилагоден на вас" },
    en: { title: "Recovery Treatment", variant: "neck & shoulders", description: recoveryNeck.en, benefit: "Tailored to you" },
  },
  {
    key: "recovery-partial",
    dbName: "Регенеративен третман - парцијална грб / нозе",
    minutes: 65,
    price: 2000,
    category: "recovery",
    bodyArea: "partial",
    position: 9,
    mk: { title: "Регенеративен третман", variant: "парцијална грб / нозе", description: recoveryPartial.mk, benefit: "Прилагоден на вас" },
    en: { title: "Recovery Treatment", variant: "partial back / legs", description: recoveryPartial.en, benefit: "Tailored to you" },
  },
  {
    key: "recovery-full",
    dbName: "Регенеративен третман - цело тело",
    minutes: 80,
    price: 2500,
    category: "recovery",
    bodyArea: "full",
    position: 10,
    mk: { title: "Регенеративен третман", variant: "цело тело", description: recoveryFull.mk, benefit: "Прилагоден на вас" },
    en: { title: "Recovery Treatment", variant: "full body", description: recoveryFull.en, benefit: "Tailored to you" },
  },
  // 03 Individual therapies
  {
    key: "electrostimulation",
    dbName: "Електростимулација - Индивидуална терапија",
    minutes: 25,
    price: 600,
    category: "therapy",
    bodyArea: "any",
    position: 11,
    mk: {
      title: "Електростимулација",
      variant: "Индивидуална терапија",
      description: "Благи електрични импулси ги активираат и опуштаат мускулите, ја намалуваат болката и го забрзуваат опоравувањето.",
      benefit: "Помалку болка",
    },
    en: {
      title: "Electrostimulation",
      variant: "Individual therapy",
      description: "Gentle electrical impulses activate and relax the muscles, ease pain and speed up recovery.",
      benefit: "Less pain",
    },
  },
  {
    key: "cupping",
    dbName: "Терапија со вендузи - Индивидуална терапија",
    minutes: 25,
    price: 700,
    category: "therapy",
    bodyArea: "any",
    position: 12,
    mk: {
      title: "Терапија со вендузи",
      variant: "Индивидуална терапија",
      description: "Вендузите го креваат ткивото и го засилуваат протокот на крв, против мускулна напнатост и вкочанетост.",
      benefit: "Подобра циркулација",
    },
    en: {
      title: "Cupping Therapy",
      variant: "Individual therapy",
      description: "The cups lift the tissue and boost blood flow, against muscle tension and stiffness.",
      benefit: "Better circulation",
    },
  },
  {
    key: "acupuncture",
    dbName: "Акупунктура - Индивидуална терапија",
    minutes: 25,
    price: 800,
    category: "therapy",
    bodyArea: "any",
    position: 13,
    mk: {
      title: "Акупунктура",
      variant: "Индивидуална терапија",
      description: "Тенки игли во точно одредени точки, за помалку болка и напнатост и за поддршка на закрепнувањето.",
      benefit: "Намалување на болка",
    },
    en: {
      title: "Acupuncture",
      variant: "Individual therapy",
      description: "Fine needles in specific points to reduce pain and tension and support recovery.",
      benefit: "Pain relief",
    },
  },
  {
    key: "chiropractic",
    dbName: "Киропрактичен третман - Индивидуална терапија",
    minutes: 25,
    price: 900,
    category: "therapy",
    bodyArea: "any",
    position: 14,
    mk: {
      title: "Киропрактичен третман",
      variant: "Индивидуална терапија",
      description: "Нежни мануелни техники за подвижност на 'рбетот и зглобовите, кога грбот или вратот се „заглавени“.",
      benefit: "Подвижност",
    },
    en: {
      title: "Chiropractic Treatment",
      variant: "Individual therapy",
      description: "Gentle manual techniques for spine and joint mobility, when the back or neck feels stuck.",
      benefit: "Mobility",
    },
  },
  {
    key: "electroacupuncture",
    dbName: "Електроакупунктура - Индивидуална терапија",
    minutes: 25,
    price: 1000,
    category: "therapy",
    bodyArea: "any",
    position: 15,
    mk: {
      title: "Електроакупунктура",
      variant: "Индивидуална терапија",
      description: "Акупунктура засилена со благ електричен импулс низ иглите, за подлабок и подолг ефект врз болката.",
      benefit: "Подлабок ефект",
    },
    en: {
      title: "Electroacupuncture",
      variant: "Individual therapy",
      description: "Acupuncture enhanced with a gentle electrical pulse through the needles, for a deeper and longer effect on pain.",
      benefit: "Deeper effect",
    },
  },
  // 04 Home visit (the packages of section 04 are products)
  {
    key: "home-visit",
    dbName: "Домашна посета - Транспорт и третман",
    minutes: 60,
    price: 3000,
    category: "massage",
    contactOnly: true,
    position: 16,
    mk: {
      title: "Домашна посета",
      variant: "Транспорт и третман",
      description: "Масажа во вашиот дом, со вклучен транспорт. Терминот го договараме преку Viber или телефон.",
      benefit: "Без патување",
    },
    en: {
      title: "Home Visit",
      variant: "Travel & treatment",
      description: "A massage in your own home, travel included. We arrange the time by Viber or phone.",
      benefit: "No travel",
    },
  },
];

/** Handles of treatments that are no longer offered (removed from Shopify by the price-list update). */
export const RETIRED_SERVICE_KEYS = ["feet"];

/** Rows for the Prisma Service table when a shop has none yet (bookable treatments only). */
export function defaultServiceRows(shop: string) {
  return DEFAULT_SERVICES.filter((s) => !s.contactOnly).map((s) => ({
    shop,
    key: s.key,
    sortOrder: s.position,
    name: s.dbName,
    description: s.mk.description,
    price: s.price,
    duration: s.minutes,
  }));
}

/**
 * Default opening hours (studio time, Europe/Skopje), saved to Shopify on the first dashboard load.
 * The client changes them on the app's "Работно време" page. Index 0 = Sunday, as in Date.getDay();
 * null = closed that day.
 */
export const DEFAULT_OPENING_HOURS: { days: Array<{ open: string; close: string } | null> } = {
  days: [
    { open: "12:00", close: "18:00" },
    { open: "10:00", close: "22:00" },
    { open: "10:00", close: "22:00" },
    { open: "10:00", close: "22:00" },
    { open: "10:00", close: "22:00" },
    { open: "10:00", close: "22:00" },
    { open: "10:00", close: "22:00" },
  ],
};
