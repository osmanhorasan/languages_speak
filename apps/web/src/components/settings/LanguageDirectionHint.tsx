import { LANGUAGES, languageLabel, resolveSessionLanguages } from "@/lib/constants";
import { useAppStore } from "@/store/appStore";

export function LanguageDirectionHint() {
  const incomingLang = useAppStore((s) => s.incomingLang);
  const outgoingLang = useAppStore((s) => s.outgoingLang);
  const langs = resolveSessionLanguages(incomingLang, outgoingLang);

  return (
    <div className="lang-direction-hint">
      <p>
        <strong>Karsidan size:</strong> {languageLabel(langs.remoteSpeakLanguage)} algilanir →{" "}
        {languageLabel(langs.hearLanguage)} cevrilir (kulaklik)
      </p>
      <p>
        <strong>Sizden karsiya:</strong> {languageLabel(langs.userSpeakLanguage)} algilanir →{" "}
        {languageLabel(langs.sendLanguage)} cevrilir (sanal mikrofon)
      </p>
      <p className="hint tip-note">
        Ham {languageLabel(langs.remoteSpeakLanguage)} duyuyorsaniz WhatsApp hoparloru{" "}
        <strong>CABLE Input</strong> olmali (fiziksel kulaklik degil). Kulakliginizda yalnizca{" "}
        {languageLabel(langs.hearLanguage)} ceviri duymalisiniz. Gelen ses cubugu karsı taraf
        konusunca yukselmeli.
      </p>
    </div>
  );
}

export { LANGUAGES };
