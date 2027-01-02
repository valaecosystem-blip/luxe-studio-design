import { create } from "zustand";

import { expressionFor, type Expression } from "./expression";
import { useBoss } from "./store";

export type Mouth = "closed" | "oh" | "ah";
type AyraState = {
  mode: "idle" | "listening" | "thinking" | "speaking";
  mouth: Mouth;
  expression: Expression;
  heard: string;
  problem: string;
};

export const useAyra = create<AyraState>()(() => ({
  mode: "idle",
  mouth: "closed",
  expression: "neutral",
  heard: "",
  problem: "",
}));

/** The part of the browser's speech recognition this app uses; TypeScript ships no types for it. */
type Recognition = {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

let recognition: Recognition | null = null;
let ticker = 0;
let settle = 0;
let turn = 0;

function shape(ch: string): Mouth {
  if (/[aei]/i.test(ch)) return "ah";
  if (/[\sbmp.,?!:;'"]/i.test(ch) || !ch) return "closed";
  return "oh";
}

/** Changes whenever the Boss starts something new, so a late reply knows not to speak. */
export const currentTurn = () => turn;

export function hush() {
  window.clearInterval(ticker);
  window.clearTimeout(settle);
  turn += 1;
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  useAyra.setState({ mode: "idle", mouth: "closed", expression: "neutral" });
}

/** Moves AYRA's lips through the text, and speaks it aloud when her voice is on. */
export function speak(text: string) {
  hush();
  let anchor = { pos: 0, at: performance.now() };
  let aloud = false;
  const expression = expressionFor(text);
  const rate = 14;
  const done = () => {
    window.clearInterval(ticker);
    useAyra.setState({ mode: "idle", mouth: "closed" });
    settle = window.setTimeout(() => {
      if (useAyra.getState().mode === "idle") useAyra.setState({ expression: "neutral" });
    }, 2400);
  };
  useAyra.setState({ mode: "speaking", expression });
  if (useBoss.getState().prefs.voice && "speechSynthesis" in window) {
    const lang = /[\u0900-\u097f]/.test(text) ? "hi" : "en";
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith(lang));
    const voice =
      voices.find((v) => /female|samantha|zira|heera|aria|jenny|neerja/i.test(v.name)) ??
      voices.find((v) => v.lang === "en-IN") ??
      voices[0];
    if (voice) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.pitch = 1.08;
      u.rate = 0.98;
      u.onboundary = (e) => {
        anchor = { pos: e.charIndex, at: performance.now() };
      };
      u.onend = done;
      u.onerror = () => {
        aloud = false;
      };
      aloud = true;
      window.speechSynthesis.speak(u);
    }
  }
  ticker = window.setInterval(() => {
    const pos = Math.floor(anchor.pos + ((performance.now() - anchor.at) / 1000) * rate);
    if (pos > text.length + (aloud ? 60 : 0)) {
      done();
      return;
    }
    const mouth = shape(text.charAt(pos));
    if (useAyra.getState().mouth !== mouth) useAyra.setState({ mouth });
  }, 80);
}

export function stopListening() {
  recognition?.stop();
}

/** Listens once and hands over what was said. The language follows the browser. */
export function listen(done: (said: string) => void) {
  const w = window as unknown as Record<string, (new () => Recognition) | undefined>;
  const Ctor = w["SpeechRecognition"] ?? w["webkitSpeechRecognition"];
  hush();
  if (!Ctor) {
    useAyra.setState({
      problem: "This browser can't listen. Try Chrome or Edge, or type instead.",
    });
    return;
  }
  let finalText = "";
  let failed = false;
  recognition?.abort();
  const r = new Ctor();
  recognition = r;
  r.lang = navigator.language || "en-IN";
  r.interimResults = true;
  r.onresult = (e) => {
    finalText = Array.from(e.results)
      .map((x) => x[0]?.transcript ?? "")
      .join(" ");
    useAyra.setState({ heard: finalText });
  };
  r.onerror = (e) => {
    failed = true;
    const blocked = e.error === "not-allowed" || e.error === "service-not-allowed";
    useAyra.setState({
      expression: "concern",
      problem: blocked
        ? "The microphone is blocked. Allow it in your browser, or open the panel in its own tab."
        : e.error === "no-speech"
          ? "I didn't hear anything. Tap the microphone and try again."
          : "I couldn't listen just now. Try again, or type instead.",
    });
  };
  r.onend = () => {
    if (recognition === r) recognition = null;
    useAyra.setState({ mode: "idle", heard: "", expression: failed ? "concern" : "neutral" });
    if (!failed && finalText) done(finalText);
  };
  useAyra.setState({ mode: "listening", expression: "smile", heard: "", problem: "" });
  try {
    r.start();
  } catch {
    useAyra.setState({
      mode: "idle",
      expression: "concern",
      problem: "I couldn't start listening. Try again, or type instead.",
    });
  }
}
