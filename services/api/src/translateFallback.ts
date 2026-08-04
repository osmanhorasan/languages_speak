const LANG_CODES: Record<string, string> = {
  tr: "tr",
  en: "en",
  de: "de",
  es: "es",
  fr: "fr",
  it: "it",
  ru: "ru",
  ja: "ja",
  zh: "zh-CN",
  ko: "ko",
  ar: "ar",
  pt: "pt",
};

export async function translateGoogleFree(
  text: string,
  source: string,
  target: string,
  timeoutMs = 2500
): Promise<string> {
  const sl = LANG_CODES[source] ?? source;
  const tl = LANG_CODES[target] ?? target;
  const url =
    "https://translate.googleapis.com/translate_a/single?" +
    new URLSearchParams({
      client: "gtx",
      sl,
      tl,
      dt: "t",
      q: text,
    });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": "LanguagesSpeak/1.0" },
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    throw new Error(`Yedek çeviri HTTP ${res.status}`);
  }

  const data = (await res.json()) as unknown;
  const parts = Array.isArray(data) ? data[0] : null;
  if (!Array.isArray(parts)) return text;

  return parts
    .map((p) => (Array.isArray(p) ? p[0] : null))
    .filter(Boolean)
    .join("")
    .trim();
}
