import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLocale } from "../i18n";
import { introStore, registerFilmStage, skipIntro } from "./controller";

/** Full-viewport film layer. Mounted only while the film plays; never blocks input for long. */
export function LensIntro() {
  const state = useSyncExternalStore(introStore.subscribe, introStore.get, introStore.get);
  if ((state.mode !== "film" && state.mode !== "light") || state.phase === "done") return null;
  return <FilmLayer variant={state.mode} />;
}

function FilmLayer({ variant }: { variant: "film" | "light" }) {
  const { language } = useLocale();
  const c = (zh: string, en: string) => (language === "zh" ? zh : en);
  const stageRef = useRef<HTMLDivElement>(null);
  useEffect(() => (stageRef.current ? registerFilmStage(stageRef.current) : undefined), []);
  return (
    <div className="gl-intro" data-variant={variant} role="presentation" onPointerDown={skipIntro}>
      <div className="gl-intro-stage" ref={stageRef} aria-hidden="true" />
      {/* The wordmark forms around the slit of light: the gap in "gap|lens". */}
      <p className="gl-intro-title" aria-hidden="true">
        <span className="gl-t-gap">gap</span>
        <i />
        <span className="gl-t-lens">lens<b>.</b></span>
      </p>
      <p className="gl-intro-note" aria-hidden="true">
        {c("示意动画 · 画面中没有真实评论或数据", "Illustrative sequence · no real comments or data")}
      </p>
      <button type="button" className="gl-intro-skip" onClick={skipIntro}>
        <span>{c("跳过开场", "Skip intro")}</span>
        <kbd>Esc</kbd>
        <i aria-hidden="true" />
      </button>
    </div>
  );
}
