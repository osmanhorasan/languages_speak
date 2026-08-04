import { normalizeTranscript } from "../audio/transcriptFilter";
import { localTranslate, type TranslateMode } from "../free/localApi";

export interface PartialTranslateOptions {
  sourceLang: string;
  targetLang: string;
  debounceMs?: number;
  minChars?: number;
  mode?: TranslateMode;
  onPartial: (source: string, translated?: string) => void;
  onError?: (message: string) => void;
}

export class PartialTranslateDebouncer {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastTranslatedSource = "";
  private generation = 0;

  constructor(private readonly options: PartialTranslateOptions) {}

  push(source: string): void {
    const normalized = normalizeTranscript(source);
    if (!normalized) return;

    this.options.onPartial(normalized);

    if (normalized.length < (this.options.minChars ?? 4)) return;
    if (normalized === this.lastTranslatedSource) return;

    if (this.timer) clearTimeout(this.timer);

    this.timer = setTimeout(() => {
      this.timer = null;
      void this.translateNow(normalized);
    }, this.options.debounceMs ?? 280);
  }

  private async translateNow(source: string): Promise<void> {
    const gen = ++this.generation;
    try {
      const translated = normalizeTranscript(
        await localTranslate(
          source,
          this.options.sourceLang,
          this.options.targetLang,
          this.options.mode ?? "fast"
        )
      );
      if (gen !== this.generation) return;
      if (!translated) return;
      this.lastTranslatedSource = source;
      this.options.onPartial(source, translated);
    } catch (err) {
      if (gen !== this.generation) return;
      this.options.onError?.(String(err));
    }
  }

  reset(): void {
    this.generation += 1;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.lastTranslatedSource = "";
  }
}
