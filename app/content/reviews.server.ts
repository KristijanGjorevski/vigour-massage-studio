/**
 * Default client reviews: seeded once as `$app:review` metaobjects (Macedonian), with English
 * registered as a translation. Darko edits, adds or deletes them in Content → Metaobjects.
 *
 * These are the sample reviews from the first design. Replace them with real ones before launch.
 */

type ReviewTexts = {
  author: string;
  text: string;
  detail: string;
};

export interface DefaultReview {
  key: string; // metaobject handle
  rating: number;
  position: number;
  mk: ReviewTexts;
  en: ReviewTexts;
}

export const DEFAULT_REVIEWS: DefaultReview[] = [
  {
    key: "review-stefan",
    rating: 5,
    position: 1,
    mk: {
      author: "Стефан К.",
      text: "После месеци константна болка во вратот и главоболки од 8 часа дневно пред компјутер, уште по првиот третман кај Дарко почувствував огромно олеснување. Точно знае каде е проблемот и со каков притисок да пристапи.",
      detail: "Спортска масажа · Скопје",
    },
    en: {
      author: "Stefan K.",
      text: "After months of constant neck pain and headaches from 8 hours a day at the computer, I felt huge relief after my very first treatment with Darko. He knows exactly where the problem is and how much pressure to use.",
      detail: "Sports massage · Skopje",
    },
  },
  {
    key: "review-elena",
    rating: 5,
    position: 2,
    mk: {
      author: "Елена М.",
      text: "Амбиентот е совршено смирувачки, а релакс масажата е на ниво на врвен спа центар. Дарко е исклучително професионален и внимателен. Се чувствував целосно препородена по 60 минути.",
      detail: "Релакс масажа (цело тело)",
    },
    en: {
      author: "Elena M.",
      text: "The setting is perfectly calming, and the relax massage is on the level of a top spa. Darko is extremely professional and attentive. I felt completely renewed after 60 minutes.",
      detail: "Relax massage (full body)",
    },
  },
  {
    key: "review-aleksandar",
    rating: 5,
    position: 3,
    mk: {
      author: "Александар П.",
      text: "Како рекреативен тркач, спортската масажа во Vigour ми е задолжителен ритуал за регенерација. Длабок притисок врз нозете и грбот, без непотребна болка, и одлични совети за вежби дома.",
      detail: "Спортска масажа · Аеродром",
    },
    en: {
      author: "Aleksandar P.",
      text: "As a recreational runner, the sports massage at Vigour is my must-have recovery ritual. Deep pressure on the legs and back without needless pain, and great tips for exercises at home.",
      detail: "Sports massage · Aerodrom",
    },
  },
  {
    key: "review-marija",
    rating: 5,
    position: 4,
    mk: {
      author: "Марија Т.",
      text: "Масажата на стапала и рефлексологијата се неверојатно искуство! Стојам цел ден на нозе и чувствував постојан замор. Ефектот беше моментален, чекорот веднаш ми олесна. Чисто 10/10!",
      detail: "Масажа на стапала · Карпош",
    },
    en: {
      author: "Marija T.",
      text: "The foot massage and reflexology are an amazing experience! I stand on my feet all day and felt constantly tired. The effect was instant, my step felt lighter right away. A clear 10/10!",
      detail: "Foot massage · Karpoš",
    },
  },
];
