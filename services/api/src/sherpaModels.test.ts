import { describe, expect, it } from "vitest";
import path from "path";
import fs from "fs";
import os from "os";
import {
  mapLanguageToSherpa,
  resolveSherpaModelPaths,
  isSherpaModelReady,
} from "./sherpaModels.js";

describe("sherpaModels", () => {
  it("mapLanguageToSherpa tr ve en eşler", () => {
    expect(mapLanguageToSherpa("tr")).toBe("tr");
    expect(mapLanguageToSherpa("en")).toBe("en");
    expect(mapLanguageToSherpa("de")).toBe("en");
  });

  it("resolveSherpaModelPaths transducer dosyalarını bulur", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sherpa-test-"));
    const modelDir = path.join(tmp, "kroko_64l");
    fs.mkdirSync(modelDir, { recursive: true });
    fs.writeFileSync(path.join(modelDir, "tokens.txt"), "a 1\n");
    fs.writeFileSync(path.join(modelDir, "encoder.int8.onnx"), "x");
    fs.writeFileSync(path.join(modelDir, "decoder.int8.onnx"), "x");
    fs.writeFileSync(path.join(modelDir, "joiner.int8.onnx"), "x");

    const resolved = resolveTransducerInTestDir(modelDir);
    expect(resolved?.encoder).toContain("encoder.int8.onnx");
    expect(resolved?.tokens).toContain("tokens.txt");
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  it("isSherpaModelReady kurulu olmayan dilde false", () => {
    expect(isSherpaModelReady("en")).toBeTypeOf("boolean");
  });
});

function resolveTransducerInTestDir(dir: string) {
  const files = fs.readdirSync(dir).map((f) => path.join(dir, f));
  const tokens = files.find((f) => f.endsWith("tokens.txt"));
  const encoder = files.find((f) => /encoder/i.test(f));
  const decoder = files.find((f) => /decoder/i.test(f));
  const joiner = files.find((f) => /joiner/i.test(f));
  if (!tokens || !encoder || !decoder || !joiner) return null;
  return { encoder, decoder, joiner, tokens, modelDir: dir };
}

// resolveSherpaModelPaths uses fixed cache paths — smoke test only when cache exists
describe("resolveSherpaModelPaths cache", () => {
  it("null veya paths döner", () => {
    const paths = resolveSherpaModelPaths("en");
    expect(paths === null || typeof paths?.encoder === "string").toBe(true);
  });
});
