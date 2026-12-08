/**
 * Default Vigour programs: seeded once as Shopify products (tag `vigour-program`) with their
 * exercise videos as `$app:exercise` metaobjects. Darko edits them in Shopify admin afterwards;
 * English is registered as a translation (Macedonian is the primary language).
 *
 * The first exercise of each program is the free preview; the others unlock after purchase.
 * Video IDs start empty: Darko adds the YouTube IDs in Admin → Content → Metaobjects.
 */

export const PROGRAM_TAG = "vigour-program";
export const PROGRAMS_COLLECTION = {
  handle: "programs",
  mk: { title: "Програми" },
  en: { title: "Programs" },
};

/** The package option: online only, or online plus massages in the studio. */
export const PACKAGE_OPTION = {
  mk: { name: "Пакет", online: "Онлајн", plus: "Онлајн + студио" },
  en: { name: "Package", online: "Online", plus: "Online + studio" },
};

/** Headings inside the product description. */
export const DESCRIPTION_HEADINGS = {
  mk: { forWho: "За кого е", curriculum: "Што содржи" },
  en: { forWho: "Who it is for", curriculum: "What it includes" },
};

export type ProgramLevel = "beginner" | "intermediate" | "all" | "after_injury";

export interface DefaultExercise {
  key: string; // metaobject handle
  minutes: number;
  mk: { title: string };
  en: { title: string };
}

type ProgramTexts = {
  title: string;
  description: string;
  forWho: string[];
  curriculum: string[];
  studioNote: string;
};

export interface DefaultProgram {
  key: string;
  handle: string; // product handle
  weeks: number;
  videos: number;
  dailyMinutes: number;
  level: ProgramLevel;
  price: { online: number; plus: number }; // MKD
  exercises: string[]; // DefaultExercise keys, the free preview first
  mk: ProgramTexts;
  en: ProgramTexts;
}

export const DEFAULT_EXERCISES: DefaultExercise[] = [
  { key: "back-intro", minutes: 1.75, mk: { title: "Вовед: Здрав грб" }, en: { title: "Introduction: Healthy Back" } },
  {
    key: "back-cat-cow",
    minutes: 3,
    mk: { title: "Мачка-Крава (Cat-Cow) со сегментално движење" },
    en: { title: "Cat-Cow with segmental movement" },
  },
  {
    key: "back-piriformis",
    minutes: 4,
    mk: { title: "Пириформис истегнување (Олеснување на ишијас)" },
    en: { title: "Piriformis stretch (sciatica relief)" },
  },
  { key: "back-glute-bridge", minutes: 3.5, mk: { title: "Глутеален мост со задршка" }, en: { title: "Glute bridge with hold" } },
  { key: "neck-intro", minutes: 1.17, mk: { title: "Вовед: Врат и рамена" }, en: { title: "Introduction: Neck and Shoulders" } },
  {
    key: "neck-trapezius-stretch",
    minutes: 2,
    mk: { title: "Истегнување на вратна мускулатура и трапез" },
    en: { title: "Neck and trapezius stretch" },
  },
  {
    key: "neck-shoulder-circles",
    minutes: 3,
    mk: { title: "Кружна мобилизација на лопатките" },
    en: { title: "Shoulder blade circles" },
  },
  {
    key: "neck-deep-flexors",
    minutes: 2.5,
    mk: { title: "Изометриско зајакнување на длабоките вратни флексори" },
    en: { title: "Isometric strengthening of the deep neck flexors" },
  },
  { key: "knee-intro", minutes: 2.08, mk: { title: "Вовед: Силно колено" }, en: { title: "Introduction: Strong Knee" } },
  { key: "mobility-intro", minutes: 0.97, mk: { title: "Вовед: Мобилност 30+" }, en: { title: "Introduction: Mobility 30+" } },
];

