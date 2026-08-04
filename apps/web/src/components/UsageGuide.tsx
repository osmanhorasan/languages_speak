export function UsageGuide() {
  return (
    <section className="panel usage-guide">
      <h2 className="panel__title">WhatsApp Desktop (VB-Cable)</h2>
      <ol>
        <li>
          WhatsApp: <strong>Mikrofon → CABLE Output</strong>, <strong>Hoparlör → CABLE Input</strong>
        </li>
        <li>Languages Speak: gelen ses modu <strong>VB-Cable</strong></li>
        <li>
          <strong>Space</strong> basılı tut → konuş → bırak
        </li>
      </ol>

      <p className="tip-note">
        WhatsApp hoparlörü fiziksel kulaklıktaysa çeviri çalışmaz — ses CABLE Input&apos;a gitmeli.
      </p>
    </section>
  );
}
