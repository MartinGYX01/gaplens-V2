import { useEffect, useMemo, useRef, useState } from "react";
import { createCreatorInsights, createSocialInsights } from "@gaplens/core";
import { useLocale } from "./i18n";
import { exampleStudy } from "./studio-examples";
import type { EvidenceSignal } from "@gaplens/types";

/** The same source artifact is used inside citation previews and report evidence. */
export function EvidenceSpecimen({ record, index, compact = false }: { record: EvidenceSignal; index?: number; compact?: boolean }) {
  const { language, t } = useLocale();
  const tr = (en: string, zh: string) => language === "zh" ? zh : en;
  const sample = record.provenance === "sample";
  const sourceUrl = /^https?:\/\//i.test(record.source_url) ? record.source_url : "";
  return (
    <figure className={"s-record-specimen" + (compact ? " is-compact" : "")} data-evidence-id={record.id}>
      <figcaption className="s-record-meta">
        <span className="s-record-platform">{t(record.source)}</span>
        {index !== undefined && <span className="s-record-index">{String(index + 1).padStart(2, "0")}</span>}
        <span data-original>{record.author_id || tr("Unknown author", "作者未知")}</span>
        <time dateTime={record.timestamp || undefined}>{record.timestamp ? record.timestamp.slice(0, 10) : tr("Publication date unknown", "发布日期未知")}</time>
      </figcaption>
      <blockquote className="s-record-quote" data-original>{record.raw_evidence}</blockquote>
      <div className="s-record-tags">
        <span>{sample ? tr("Illustrative evidence", "虚构演示证据") : record.provenance === "manual" ? tr("Imported original", "导入原文") : tr("Source record", "来源记录")}</span>
        <span>{t(record.signal_type)}{record.review_status === "pending" ? tr(" · unreviewed", " · 待复核") : ""}</span>
        {sourceUrl && <a href={sourceUrl} target="_blank" rel="noreferrer">{sample ? tr("Product website", "产品官网") : tr("Open source", "打开来源")} ↗</a>}
      </div>
    </figure>
  );
}

/** Native disclosures keep the exact original available by keyboard, touch and print. */
export function EvidenceCitations({ records, onEvidence, limit = 3, label }: {
  records: EvidenceSignal[];
  onEvidence?: (id: string) => void;
  limit?: number;
  label?: string;
}) {
  const { language, t } = useLocale();
  const tr = (en: string, zh: string) => language === "zh" ? zh : en;
  const unique = records.filter((record, index) => records.findIndex((candidate) => candidate.id === record.id) === index);
  if (!unique.length) return null;
  const renderCitation = (record: EvidenceSignal, index: number) => (
    <details className="s-citation" key={record.id} data-evidence-id={record.id} onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
        event.stopPropagation();
      }
    }}>
      <summary title={record.raw_evidence} aria-label={tr(`Read citation ${index + 1} from ${record.source}`, `阅读第 ${index + 1} 条 ${t(record.source)} 引用`)}>
        <span className="s-citation-number">{String(index + 1).padStart(2, "0")}</span>{t(record.source)}
      </summary>
      <div className="s-citation-preview">
        <EvidenceSpecimen record={record} index={index} compact />
        {onEvidence && <button type="button" onClick={() => onEvidence(record.id)}>{tr("Inspect this evidence", "核对这条证据")} ↗</button>}
      </div>
    </details>
  );
  const visible = Math.max(1, limit);
  return (
    <div className="s-citation-list" aria-label={label || tr("Supporting evidence", "支持证据")}>
      {unique.slice(0, visible).map(renderCitation)}
      {unique.length > visible && <details className="s-citation-more"><summary>{tr(`+${unique.length - visible} originals`, `+${unique.length - visible} 条原文`)}</summary><div>{unique.slice(visible).map((record, index) => renderCitation(record, visible + index))}</div></details>}
    </div>
  );
}

function Arrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 12h16m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The one orchestrated moment on the start page: comments → the repeated request is marked → it is counted. */
export function CommentSpecimen({ onOpen }: { onOpen: () => void }) {
  const { t, localize } = useLocale();
  const ref = useRef<HTMLElement>(null);
  const [marked, setMarked] = useState(false);
  const data = useMemo(() => {
    const { signals } = exampleStudy("creator-tutorial");
    const insight = createCreatorInsights(signals);
    const top = insight.top!;
    const matches = top.pain.slice(0, 3);
    const ids = new Set(top.pain.map((s) => s.id));
    const others = signals.filter((s) => !ids.has(s.id) && s.raw_evidence.length < 70).slice(0, 2);
    const rows = [matches[0], others[0], matches[1], others[1], matches[2]].filter(Boolean).map((s) => ({
      id: s!.id,
      text: s!.raw_evidence,
      match: ids.has(s!.id),
    }));
    return { rows, count: top.pain.length, total: signals.length, title: top.title, next: top.nextTitle };
  }, []);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setMarked(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMarked(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  let match = 0;
  return localize(
    <section ref={ref} className={"s-specimen" + (marked ? " is-marked" : "")} aria-label="How GapLens reads comments">
      <div className="s-specimen-head">
        <strong>Five comments from the demo</strong>
        <span>Illustrative comments</span>
      </div>
      <ol>
        {data.rows.map((r, i) => (
          <li key={r.id} className={r.match ? "is-match" : undefined} style={{ ["--i" as string]: r.match ? match++ : 0 }}>
            <span>{String(i + 1).padStart(2, "0")}</span>
            <span>
              <q data-original>{r.text}</q>
            </span>
          </li>
        ))}
      </ol>
      <div className="s-specimen-result" aria-live="off">
        <b>
          {data.count}
          <small>/{data.total}</small>
        </b>
        <p>
          <strong>{t(data.title)}</strong>
          {t("comments in the demo ask about this. That is your next video.")}
        </p>
        <button type="button" onClick={onOpen}>
          Open the demo report <Arrow />
        </button>
      </div>
    </section>,
  );
}

/** Example card face: the strongest repeated request and how much of the sample it represents. */
export function ExampleSpecimen({ id }: { id: string }) {
  const { t } = useLocale();
  const data = useMemo(() => {
    const { signals } = exampleStudy(id);
    const top = (["subscription", "skincare", "earbuds", "community"].includes(id) ? createSocialInsights(signals) : createCreatorInsights(signals)).top;
    const quote = top?.pain.find((s) => s.raw_evidence.length < 90)?.raw_evidence || top?.pain[0]?.raw_evidence || "";
    return { quote, count: top?.pain.length || 0, total: signals.length, title: top?.title || "" };
  }, [id]);
  return (
    <>
      <p className="s-example-quote" data-original>
        {data.quote}
      </p>
      <div className="s-example-tally" style={{ ["--share" as string]: Math.round((data.count / Math.max(1, data.total)) * 100) + "%" }}>
        <b>{data.count}</b>
        <span>
          / {data.total} · {t(data.title)}
        </span>
        <i aria-hidden="true" />
      </div>
    </>
  );
}
