import { useEffect, useRef } from "react";
import { useLocale } from "../i18n";
import { registerSpecimenHost } from "./controller";

/**
 * The hero's research specimen: the optical bench the intro lands on.
 * Comment slips → lens (repeated signals) → the gap in the wall → the brief it lights.
 * The SVG is the complete design for reduced motion, no WebGL, and the first paint;
 * when WebGL is available the live frame replaces it in place.
 */
export function LensSpecimen() {
  const { language } = useLocale();
  const c = (zh: string, en: string) => (language === "zh" ? zh : en);
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => (hostRef.current ? registerSpecimenHost(hostRef.current) : undefined), []);
  return (
    <figure className="s-research-preview gl-specimen" aria-label={c("从原文到决策的研究流程示意", "Illustrative evidence-to-decision workflow")}>
      <figcaption>
        <strong>{c("每个结论，都有来处。", "Every insight has a source.")}</strong>
        <span>{c("流程示意", "WORKFLOW PREVIEW")}</span>
      </figcaption>
      <div className="gl-specimen-stage" ref={hostRef}>
        <LensBench />
      </div>
      <div className="s-preview-stages">
        <span>{c("01 · 原始反馈", "01 · Original feedback")}</span>
        <span>{c("02 · 重复信号", "02 · Repeated signals")}</span>
        <span>{c("03 · 决策简报", "03 · Decision brief")}</span>
      </div>
    </figure>
  );
}

export function LensBench() {
  const slips = Array.from({ length: 12 }, (_, i) => i);
  return (
    <svg className="gl-bench" viewBox="0 0 640 320" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id="gl-room" cx="42%" cy="46%" r="75%">
          <stop offset="0" stopColor="#1a3226" />
          <stop offset="1" stopColor="#09130e" />
        </radialGradient>
        <linearGradient id="gl-glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".55" />
          <stop offset=".45" stopColor="#d8f06a" stopOpacity=".12" />
          <stop offset="1" stopColor="#ffffff" stopOpacity=".28" />
        </linearGradient>
        <filter id="gl-glow" x="-20%" y="-200%" width="140%" height="500%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width="640" height="320" fill="url(#gl-room)" />
      <g className="gl-bench-slips">
        {slips.map((i) => {
          const x = 84 + i * 13.5;
          const h = 56 + i * 2.2;
          return (
            <g key={i} transform={`translate(${x} ${168 - h / 2})`} opacity={0.55 + i * 0.04}>
              <path d={`M0 6 L13 0 L13 ${h - 6} L0 ${h}Z`} fill="#f4f5ee" />
              <path d={`M2 ${h * 0.44} L11 ${h * 0.4} L11 ${h * 0.52} L2 ${h * 0.56}Z`} fill="#d8f06a" />
            </g>
          );
        })}
      </g>
      <path className="gl-bench-beam-glow" d="M286 166 L588 150" stroke="#d8f06a" strokeWidth="9" strokeOpacity=".45" filter="url(#gl-glow)" />
      <path className="gl-bench-beam" d="M286 166 L588 150" stroke="#e6f79a" strokeWidth="2.2" strokeLinecap="round" />
      <g className="gl-bench-lens">
        <ellipse cx="270" cy="166" rx="24" ry="70" fill="url(#gl-glass)" />
        <ellipse cx="270" cy="166" rx="24" ry="70" fill="none" stroke="#2b4a39" strokeWidth="6" />
        <ellipse cx="270" cy="166" rx="24" ry="70" fill="none" stroke="#d8f06a" strokeOpacity=".7" strokeWidth="1.5" />
      </g>
      <g className="gl-bench-wall">
        <path d="M452 48 L478 56 L478 150 L452 150 Z" fill="#e9ebe2" />
        <path d="M452 162 L478 160 L478 276 L452 290 Z" fill="#e9ebe2" />
        <path d="M478 56 L494 52 L494 150 L478 150 Z" fill="#c9cfc4" />
        <path d="M478 160 L494 160 L494 268 L478 276 Z" fill="#c9cfc4" />
        <path d="M452 150 H478 M452 162 H478" stroke="#d8f06a" strokeWidth="2" />
        <ellipse cx="465" cy="156" rx="22" ry="12" fill="#d8f06a" opacity=".35" filter="url(#gl-glow)" />
      </g>
      <g className="gl-bench-brief" transform="translate(540 104) skewY(-6)">
        <rect width="78" height="96" rx="4" fill="#fbfbf6" />
        <rect x="9" y="10" width="26" height="8" rx="4" fill="#d8f06a" />
        <rect x="9" y="26" width="52" height="6" rx="3" fill="#142019" />
        <rect x="9" y="40" width="58" height="4" rx="2" fill="#c9cfc4" />
        <rect x="9" y="50" width="50" height="4" rx="2" fill="#c9cfc4" />
        <rect x="9" y="60" width="40" height="4" rx="2" fill="#c9cfc4" />
        <rect x="9" y="76" width="16" height="10" rx="3" fill="#e8ecfb" />
        <rect x="30" y="76" width="16" height="10" rx="3" fill="#e8ecfb" />
        <rect x="51" y="76" width="16" height="10" rx="3" fill="#e8ecfb" />
      </g>
    </svg>
  );
}
