/**
 * Default Vigour treatments: the one list used to seed the booking database, and later the
 * `$app:service` metaobjects in Shopify (Darko edits them there; English via Translate & Adapt).
 *
 * `key` is the metaobject handle and the stable id in booking links (`?service=relax-full`).
 * `dbName` is the name the Service table has always used: keep it, existing rows match on it.
 */

export type ServiceCategory = "relax" | "sports" | "special";
export type ServiceBadge = "popular" | "intense" | "premium";

type Texts = { title: string; variant: string; description: string; benefit: string };

export interface DefaultService {
  key: string;
  dbName: string;
  minutes: number;
  price: number; // MKD
  category: ServiceCategory;
  badge?: ServiceBadge;
  position: number;
  mk: Texts;
  en: Texts;
}

export const DEFAULT_SERVICES: DefaultService[] = [
  {
    key: "relax-full",
    dbName: "Релакс масажа - Цело тело",
    minutes: 60,
    price: 1300,
    category: "relax",
    badge: "popular",
    position: 1,
    mk: {
      title: "Релакс Масажа",
      variant: "Цело тело",
      description:
        "Нежни, флуидни движења за ослободување од стрес, смирување на нервниот систем и подобрување на циркулацијата на целото тело.",
      benefit: "Длабока релаксација",
    },
    en: {
      title: "Relax Massage",
      variant: "Full body",
      description:
        "Gentle, flowing strokes that release stress, calm the nervous system and improve circulation through the whole body.",
      benefit: "Deep relaxation",
    },
  },
  {
    key: "sports-full",
    dbName: "Спортска масажа - Цело тело",
    minutes: 60,
    price: 1500,
    category: "sports",
    badge: "intense",
    position: 2,
    mk: {
      title: "Спортска Масажа",
      variant: "Цело тело",
      description:
        "Длабоко-ткивен притисок, истегнување и таргетирање на мускулните јазли (trigger points) за забрзано закрепнување по тренинг или напор.",
      benefit: "Длабоко ткиво",
    },
    en: {
      title: "Sports Massage",
      variant: "Full body",
      description:
        "Deep-tissue pressure, stretching and work on muscle knots (trigger points) for faster recovery after training or effort.",
      benefit: "Deep tissue",
    },
  },
  {
    key: "relax-back",
    dbName: "Релакс масажа - Грб",
    minutes: 45,
    price: 800,
    category: "relax",
    position: 3,
    mk: {
      title: "Релакс Масажа",
      variant: "Грб & Врат",
      description:
        "Фокусиран третман на грбот, рамениот појас и вратот за брзо олеснување на затегнатоста предизвикана од долго седење во канцеларија.",
      benefit: "Олеснување на грб",
    },
    en: {
      title: "Relax Massage",
      variant: "Back & neck",
      description:
        "A focused treatment for the back, shoulders and neck that quickly eases the tension of long hours at a desk.",
      benefit: "Back relief",
    },
  },
  {
    key: "sports-back",
    dbName: "Спортска масажа - Грб",
    minutes: 45,
    price: 1000,
    category: "sports",
    position: 4,
    mk: {
      title: "Спортска Масажа",
      variant: "Грб & Рамена",
      description:
        "Интензивна терапија за 'рбетниот столб, лопатките и трапезите. Го зголемува опсегот на движење и ја намалува болката во мускулите.",
      benefit: "Терапевтски притисок",
    },
    en: {
      title: "Sports Massage",
      variant: "Back & shoulders",
      description:
        "Intensive work on the spine, shoulder blades and trapezius. Improves range of motion and reduces muscle pain.",
      benefit: "Therapeutic pressure",
    },
  },
  {
    key: "feet",
    dbName: "Масажа на стапала (Рефлексологија)",
    minutes: 45,
    price: 500,
    category: "special",
    position: 5,
    mk: {
      title: "Масажа на Стапала",
      variant: "Рефлексологија",
      description:
        "Стимулација на рефлексните точки на стапалата што го ослободува заморот во нозете и го стимулира балансот на целиот организам.",
      benefit: "Тешки нозе & циркулација",
    },
    en: {
      title: "Foot Massage",
      variant: "Reflexology",
      description:
        "Stimulating the reflex points of the feet relieves tired legs and supports the balance of the whole body.",
      benefit: "Heavy legs & circulation",
    },
  },
  {
    key: "premium-full",
    dbName: "Премиум масажа - Цело тело напред и назад",
    minutes: 75,
    price: 2500,
    category: "special",
    badge: "premium",
    position: 6,
    mk: {
      title: "Премиум Масажа",
      variant: "Цело тело напред & назад",
      description:
        "Најкомплетниот спа ритуал: комбинација на терапевтски притисок и релакс техники за целото тело, рацете, нозете, вратот и скалпот.",
      benefit: "Комплетна регенерација",
    },
    en: {
      title: "Premium Massage",
      variant: "Full body, front & back",
      description:
        "Our most complete ritual: therapeutic pressure and relaxation techniques for the whole body, arms, legs, neck and scalp.",
      benefit: "Complete regeneration",
    },
  },
];

/** Rows for the Prisma Service table when a shop has none yet. */
export function defaultServiceRows(shop: string) {
  return DEFAULT_SERVICES.map((s) => ({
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
