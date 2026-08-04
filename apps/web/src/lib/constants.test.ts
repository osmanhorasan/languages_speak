import { describe, expect, it } from "vitest";
import { resolveSessionLanguages } from "./constants";

describe("resolveSessionLanguages", () => {
  it("TR kulaklik / EN karsi taraf", () => {
    const langs = resolveSessionLanguages("tr", "en");
    expect(langs.hearLanguage).toBe("tr");
    expect(langs.sendLanguage).toBe("en");
    expect(langs.remoteSpeakLanguage).toBe("en");
    expect(langs.userSpeakLanguage).toBe("tr");
  });

  it("EN kulaklik / TR karsi taraf", () => {
    const langs = resolveSessionLanguages("en", "tr");
    expect(langs.remoteSpeakLanguage).toBe("tr");
    expect(langs.userSpeakLanguage).toBe("en");
  });
});