export const DEFAULT_PROGRAMS: DefaultProgram[] = [
  {
    key: "back",
    handle: "program-healthy-back",
    weeks: 6,
    videos: 18,
    dailyMinutes: 15,
    level: "beginner",
    price: { online: 1990, plus: 4490 },
    exercises: ["back-intro", "back-cat-cow", "back-piriformis", "back-glute-bridge"],
    mk: {
      title: "Здрав грб",
      description:
        "Програма за болка во долниот грб и ишијас. Од намалување на болката до јак кор што го штити грбот.",
      forWho: [
        "Работиш седејќи повеќе од 6 часа дневно",
        "Те боли долниот грб наутро или после седење",
        "Имаш ишијас или дискус хернија (со одобрение од лекар)",
      ],
      curriculum: [
        "Недела 1 и 2: намалување на болката, дишење и нежна мобилност",
        "Недела 3 и 4: стабилност на кор и колк",
        "Недела 5 и 6: јакнење и навики за превенција",
      ],
      studioNote: "+ 3 спортски масажи на грб",
    },
    en: {
      title: "Healthy Back",
      description:
        "A program for lower back pain and sciatica. From easing the pain to a strong core that protects your back.",
      forWho: [
        "You sit for more than 6 hours a day",
        "Your lower back hurts in the morning or after sitting",
        "You have sciatica or a disc herniation (with your doctor's approval)",
      ],
      curriculum: [
        "Weeks 1 and 2: easing the pain, breathing and gentle mobility",
        "Weeks 3 and 4: core and hip stability",
        "Weeks 5 and 6: strength and habits that prevent pain",
      ],
      studioNote: "+ 3 sports back massages",
    },
  },
  {
    key: "neck",
    handle: "program-neck-shoulders",
    weeks: 4,
    videos: 12,
    dailyMinutes: 10,
    level: "beginner",
    price: { online: 1490, plus: 3090 },
    exercises: ["neck-intro", "neck-trapezius-stretch", "neck-shoulder-circles", "neck-deep-flexors"],
    mk: {
      title: "Врат и рамена",
      description: "За канцелариска болка во вратот и рамената. 10 минути дневно, може и на работа.",
      forWho: [
        "Работиш на компјутер",
        "Често имаш главоболки од вратот",
        "Рамената ти се „кај ушите“ на крајот од денот",
      ],
      curriculum: [
        "Недела 1: ослободување на затегнатоста",
        "Недела 2: мобилност на вратот и градниот дел",
        "Недела 3 и 4: држење и јакнење на лопатките",
      ],
      studioNote: "+ 2 спортски масажи на грб",
    },
    en: {
      title: "Neck and Shoulders",
      description: "For office neck and shoulder pain. 10 minutes a day, even at work.",
      forWho: [
        "You work at a computer",
        "You often get headaches from your neck",
        "Your shoulders are up by your ears at the end of the day",
      ],
      curriculum: [
        "Week 1: releasing the tension",
        "Week 2: neck and upper back mobility",
        "Weeks 3 and 4: posture and shoulder blade strength",
      ],
      studioNote: "+ 2 sports back massages",
    },
  },
  {
    key: "knee",
    handle: "program-strong-knee",
    weeks: 8,
    videos: 24,
    dailyMinutes: 20,
    level: "after_injury",
    price: { online: 2490, plus: 6290 },
    exercises: ["knee-intro"],
    mk: {
      title: "Силно колено",
      description: "Постепено враќање на силата и сигурноста во коленото после повреда или операција.",
      forWho: [
        "Имал си повреда на лигамент или менискус",
        "Те боли коленото на скали или при трчање",
        "Лекарот ти препорачал вежби",
      ],
      curriculum: [
        "Недела 1 и 2: движење без болка и активирање на квадрицепсот",
        "Недела 3 до 5: сила и баланс",
        "Недела 6 до 8: скокови, промена на правец, враќање во спорт",
      ],
      studioNote: "+ 3 спортски масажи на цело тело",
    },
    en: {
      title: "Strong Knee",
      description: "A gradual return of strength and confidence in your knee after an injury or surgery.",
      forWho: [
        "You have had a ligament or meniscus injury",
        "Your knee hurts on stairs or when running",
        "Your doctor has recommended exercises",
      ],
      curriculum: [
        "Weeks 1 and 2: pain-free movement and waking up the quadriceps",
        "Weeks 3 to 5: strength and balance",
        "Weeks 6 to 8: jumps, changes of direction and a return to sport",
      ],
      studioNote: "+ 3 sports full-body massages",
    },
  },
  {
    key: "mobility",
    handle: "program-mobility-30",
    weeks: 4,
    videos: 12,
    dailyMinutes: 15,
    level: "all",
    price: { online: 1290, plus: 3890 },
    exercises: ["mobility-intro"],
    mk: {
      title: "Мобилност 30+",
      description:
        "За колкови, грб и рамена што се вкочанети. Ќе се чувствуваш полесно уште од првата недела.",
      forWho: [
        "Се чувствуваш вкочанет наутро",
        "Сакаш да почнеш со тренинг без повреда",
        "Трчаш или играш рекреативно",
      ],
      curriculum: [
        "Недела 1: колкови и глуждови",
        "Недела 2: граден дел и рамена",
        "Недела 3 и 4: комплетни рутини од 15 минути",
      ],
      studioNote: "+ 2 спортски масажи на цело тело",
    },
    en: {
      title: "Mobility 30+",
      description: "For stiff hips, back and shoulders. You will feel lighter from the very first week.",
      forWho: [
        "You feel stiff in the morning",
        "You want to start training without getting injured",
        "You run or play sports for fun",
      ],
      curriculum: [
        "Week 1: hips and ankles",
        "Week 2: upper back and shoulders",
        "Weeks 3 and 4: complete 15-minute routines",
      ],
      studioNote: "+ 2 sports full-body massages",
    },
  },
];

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The product description: intro, who it is for, and the week-by-week plan. */
export function programDescriptionHtml(p: DefaultProgram, lang: "mk" | "en") {
  const t = p[lang];
  const h = DESCRIPTION_HEADINGS[lang];
  const list = (items: string[]) => `<ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join("")}</ul>`;
  return (
    `<p>${escapeHtml(t.description)}</p>` +
    `<h3>${escapeHtml(h.forWho)}</h3>${list(t.forWho)}` +
    `<h3>${escapeHtml(h.curriculum)}</h3>${list(t.curriculum)}`
  );
}
