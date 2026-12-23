import { useEffect, useRef, useState } from "react";

import eyesClosed from "@/assets/ayra-eyes-closed.webp.asset.json";
import listening from "@/assets/ayra-listening.webp.asset.json";
import mouthAh from "@/assets/ayra-mouth-ah.webp.asset.json";
import mouthOh from "@/assets/ayra-mouth-oh.webp.asset.json";
import portrait from "@/assets/ayra-portrait.webp.asset.json";
import { useAyra } from "@/lib/boss/voice";
import { cn } from "@/lib/utils";

// Where each expression sits on the portrait, as a share of its width and height.
const EYES = { left: "30.816%", top: "33.691%", width: "38.628%", height: "7.812%" };
const MOUTH = { left: "38.194%", top: "45.166%", width: "23.438%", height: "10.01%" };

export function AyraFigure({ className }: { className?: string }) {
  const mode = useAyra((s) => s.mode);
  const mouth = useAyra((s) => s.mouth);
  const [blink, setBlink] = useState(false);
  const figure = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let t = 0;
    const next = (delay: number) => {
      t = window.setTimeout(() => {
        setBlink(true);
        t = window.setTimeout(() => {
          setBlink(false);
          next(Math.random() < 0.18 ? 180 : 2200 + Math.random() * 3600);
        }, 130);
      }, delay);
    };
    next(1500);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    // She leans a few pixels towards the pointer.
    const lean = (e: PointerEvent) => {
      const el = figure.current;
      if (!el || e.pointerType === "touch") return;
      el.style.setProperty("--px", `${((e.clientX / window.innerWidth - 0.5) * 9).toFixed(1)}px`);
      el.style.setProperty("--py", `${((e.clientY / window.innerHeight - 0.5) * 5).toFixed(1)}px`);
    };
    window.addEventListener("pointermove", lean, { passive: true });
    return () => window.removeEventListener("pointermove", lean);
  }, []);

  return (
    <div className={cn("ayra-frame", className)}>
      <div
        ref={figure}
        className={cn(
          "ayra-figure",
          mode === "thinking" && "ayra-think",
          mode === "speaking" && "ayra-talk",
        )}
      >
        <div className="ayra-breath">
          <img
            src={portrait.url}
            alt="AYRA, the AI CEO"
            fetchPriority="high"
            className="inset-0 size-full"
            draggable={false}
          />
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
  );
}
