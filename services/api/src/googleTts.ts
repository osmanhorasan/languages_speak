const TTS_LANG_CODES: Record<string, string> = {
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

/** Google TTS ~200 karakter sınırı — cümle/kelime sınırından böl. */
export function splitForTts(text: string, maxLen = 180): string[] {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.match(/[^.!?…]+[.!?…]*\s*/g) ?? [clean];
  const out: string[] = [];
  let buffer = "";

  const pushWords = (sentence: string) => {
    const words = sentence.split(" ");
    let line = "";
    for (const word of words) {
      if ((line + " " + word).trim().length > maxLen) {
        if (line) out.push(line.trim());
        line = word;
      } else {
        line = (line + " " + word).trim();
      }
    }
    if (line) out.push(line.trim());
  };

  for (const sentence of sentences) {
    const s = sentence.trim();
    if (!s) continue;
    if (s.length > maxLen) {
      if (buffer) {
        out.push(buffer.trim());
        buffer = "";
      }
      pushWords(s);
    } else if ((buffer + " " + s).trim().length > maxLen) {
      if (buffer) out.push(buffer.trim());
      buffer = s;
    } else {
      buffer = (buffer + " " + s).trim();
    }
  }
  if (buffer) out.push(buffer.trim());
  return out;
}

async function fetchTtsChunk(text: string, lang: string, timeoutMs = 4000): Promise<Buffer> {
  const tl = TTS_LANG_CODES[lang] ?? lang;
  const url =
    "https://translate.google.com/translate_tts?" +
    new URLSearchParams({
      ie: "UTF-8",
      client: "tw-ob",
      tl,
      q: text,
    });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        // Tarayıcı benzeri UA olmadan Google 403 döndürür.
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Referer: "https://translate.google.com/",
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Google TTS HTTP ${res.status}`);
    }
    return Buffer.from(await res.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

/** Ücretsiz Google TTS (anahtarsız) — Windows sesi olmayan diller için (ör. Türkçe). MP3 döner. */
export async function synthesizeGoogleTts(text: string, language = "tr"): Promise<Buffer> {
  const chunks = splitForTts(text);
  if (chunks.length === 0) return Buffer.alloc(0);

  const parts: Buffer[] = [];
  for (const chunk of chunks) {
    parts.push(await fetchTtsChunk(chunk, language));
  }
  return Buffer.concat(parts);
}
