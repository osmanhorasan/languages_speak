import { describe, expect, it } from "vitest";
import {
  formatVoiceSelectionError,
  pickVoiceForLanguage,
  type InstalledVoice,
} from "./localTts.js";

const VOICES: InstalledVoice[] = [
  { name: "Microsoft Zira Desktop", culture: "en-US", gender: "Female", enabled: true },
  { name: "Microsoft David Desktop", culture: "en-US", gender: "Male", enabled: true },
  { name: "Microsoft Emel Desktop", culture: "tr-TR", gender: "Female", enabled: true },
];

describe("pickVoiceForLanguage", () => {
  it("dil + cinsiyet eslesmesini tercih eder", () => {
    const pick = pickVoiceForLanguage(VOICES, "tr", "female");
    expect(pick.voice?.name).toBe("Microsoft Emel Desktop");
    expect(pick.exact).toBe(true);
  });

  it("erkek sesi yoksa ayni dildeki baska cinsiyeti kullanir", () => {
    const pick = pickVoiceForLanguage(VOICES, "tr", "male");
    expect(pick.voice?.name).toBe("Microsoft Emel Desktop");
    expect(pick.exact).toBe(false);
    expect(pick.fallback).toBe("gender");
  });

  it("dil sesi yoksa ingilizceye duser", () => {
    const pick = pickVoiceForLanguage(VOICES, "de", "female");
    expect(pick.voice?.name).toBe("Microsoft Zira Desktop");
    expect(pick.fallback).toBe("language");
  });

  it("hic ses yoksa hata uretir", () => {
    const selection = pickVoiceForLanguage([], "tr", "male");
    expect(selection.voice).toBeNull();
    const message = formatVoiceSelectionError("tr", "male", selection);
    expect(message).toContain("Erkek TTS sesi bulunamadi");
  });
});
