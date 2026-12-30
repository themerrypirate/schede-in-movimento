let ctx: AudioContext | null = null;

/** Browsers allow sound only after a touch: called when a set is ticked, so the end of the rest can be heard. */
export function readyChime(): void {
  try {
    ctx ??= new AudioContext();
    if (ctx.state !== "running") ctx.resume().catch(() => {});
  } catch {}
}

/** Three short beeps. */
export async function playChime(): Promise<void> {
  if (!ctx) return;
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  try {
    // On iPhone: heard over the music, which only gets quieter for a moment.
    if (session) session.type = "transient";
    if (ctx.state !== "running") await ctx.resume();
    for (let i = 0; i < 3; i++) {
      const at = ctx.currentTime + 0.05 + i * 0.28;
      const tone = ctx.createOscillator();
      const gain = ctx.createGain();
      tone.frequency.value = i === 2 ? 1175 : 880;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.6, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      tone.connect(gain).connect(ctx.destination);
      tone.start(at);
      tone.stop(at + 0.24);
    }
  } catch {}
  setTimeout(() => {
    if (session) session.type = "auto";
  }, 1200);
}
