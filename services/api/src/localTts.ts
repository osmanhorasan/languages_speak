import { execFile } from "child_process";
import { randomUUID } from "crypto";
import { readFileSync, unlinkSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { promisify } from "util";
import type { TtsVoiceGender } from "@languages-speak/shared";

const execFileAsync = promisify(execFile);

const CULTURES: Record<string, string> = {
  tr: "tr-TR",
  en: "en-US",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
  it: "it-IT",
  ru: "ru-RU",
  ja: "ja-JP",
  zh: "zh-CN",
  ko: "ko-KR",
  ar: "ar-SA",
  pt: "pt-BR",
};

const VOICE_INSTALL_HINT =
  "Windows Ayarlar > Zaman ve dil > Konusma > Sesler bolumunden ilgili dil icin ses paketi ekleyin (ornek: Turkce Ahmet/Emel, Ingilizce David/Zira).";

export interface InstalledVoice {
  name: string;
  culture: string;
  gender: string;
  enabled?: boolean;
}

export interface VoiceSelection {
  voice: InstalledVoice | null;
  exact?: boolean;
  fallback?: string;
  missingGender?: string;
  installedForLanguage?: string;
  available?: string[];
}

let voicesCache: InstalledVoice[] | null = null;
let voicesCacheAt = 0;
const VOICES_CACHE_MS = 30_000;

function escapePs(text: string): string {
  return text.replace(/'/g, "''").replace(/[\r\n]+/g, " ");
}

function escapePsString(value: string): string {
  return `'${String(value).replace(/'/g, "''")}'`;
}

export function normalizeTtsGender(gender: string): TtsVoiceGender {
  return gender === "male" ? "male" : "female";
}

export function cultureForLanguage(language: string): string {
  return CULTURES[language] ?? CULTURES.en;
}

/** Hedef dil için DOĞRU dilde bir Windows sesi kurulu mu? (yanlış dile düşmeden). */
export async function hasNativeVoiceForLanguage(language: string): Promise<boolean> {
  const voices = await listInstalledVoices();
  const targetCulture = cultureForLanguage(language);
  return voices.some(
    (voice) => voice.enabled !== false && matchesCulture(voice.culture, targetCulture)
  );
}

function culturePrefix(culture: string): string {
  return culture.split("-")[0].toLowerCase();
}

function matchesCulture(voiceCulture: string, targetCulture: string): boolean {
  const voice = voiceCulture.toLowerCase();
  const target = targetCulture.toLowerCase();
  return voice === target || voice.startsWith(`${culturePrefix(target)}-`);
}

export function pickVoiceForLanguage(
  voices: InstalledVoice[],
  language: string,
  gender: string
): VoiceSelection {
  const targetCulture = cultureForLanguage(language);
  const targetGender = normalizeTtsGender(gender) === "male" ? "Male" : "Female";
  const enabled = voices.filter((voice) => voice.enabled !== false);

  const sameCultureAndGender = enabled.find(
    (voice) => matchesCulture(voice.culture, targetCulture) && voice.gender === targetGender
  );
  if (sameCultureAndGender) {
    return { voice: sameCultureAndGender, exact: true };
  }

  const sameCultureAnyGender = enabled.find((voice) =>
    matchesCulture(voice.culture, targetCulture)
  );
  if (sameCultureAnyGender) {
    return {
      voice: sameCultureAnyGender,
      exact: false,
      fallback: "gender",
      missingGender: targetGender,
      installedForLanguage: sameCultureAnyGender.gender,
    };
  }

  const englishFallback = enabled.find(
    (voice) =>
      matchesCulture(voice.culture, cultureForLanguage("en")) &&
      voice.gender === targetGender
  );
  if (englishFallback) {
    return { voice: englishFallback, exact: false, fallback: "language" };
  }

  const anyEnglish = enabled.find((voice) =>
    matchesCulture(voice.culture, cultureForLanguage("en"))
  );
  if (anyEnglish) {
    return { voice: anyEnglish, exact: false, fallback: "language" };
  }

  if (enabled.length > 0) {
    return { voice: enabled[0], exact: false, fallback: "any" };
  }

  return { voice: null, exact: false, missingGender: targetGender };
}

export function formatVoiceSelectionError(
  language: string,
  gender: string,
  selection: VoiceSelection
): string {
  const targetCulture = cultureForLanguage(language);
  const label = normalizeTtsGender(gender) === "male" ? "Erkek" : "Kadin";
  if (selection.missingGender) {
    const langHint =
      selection.installedForLanguage != null
        ? ` ${targetCulture} icin yalnizca ${selection.installedForLanguage} sesi var.`
        : "";
    return `${label} TTS sesi bulunamadi.${langHint} ${VOICE_INSTALL_HINT}`;
  }
  return `TTS sesi bulunamadi. ${VOICE_INSTALL_HINT}`;
}

async function runPowerShellJson(scriptBody: string): Promise<unknown> {
  const psPath = join(tmpdir(), `ls-tts-${randomUUID()}.ps1`);
  const script = `
$ErrorActionPreference = 'Stop'
${scriptBody}
`;
  writeFileSync(psPath, script, "utf8");

  try {
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", psPath],
      { timeout: 45000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return null;
    return JSON.parse(trimmed) as unknown;
  } finally {
    try {
      unlinkSync(psPath);
    } catch {
      /* ignore */
    }
  }
}

export async function listInstalledVoices(force = false): Promise<InstalledVoice[]> {
  if (!force && voicesCache && Date.now() - voicesCacheAt < VOICES_CACHE_MS) {
    return voicesCache;
  }

  const data = await runPowerShellJson(`
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = @(
  $s.GetInstalledVoices() | ForEach-Object {
    $info = $_.VoiceInfo
    [PSCustomObject]@{
      name = $info.Name
      culture = $info.Culture.Name
      gender = $info.Gender.ToString()
      enabled = $_.Enabled
    }
  }
)
$voices | ConvertTo-Json -Compress
`);

  voicesCache = Array.isArray(data) ? (data as InstalledVoice[]) : data ? [data as InstalledVoice] : [];
  voicesCacheAt = Date.now();
  return voicesCache;
}

export function normalizeTtsRate(rate: unknown): number {
  const n = Number(rate);
  if (!Number.isFinite(n)) return 0;
  return Math.max(-10, Math.min(10, Math.round(n)));
}

export async function synthesizeLocalSpeech(
  text: string,
  language = "tr",
  gender: string = "female",
  rate = 0
): Promise<Buffer> {
  const voices = await listInstalledVoices();
  const selection = pickVoiceForLanguage(voices, language, gender);
  if (!selection.voice) {
    throw new Error(formatVoiceSelectionError(language, gender, selection));
  }

  const wavPath = join(tmpdir(), `ls-tts-${randomUUID()}.wav`);
  const psPath = join(tmpdir(), `ls-tts-${randomUUID()}.ps1`);
  const voiceName = selection.voice.name;
  const speechRate = normalizeTtsRate(rate);

  const script = `
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SelectVoice(${escapePsString(voiceName)})
$s.Rate = ${speechRate}
$s.SetOutputToWaveFile('${wavPath.replace(/\\/g, "\\\\")}')
$s.Speak('${escapePs(text)}')
$s.Dispose()
`;

  writeFileSync(psPath, script, "utf8");

  try {
    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", psPath],
      { timeout: 45000, windowsHide: true }
    );
    return readFileSync(wavPath);
  } finally {
    try {
      unlinkSync(psPath);
    } catch {
      /* ignore */
    }
    try {
      unlinkSync(wavPath);
    } catch {
      /* ignore */
    }
  }
}
