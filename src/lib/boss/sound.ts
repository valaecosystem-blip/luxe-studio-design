import { useBoss } from "./store";

let ctx: AudioContext | null = null;

/** Short interface sounds. Silent unless the Boss switches them on. */
export function play(kind: "tap" | "good" | "alert") {
  const { sound, volume } = useBoss.getState().prefs;
  if (!sound || volume === 0) return;
  ctx ??= new AudioContext();
  const notes = { tap: [420], good: [523, 784], alert: [330, 247] }[kind];
  notes.forEach((hz, i) => {
    if (!ctx) return;
    const t = ctx.currentTime + i * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, t);
    gain.gain.setValueAtTime((volume / 100) * (kind === "tap" ? 0.08 : 0.16), t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "tap" ? 0.05 : 0.22));
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.25);
  });
}
