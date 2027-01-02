import { useEffect, useRef, useState } from "react";

import concern from "@/assets/ayra-concern.webp.asset.json";
import eyesClosed from "@/assets/ayra-eyes-closed.webp.asset.json";
import listening from "@/assets/ayra-listening.webp.asset.json";
import mouthAh from "@/assets/ayra-mouth-ah.webp.asset.json";
import mouthOh from "@/assets/ayra-mouth-oh.webp.asset.json";
import portrait from "@/assets/ayra-portrait.webp.asset.json";
import smile from "@/assets/ayra-smile.webp.asset.json";
import surprise from "@/assets/ayra-surprise.webp.asset.json";
import thinking from "@/assets/ayra-thinking.webp.asset.json";
import { useAyra } from "@/lib/boss/voice";
import { cn } from "@/lib/utils";

// Where each expression sits on the portrait, as a share of its width and height.
const EYES = { left: "30.816%", top: "33.691%", width: "38.628%", height: "7.812%" };
const MOUTH = { left: "38.194%", top: "45.166%", width: "23.438%", height: "10.01%" };
const FACES = [
  { id: "smile", src: smile.url },
  { id: "thinking", src: thinking.url },
  { id: "concern", src: concern.url },
  { id: "surprise", src: surprise.url },
] as const;

export function AyraFigure() {
  const mode = useAyra((s) => s.mode);
  const mouth = useAyra((s) => s.mouth);
  const expression = useAyra((s) => s.expression);
  const [blink, setBlink] = useState(false);
  const [micro, setMicro] = useState(false);
  const figure = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer = 0;
    let active = true;
    const next = (delay: number) => {
      timer = window.setTimeout(() => {
        if (!active) return;
        setBlink(true);
        timer = window.setTimeout(() => {
          if (!active) return;
          setBlink(false);
          next(Math.random() < 0.18 ? 170 + Math.random() * 90 : 2300 + Math.random() * 3600);
        }, 95 + Math.random() * 65);
      }, delay);
    };
    next(1300 + Math.random() * 900);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    // A tiny, occasional smile keeps her present without making her constantly grin.
    setMicro(false);
    if (
      mode !== "idle" ||
      expression !== "neutral" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let timer = 0;
    let active = true;
    const next = () => {
      timer = window.setTimeout(() => {
        if (!active) return;
        setMicro(true);
        timer = window.setTimeout(() => {
          if (!active) return;
          setMicro(false);
          next();
        }, 1250 + Math.random() * 650);
      }, 6500 + Math.random() * 5500);
    };
    next();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [mode, expression]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // She makes gentle eye contact by following the pointer, never with a sudden movement.
    const lean = (e: PointerEvent) => {
      const el = figure.current;
      if (!el || e.pointerType === "touch") return;
      const x = e.clientX / window.innerWidth - 0.5;
      const y = e.clientY / window.innerHeight - 0.5;
      el.style.setProperty("--px", `${(x * 9).toFixed(1)}px`);
      el.style.setProperty("--py", `${(y * 5).toFixed(1)}px`);
      el.style.setProperty("--look-x", `${(x * 2.2).toFixed(2)}deg`);
      el.style.setProperty("--look-y", `${(y * -1.4).toFixed(2)}deg`);
    };
    window.addEventListener("pointermove", lean, { passive: true });
    return () => window.removeEventListener("pointermove", lean);
  }, []);

  const shown = micro && mode === "idle" && expression === "neutral" ? "smile" : expression;

  return (
    <div className="ayra-frame">
      <div
        ref={figure}
        data-mode={mode}
        data-expression={shown}
        className={cn(
          "ayra-figure",
          mode === "listening" && "ayra-listen",
          mode === "thinking" && "ayra-think",
          mode === "speaking" && "ayra-talk",
        )}
      >
        <div className="ayra-sway">
          <div className="ayra-breath">
            <img
              src={portrait.url}
              alt="AYRA, the AI CEO"
              fetchPriority="high"
              width={1152}
              height={2048}
              className="inset-0 size-full"
              draggable={false}
            />
            {FACES.map((face) => (
              <img
                key={face.id}
                src={face.src}
                alt=""
                width={1152}
                height={2048}
                fetchPriority="low"
                className={cn(
                  "ayra-expression inset-0 size-full",
                  shown === face.id ? "opacity-100" : "opacity-0",
                )}
                draggable={false}
              />
            ))}
            <img
              src={mouthOh.url}
              alt=""
              style={MOUTH}
              className={cn(
                "transition-opacity duration-75",
                mouth === "oh" ? "opacity-100" : "opacity-0",
              )}
            />
            <img
              src={mouthAh.url}
              alt=""
              style={MOUTH}
              className={cn(
                "transition-opacity duration-75",
                mouth === "ah" ? "opacity-100" : "opacity-0",
              )}
            />
            <img
              src={listening.url}
              alt=""
              width={1152}
              height={2048}
              className={cn(
                "inset-0 size-full transition-opacity duration-500",
                mode === "listening" ? "opacity-100" : "opacity-0",
              )}
            />
            <img
              src={eyesClosed.url}
              alt=""
              style={EYES}
              className={cn("transition-opacity duration-75", blink ? "opacity-100" : "opacity-0")}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
