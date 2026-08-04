import type { PipelineStage } from "./speechPipeline";

const STAGE_LABELS: Record<PipelineStage | "idle", string> = {
  idle: "Bekliyor",
  transcribing: "Ses tanınıyor",
  translating: "Çevriliyor",
  synthesizing: "Ses sentezleniyor",
  playing: "Oynatılıyor",
  done: "Hazır",
  skipped: "Atlandı",
};

const DETAIL_LABELS: Record<string, string> = {
  cok_kisa: "çok kısa ses",
  dusuk_enerji: "düşük enerji",
  gurultu: "gürültü / tekrar",
  ceviri_bos: "boş çeviri",
  sanal_mic_yok: "sanal mikrofon seçili değil",
  kulaklik_yok: "kulaklık seçili değil",
  ses_oynatma: "ses oynatılamadı",
  bos_metin: "boş tanıma",
  zaman_asimi: "zaman aşımı",
  pipeline_hatasi: "işlem hatası",
};

export function labelPipelineStage(stage: PipelineStage | "idle", detail?: string | null): string {
  const base = STAGE_LABELS[stage] ?? stage;
  if (stage !== "skipped" || !detail) return base;
  const extra = DETAIL_LABELS[detail];
  return extra ? `${base} (${extra})` : base;
}
