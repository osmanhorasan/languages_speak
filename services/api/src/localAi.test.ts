import { describe, expect, it } from "vitest";
import { splitIntoSentences } from "./localAi.js";

describe("splitIntoSentences", () => {
  it("birden fazla cümleyi ayırır", () => {
    expect(splitIntoSentences("Beni duyuyor musun? Ne kadar duyuyorsun")).toEqual([
      "Beni duyuyor musun?",
      "Ne kadar duyuyorsun",
    ]);
  });

  it("tek cümleyi olduğu gibi döndürür", () => {
    expect(splitIntoSentences("Merhaba dünya")).toEqual(["Merhaba dünya"]);
  });

  it("nokta ve ünlemleri korur", () => {
    expect(splitIntoSentences("Geldim. Gördüm! Yendim.")).toEqual([
      "Geldim.",
      "Gördüm!",
      "Yendim.",
    ]);
  });

  it("boş metinde boş dizi döner", () => {
    expect(splitIntoSentences("   ")).toEqual([]);
  });
});
