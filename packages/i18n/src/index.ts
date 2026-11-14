export type Locale = "sq" | "mk" | "en";

const copy = {
  sq: {
    languageNames: { sq: "Shqip", mk: "Македонски", en: "English" },
    homeEyebrow: "SPORTI NA BASHKON",
    homeTitle: "Gjej lojën tënde.",
    homeSubtitle: "Lojtarë, ndeshje dhe ekipe — gjithçka nis këtu.",
    activitiesTitle: "Zgjidh aktivitetin",
    activitiesCaption: "Sportet dhe lojërat që mund të eksplorosh",
    loading: "Duke ngarkuar aktivitetet…",
    errorTitle: "Katalogu nuk u ngarkua",
    errorBody: "Kontrollo lidhjen me API-n dhe provo përsëri.",
    retry: "Provo përsëri",
    empty: "Nuk ka aktivitete të disponueshme.",
    pilot: "PILOT",
    footer: "EKIPA • Maqedonia e Veriut",
  },
  mk: {
    languageNames: { sq: "Албански", mk: "Македонски", en: "English" },
    homeEyebrow: "СПОРТОТ НЕ ПОВРЗУВА",
    homeTitle: "Најди ја својата игра.",
    homeSubtitle: "Играчи, натпревари и тимови — сè започнува тука.",
    activitiesTitle: "Избери активност",
    activitiesCaption: "Спортови и игри што можеш да ги истражиш",
    loading: "Се вчитуваат активностите…",
    errorTitle: "Каталогот не се вчита",
    errorBody: "Провери ја врската со API и обиди се повторно.",
    retry: "Обиди се повторно",
    empty: "Нема достапни активности.",
    pilot: "ПИЛОТ",
    footer: "EKIPA • Северна Македонија",
  },
  en: {
    languageNames: { sq: "Shqip", mk: "Македонски", en: "English" },
    homeEyebrow: "SPORT BRINGS US TOGETHER",
    homeTitle: "Find your game.",
    homeSubtitle: "Players, matches, and teams — start right here.",
    activitiesTitle: "Choose an activity",
    activitiesCaption: "Sports and games ready to explore",
    loading: "Loading activities…",
    errorTitle: "The catalog could not load",
    errorBody: "Check the API connection and try again.",
    retry: "Try again",
    empty: "No activities are available.",
    pilot: "PILOT",
    footer: "EKIPA • North Macedonia",
  },
} as const;

export function getCopy(locale: Locale) {
  return copy[locale];
}
