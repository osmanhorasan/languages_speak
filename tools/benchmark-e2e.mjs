#!/usr/bin/env node
/**
 * E2E gecikme benchmark — çeviri ve TTS sürelerini ayrı ölçer.
 *
 * Kullanım:
 *   node tools/benchmark-e2e.mjs [metin] [kaynak] [hedef]
 *
 * Örnek:
 *   node tools/benchmark-e2e.mjs "Merhaba nasılsın" tr en
 */
const API_PORT = process.env.PORT || 3001;
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const text = process.argv[2] ?? "Merhaba nasılsın";
const source = process.argv[3] ?? "tr";
const target = process.argv[4] ?? "en";

async function postJson(path, body) {
  const t0 = Date.now();
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return { data, ms: Date.now() - t0 };
}

async function benchmark() {
  console.log(`Metin: ${text}`);
  console.log(`Yön: ${source} → ${target}`);
  console.log("---");

  const quality = await postJson("/api/translate-local", {
    text,
    source,
    target,
    mode: "quality",
  });
  console.log(`Çeviri (quality): ${quality.ms} ms → ${quality.data.translated}`);

  const fast = await postJson("/api/translate-local", {
    text,
    source,
    target,
    mode: "fast",
  });
  console.log(`Çeviri (fast):    ${fast.ms} ms → ${fast.data.translated}`);

  const ttsStart = Date.now();
  const ttsRes = await fetch(`${API_BASE}/api/tts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: quality.data.translated,
      language: target,
      gender: "female",
      rate: 3,
    }),
  });
  const ttsBuf = await ttsRes.arrayBuffer();
  const ttsMs = Date.now() - ttsStart;
  if (!ttsRes.ok) throw new Error(`TTS HTTP ${ttsRes.status}`);
  console.log(`TTS:              ${ttsMs} ms · ${ttsBuf.byteLength} byte`);

  const speak = await postJson("/api/speak", {
    text,
    sourceLang: source,
    targetLang: target,
    ttsLang: target,
    ttsRate: 3,
  });
  console.log(`Speak (monolit):  ${speak.ms} ms · timing:`, speak.data.timing);

  console.log("---");
  console.log(
    `Parçalı pipeline tahmini: ${quality.ms + ttsMs} ms (çeviri + TTS, ayrı istekler)`
  );
}

benchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
