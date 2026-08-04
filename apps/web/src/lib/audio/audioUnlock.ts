/** Tarayıcı ses bağlamını kullanıcı tıklamasıyla aç (Chrome suspended AudioContext). */
export async function unlockAudioContext(): Promise<void> {
  if (typeof AudioContext === "undefined") return;
  const ctx = new AudioContext();
  try {
    if (ctx.state === "suspended") await ctx.resume();
  } finally {
    await ctx.close();
  }
}

export async function ensureAudioContextRunning(ctx: AudioContext): Promise<void> {
  if (ctx.state === "suspended") await ctx.resume();
}
