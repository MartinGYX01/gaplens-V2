import { useEffect, useRef, useState } from "react";
import { useLocale } from "./i18n";
import { markArrival } from "./motion/workspace";

export interface ReportSection {
  id: string;
  label: string;
}
const chapters = [
  { id: "study-overview", label: "Overview" },
  { id: "study-originals", label: "Evidence" },
  { id: "study-decision", label: "Next steps" },
] as const;
const allChapters = [
  chapters[0],
  { id: "study-findings", label: "Themes in this sample" },
  chapters[1],
  { id: "study-references", label: "Reference videos" },
  chapters[2],
] as const;

/** Temporarily reveal report disclosures for printing; restore the reader's state afterward. */
export function useReportPrint(containerId: string) {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const restore = () => {
      opened.forEach(details => { if (details.isConnected) details.open = false; });
      opened = [];
    };
    const prepare = () => {
      const report = document.getElementById(containerId);
      if (!report) return;
      // A second beforeprint event must not discard the original closed-state snapshot.
      for (const details of report.querySelectorAll<HTMLDetailsElement>("details:not([open])")) {
        if (details.closest(".s-report-rail, .s-citation, .s-citation-more")) continue;
        opened.push(details);
        details.open = true;
      }
    };
    window.addEventListener("beforeprint", prepare);
    window.addEventListener("afterprint", restore);
    return () => {
      window.removeEventListener("beforeprint", prepare);
      window.removeEventListener("afterprint", restore);
      restore();
    };
  }, [containerId]);
}

/** A reading aid, never a gate: every section can be opened immediately. */
export function ReportOutline({ studyId, sections, containerId = "study" }: {
  studyId: string;
  sections?: readonly ReportSection[];
  containerId?: string;
}) {
  const { t } = useLocale();
  const primary = sections || chapters;
  const outline = sections || allChapters;
  const firstId = primary[0]?.id || "";
  const [active, setActive] = useState(firstId);
  const [currentSection, setCurrentSection] = useState(firstId);
  const [progress, setProgress] = useState(0);
  const navRef = useRef<HTMLElement>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDetailsElement>(null);
  const sectionKey = outline.map(section => section.id).join("|");
  useReportPrint(containerId);

  useEffect(() => {
    const nav = navRef.current;
    const link = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && link && nav.scrollWidth > nav.clientWidth) {
      nav.scrollTo?.({
        left: link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2,
        behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
    }
  }, [active]);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const report = document.getElementById(containerId);
      const header = document.querySelector(".s-header")?.getBoundingClientRect().bottom || 0;
      const rail = railRef.current?.getBoundingClientRect().height || 56;
      const threshold = Math.max(0, header) + rail + 36;
      let current = firstId;
      let chapter = firstId;
      for (const section of outline) {
        const node = document.getElementById(section.id);
        if (node && node.getBoundingClientRect().top <= threshold) {
          current = section.id;
          if (primary.some(item => item.id === section.id)) chapter = section.id;
        }
      }
      setCurrentSection(current);
      setActive(chapter);
      const first = document.getElementById(firstId)?.getBoundingClientRect();
      if (report && first) {
        const bottom = report.getBoundingClientRect().bottom;
        const available = Math.max(1, window.innerHeight - threshold);
        const distance = bottom - first.top - available;
        setProgress(distance > 0 ? Math.round(Math.max(0, Math.min(1, (threshold - first.top) / distance)) * 100) : 100);
      }
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    setActive(firstId);
    setCurrentSection(firstId);
    setProgress(0);
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Expanded evidence and late report content can change the scroll geometry.
    document.getElementById(containerId)?.addEventListener("toggle", schedule, true);
    const report = document.getElementById(containerId);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(schedule);
    if (report) observer?.observe(report);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      report?.removeEventListener("toggle", schedule, true);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [studyId, containerId, sectionKey]);

  useEffect(() => {
    const dismiss = (event: MouseEvent) => {
      if (jumpRef.current?.open && !jumpRef.current.contains(event.target as Node)) jumpRef.current.open = false;
    };
    document.addEventListener("click", dismiss);
    return () => document.removeEventListener("click", dismiss);
  }, []);

  const visit = (id: string) => {
    if (jumpRef.current) jumpRef.current.open = false;
    setCurrentSection(id);
    if (primary.some(section => section.id === id)) setActive(id);
    requestAnimationFrame(() => document.getElementById(id)?.focus({ preventScroll: true }));
    markArrival(id);
  };

  return (
    <div ref={railRef} className="s-report-rail">
      <div className="s-report-rail-layout">
        <nav ref={navRef} className="s-report-nav" aria-label={t("Study sections")}>
          {primary.map(({ id, label }, index) => (
            <a href={"#" + id} key={id} aria-current={active === id ? "location" : undefined} onClick={() => visit(id)}>
              <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              {t(label)}
            </a>
          ))}
        </nav>
        {!sections && (
          <details ref={jumpRef} className="s-report-jump" onKeyDown={event => {
            if (event.key === "Escape" && jumpRef.current?.open) {
              jumpRef.current.open = false;
              jumpRef.current.querySelector("summary")?.focus();
            }
          }}>
            <summary>{t("All sections")}</summary>
            <div role="navigation" aria-label={t("Detailed report outline")}>
              {outline.map(({ id, label }, index) => (
                <a key={id} href={"#" + id} aria-current={currentSection === id ? "location" : undefined} onClick={() => visit(id)}>
                  <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
                  {t(label)}
                </a>
              ))}
            </div>
          </details>
        )}
      </div>
      <div className="s-report-progress" role="progressbar" aria-label={t("Report reading progress")} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <span style={{ transform: `scaleX(${progress / 100})` }} />
      </div>
    </div>
  );
}
