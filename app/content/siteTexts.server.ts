/**
 * Default longer storefront texts and FAQ: seeded as `$app:site_text` and `$app:faq` metaobjects
 * (Macedonian), with English registered as a translation. Darko edits them in Content → Metaobjects
 * and the English in Translate & Adapt. They used to be in the theme extension's locale files, which
 * Shopify caps at 15 KB each and which the merchant cannot edit.
 *
 * A site text's handle is where it is shown; the blocks look it up by that handle.
 */

type Texts = { mk: string; en: string };

export interface DefaultSiteText extends Texts {
  key: string; // metaobject handle
  label: string;
}

export interface DefaultFaq {
  key: string; // metaobject handle
  position: number;
  mk: { question: string; answer: string };
  en: { question: string; answer: string };
}

export const DEFAULT_SITE_TEXTS: DefaultSiteText[] = [
  {
    key: "hero-subheading",
    label: "Home: hero, text under the heading",
    mk: "Релакс и длабинска масажа во Скопје, со програми за рехабилитација дома. Закажи онлајн и плати во готово во студиото.",
    en: "Relaxation and deep tissue massage in Skopje, plus rehabilitation programs you continue at home. Book online in a minute and pay in cash at the studio.",
  },
  {
    key: "pain-map-subheading",
    label: "Pain map: text under the heading",
    mk: "Изберете зона на телото за стручна препорака за масажа и вежби.",
    en: "Choose the area of your body where you feel discomfort to get an expert recommendation for the right massage and recovery exercises.",
  },
  {
    key: "pain-map-disclaimer",
    label: "Pain map: note under the map",
    mk: "Препораката не заменува медицинска дијагноза. Ако болката е изразена или трае подолго, консултирајте лекар.",
    en: "This recommendation does not replace a medical diagnosis. If pain is severe or persistent, consult a doctor.",
  },
  {
    key: "services-subheading",
    label: "Treatments: text under the heading",
    mk: "Третмани за ослободување од мускулна напнатост, подобра циркулација и закрепнување.",
    en: "Every treatment is aimed at deep release of muscle tension, better circulation and full recovery of your body.",
  },
  {
    key: "how-it-works-subheading",
    label: "How it works: text under the heading",
    mk: "Изберете третман и резервирајте онлајн брзо, без чекање.",
    en: "Quick, easy and no waiting — choose the best treatment for your body with instant online booking.",
  },
  {
    key: "how-it-works-step1-desc",
    label: "How it works: step 1",
    mk: "Изберете релакс или спортска масажа, или побарајте препорака преку мапата.",
    en: "Browse our relaxation or sports massages, or use the interactive pain map for a recommendation.",
  },
  {
    key: "how-it-works-step2-desc",
    label: "How it works: step 2",
    mk: "Изберете ден и слободен час; потврдата пристигнува веднаш.",
    en: "Pick the day and free time that fits your schedule, with instant confirmation.",
  },
  {
    key: "how-it-works-step3-desc",
    label: "How it works: step 3",
    mk: "Посетете го студиото во Скопје во закажаниот термин.",
    en: "Visit our studio in Skopje at the time you booked.",
  },
  {
    key: "how-it-works-step4-desc",
    label: "How it works: step 4",
    mk: "Плаќате во готово во студиото, на денот на третманот.",
    en: "You pay in cash at the studio, on the day of your treatment.",
  },
  {
    key: "founder-bio",
    label: "Founder: bio",
    mk: "Со долгогодишно искуство во анатомија и терапевтски техники, во Vigour помагам при хронична болка во грбот и вратот и ја подобрувам подвижноста.",
    en: "With years of dedication to body anatomy and therapeutic techniques, my goal at Vigour is to help you get free of chronic back and neck pain, regain easy mobility and reset a tired body.",
  },
  {
    key: "programs-subheading",
    label: "Programs: text under the heading",
    mk: "Кратки видео-водичи со домашни вежби за закрепнување и долгорочни резултати.",
    en: "Massage resets the body and the right exercises keep the result. Watch the short video guides for recovery at home.",
  },
  {
    key: "packages-subheading",
    label: "Packages: text under the heading",
    mk: "Заштедете со пакет третмани или подарете релаксирачко искуство.",
    en: "Invest in the long-term health of your body and save, or give your loved ones a top relaxation experience.",
  },
  {
    key: "reels-subheading",
    label: "Videos: text under the heading",
    mk: "Истите видеа што ги гледаш на Instagram и TikTok, собрани на едно место.",
    en: "The same videos you see on Instagram and TikTok, collected in one place.",
  },
  {
    key: "reviews-subheading",
    label: "Reviews: text under the heading",
    mk: "Искрени впечатоци од клиенти што ја вратија леснотијата во телото преку индивидуалниот пристап во Vigour.",
    en: "Honest impressions from people who got the ease back in their bodies thanks to the individual approach at Vigour.",
  },
  {
    key: "booking-description",
    label: "Booking: text under the heading",
    mk: "Изберете третман, датум и слободен час за закрепнување.",
    en: "Choose a treatment, the date you want and a free time for a complete recovery of your body.",
  },
  {
    key: "contact-subheading",
    label: "Contact: text under the heading",
    mk: "За прашања и директен контакт, пишете ни на Viber или Instagram.",
    en: "The fastest way to ask a question or talk directly to the therapist is a message on Viber or Instagram.",
  },
  {
    key: "footer-tagline",
    label: "Footer: line under the logo",
    mk: "Масажа и рехабилитација во Скопје од 2025. Олеснување во студио, вежби дома.",
    en: "Massage and rehabilitation in Skopje, since 2025. Relief in the studio, a solution with exercises from home.",
  },
];

export const DEFAULT_FAQS: DefaultFaq[] = [
  {
    key: "faq-booking",
    position: 1,
    mk: {
      question: "Морам да закажам однапред?",
      answer: "Препорачуваме онлајн закажување. За истиот ден, пишете ни на Viber.",
    },
    en: {
      question: "Do I need to book in advance?",
      answer: "Online booking is recommended, but same-day questions can be sent on Viber.",
    },
  },
  {
    key: "faq-payment",
    position: 2,
    mk: {
      question: "Како се плаќа?",
      answer: "Во готово во студиото, на денот на третманот. Плаќање со картичка моментално не е достапно.",
    },
    en: {
      question: "How do I pay?",
      answer: "In cash at the studio, on the day of your treatment. Card payment isn't available at the moment.",
    },
  },
  {
    key: "faq-before",
    position: 3,
    mk: {
      question: "Што да направам пред третманот?",
      answer: "Дојдете удобно облечени и јавете ни како се чувствувате пред третманот.",
    },
    en: {
      question: "What should I do before the treatment?",
      answer: "Come dressed comfortably and tell us how you are feeling before the treatment.",
    },
  },
  {
    key: "faq-cancel",
    position: 4,
    mk: {
      question: "Може ли да ја откажам резервацијата?",
      answer: "Да. Известете нè најмалку 24 часа однапред по Viber или телефон.",
    },
    en: {
      question: "Can I cancel my appointment?",
      answer: "Yes. Please let us know at least 24 hours before via Viber or phone.",
    },
  },
  {
    key: "faq-acute-pain",
    position: 5,
    mk: {
      question: "Дали има масажа за акутна болка?",
      answer: "Терапевтот ќе ја процени болката. При акутна состојба, консултирајте лекар.",
    },
    en: {
      question: "Do you treat acute pain?",
      answer: "The therapist will assess the pain area. If you have an acute medical condition, consult a doctor.",
    },
  },
];
