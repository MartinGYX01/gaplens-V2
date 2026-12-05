import { PdfExportButton } from './PdfExportButton';
import { comparisonBrief, jointComparisonBrief } from './pdf-brief';
import { JointComparisonPanel } from './JointComparison';
import { readJointAnalysis, readJointComparison } from './joint-storage';
import { readCreatorWorkflow } from './creator-workflow-storage';
import type { JointRoute } from './joint-client';
import { useEffect, useRef, useState } from "react";
import { useReportPrint } from "./ReportOutline";
import { readApi } from "./api-json";
import {
  compareVideos,
  findSimilarVideos,
  identifyFeedbackLink,
  isSocialStudy,
  safeSourceUrl,
  summarizeVideo,
  videoSearchLinks,
  type VideoStudyInput,
  canonicalVideoUrl,
} from "@gaplens/core";
import {
  parseFeedbackUpload,
  recordsToSignals,
  uploadedFeedbackRecords,
  type FeedbackUploadRow,
} from "@gaplens/adapters";
import type { SocialStudy } from "@gaplens/types";
import { FeedbackUploadFields } from "./FeedbackUploadFields";
import { ReferenceVideos } from "./CompetitionKit";
import { creatorMarkdown } from "./creator-export";
import { useLocale } from "./i18n";
import { exampleStudy } from "./studio-examples";
import { EvidenceCitations, EvidenceSpecimen } from "./CommentSpecimen";

type Draft = {
  selected: string;
  url: string;
  name: string;
  raw: string;
  rows: FeedbackUploadRow[];
  reading: boolean;
  loading: boolean;
  context?: SocialStudy;
};
const empty = (): Draft => ({
  selected: "",
  url: "",
  name: "",
  raw: "",
  rows: [],
  reading: false,
  loading: false,
});
const normalize = (value: string) =>
  /^https?:\/\//i.test(value.trim()) ? value.trim() : "https://" + value.trim();
function originalLink(input: VideoStudyInput) {
  return input.sample ? null : safeSourceUrl(input.post.url) ? input.post.url : null;
}

function DraftFields({
  side,
  draft,
  studies,
  onPatch,
}: {
  side: "A" | "B";
  draft: Draft;
  studies: VideoStudyInput[];
  onPatch: (p: Partial<Draft>) => void;
}) {
  const { localize, t } = useLocale();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const run = useRef(0);
  const abort = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      run.current++;
      abort.current?.abort();
    },
    [],
  );
  const selected = studies.find((s) => s.id === draft.selected);
  async function context() {
    const url = normalize(draft.url);
    if (!safeSourceUrl(url) || identifyFeedbackLink(url).source === "Other") {
      setMessage("Paste a supported social post or video link, including its platform domain.");
      return;
    }
    const ticket = ++run.current;
    abort.current?.abort();
    abort.current = new AbortController();
    setLoading(true);
    onPatch({ loading: true });
    setMessage("");
    try {
      const r = await fetch("/api/social/research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: abort.current.signal,
        body: JSON.stringify({ url }),
      });
      const b = await readApi(r);
      if (!r.ok || !isSocialStudy(b)) throw Error(b.error || "The source could not be opened.");
      if (ticket !== run.current) return;
      onPatch({ context: b, name: draft.name || b.post.title });
      // When no comments came back, say why (YouTube's own reason, a live stream, a blocked
      // server…) instead of a generic "checked" message.
      const why = b.access === "collected" ? "" : (b.notices || []).find((n) => !/^Experimental public-web/.test(n)) || b.coverage || "";
      setMessage(
        b.records.length
          ? "Source details and available comments loaded."
          : (why ? why + " " : "") + "Add comments below to analyze the audience.",
      );
    } catch (e) {
      if (ticket === run.current && !(e instanceof Error && e.name === "AbortError"))
        setMessage(e instanceof Error ? e.message : "The source could not be opened.");
    } finally {
      if (ticket === run.current) {
        setLoading(false);
        onPatch({ loading: false });
      }
    }
  }
  function reset(p: Partial<Draft>) {
    run.current++;
    abort.current?.abort();
    setLoading(false);
    setMessage("");
    onPatch({ ...p, loading: false });
  }
  return localize(
    <section
      className="v-draft"
      id={side === "A" ? "comparison-start" : undefined}
      tabIndex={-1}
      aria-label={"Video " + side}
    >
      <div className="v-draft-heading">
        <span>{side}</span>
        <h3>{side === "A" ? "Your starting video" : "The comparison video"}</h3>
      </div>
      <label>
        Use a saved study
        <select
          aria-label={"Saved video " + side}
          value={draft.selected}
          onChange={(e) => reset({ ...empty(), selected: e.target.value })}
        >
          <option value="">Add a new link</option>
          {studies.map((s) => (
            <option key={s.id} value={s.id} data-original>
              {s.sample ? t(s.name) : s.name}
              {s.sample ? " · " + t("Illustrative demo") : ""}
            </option>
          ))}
        </select>
      </label>
      {selected ? (
        <div className="v-saved-source">
          <p data-original>{selected.sample ? t(selected.name) : selected.name}</p>
          <small>
            {selected.sample ? "Illustrative comments" : "Saved source comments"} · {selected.signals.length}
          </small>
          {originalLink(selected) && (
            <a href={originalLink(selected)!} target="_blank" rel="noreferrer">
              Open source ↗
            </a>
          )}
        </div>
      ) : (
        <>
          <label>
            Post or video URL
            <input
              aria-label={"Video " + side + " URL"}
              value={draft.url}
              inputMode="url"
              placeholder="https://www.youtube.com/watch?v=…"
              onChange={(e) => reset({ url: e.target.value, context: undefined, name: "" })}
            />
          </label>
          <div className="v-source-context">
            <button type="button" onClick={() => void context()} disabled={loading || draft.loading || !draft.url.trim()}>
              {loading || draft.loading ? "Fetching comments…" : "Fetch comments"} ↗
            </button>
            <small>Comments are also fetched when you generate the comparison.</small>
          </div>
          <label>
            Video title or topic
            <input
              value={draft.name}
              onChange={(e) => onPatch({ name: e.target.value })}
              maxLength={160}
              placeholder="e.g. a beginner recipe tutorial"
            />
          </label>
        </>
      )}
      {!selected?.sample && (
        <details className="v-add-comments" open={!selected}>
          <summary>
            {selected ? "Add more comments" : "Add comments for this video"}
          </summary>
          <label>
            Paste original comments
            <textarea
              aria-label={"Comments for video " + side}
              value={draft.raw}
              rows={4}
              maxLength={200000}
              placeholder={"One original comment\n---\nAnother original comment"}
              onChange={(e) => onPatch({ raw: e.target.value })}
            />
          </label>
          <p>Separate comments with a line containing ---.</p>
          <details>
            <summary>Upload TXT / CSV instead</summary>
            <FeedbackUploadFields
              key={draft.selected}
              onRecordsChange={(rows) => onPatch({ rows })}
              onReadingChange={(reading) => onPatch({ reading })}
            />
          </details>
        </details>
      )}
      {message && (
        <p className="v-inline-message" role="status">
          {t(message)}
        </p>
      )}
    </section>,
  );
}

export function ProblemTree({
  input,
  showActions = true,
}: {
  input: VideoStudyInput;
  showActions?: boolean;
}) {
  const { localize } = useLocale();
  const summary = summarizeVideo(input);
  return localize(
    <div className="v-problem-tree">
      {summary.problems.length ? (
        summary.problems.map((p, i) => (
          <details key={p.id} open={i === 0}>
            <summary
              style={{
                ["--share" as string]:
                  Math.round((p.evidence.length / Math.max(1, summary.audience.length)) * 100) + "%",
              }}
            >
              <span>{p.title}</span>
              <small>{p.evidence.length} supporting comments</small>
            </summary>
            <ul>
              {p.children.map((child) => (
                <li key={child.id}>
                  <h4>{child.title}</h4>
                  {child.evidence[0] && <EvidenceSpecimen record={child.evidence[0]} compact />}
                  <EvidenceCitations records={child.evidence} />
                </li>
              ))}
            </ul>
            {showActions && (
              <div className="v-test">
                <strong>Suggested next step</strong>
                <p>{p.action}</p>
                <small>{p.test}</small>
              </div>
            )}
          </details>
        ))
      ) : (
        <p className="v-empty">
          No specific friction pattern was identified in these comments. Read the originals before drawing a
          conclusion.
        </p>
      )}
    </div>,
  );
}

export function CommentSynopsis({
  input,
  onFilter,
}: {
  input: VideoStudyInput;
  onFilter?: (view: "all" | "questions" | "requests" | "friction") => void;
}) {
  const { localize, t, language } = useLocale();
  const summary = summarizeVideo(input);
  return localize(
    <section className="v-synopsis" aria-label="Automatic comment summary">
      <p className="s-kicker">Automatic comment brief</p>
      <h3>The whole sample, at a glance.</h3>
      <div className="v-synopsis-metrics">
        {(
          [
            ["Audience comments", summary.audience.length, "all"],
            ["Viewer questions", summary.insight.behaviors.questions.length, "questions"],
            ["Content requests", summary.insight.behaviors.requests.length, "requests"],
            ["Video friction", summary.insight.pain.length, "friction"],
          ] as const
        ).map(([label, n, view]) =>
          onFilter ? (
            <button
              type="button"
              key={label}
              aria-label={
                language === "zh"
                  ? t(label) + "：" + n + "，查看相关评论"
                  : label + ": " + n + ". View matching comments"
              }
              onClick={() => onFilter(view)}
              style={{
                ["--share" as string]: Math.round((n / Math.max(1, summary.audience.length)) * 100) + "%",
              }}
            >
              <strong>{n}</strong>
              <span>
                {label} <small aria-hidden="true">↗</small>
              </span>
            </button>
          ) : (
            <div
              key={label}
              style={{
                ["--share" as string]: Math.round((n / Math.max(1, summary.audience.length)) * 100) + "%",
              }}
            >
              <strong>{n}</strong>
              <span>{label}</span>
            </div>
          ),
        )}
      </div>
      <p>
        {summary.audience.length} {t("audience comments reviewed.")}{" "}
        {t("Counts reflect expressed feedback, not measured video performance.")}
      </p>
      {"triage" in summary.insight && summary.insight.triage ? (
        <p className="v-sorted-by" data-ai="true">
          {t("Sorted by AI")} · {summary.insight.triage.model} · {summary.insight.triage.reviewed}{" "}
          {t("comments read for questions, requests and problems.")}
        </p>
      ) : (
        !input.sample && (
          <p className="v-sorted-by">
            {t("Keyword sorting. Connect an AI model and generate the AI report to sort every comment by question, request and problem.")}
          </p>
        )
      )}
      <details className="v-summary-method">
        <summary>How to read these numbers</summary>
        <p>
          Positive and friction counts may overlap in mixed comments. Creator statements are excluded. Text
          matches are a research draft, not a complete sentiment model.
        </p>
      </details>
      {summary.positive.length > 0 && (
        <details>
          <summary>
            What people appreciate <span>{summary.positive.length}</span>
          </summary>
          {summary.positive[0] && <EvidenceSpecimen record={summary.positive[0]} compact />}
          <EvidenceCitations records={summary.positive} />
        </details>
      )}
      {summary.insight.behaviors.other.length > 0 && (
        <details>
          <summary>
            Other comments to review <span>{summary.insight.behaviors.other.length}</span>
          </summary>
          <EvidenceCitations records={summary.insight.behaviors.other.map(({ record }) => record)} />
        </details>
      )}
    </section>,
  );
}

export function NextVideoBriefs({ input }: { input: VideoStudyInput }) {
  const { localize } = useLocale();
  const summary = summarizeVideo(input);
  return localize(
    <section className="v-next-briefs">
      <p className="s-kicker">Your next video</p>
      <h3>Turn a request into a concrete brief.</h3>
      <p>
        Check whether the existing video already answers the question. These are proposed edits or follow-ups,
        not predictions of views or retention.
      </p>
      <div className="r-insight-grid v-brief-grid">
      {summary.insight.clusters.slice(0, 3).map((c, i) => (
        <details key={c.id} open={i === 0}>
          <summary>
            <span>{c.nextTitle}</span>
            <small>{c.pain.length} supporting comments</small>
          </summary>
          <p className="s-kicker">The viewer request</p>
          {c.pain[0] && <EvidenceSpecimen record={c.pain[0]} compact />}
          <EvidenceCitations records={c.pain} />
          <h4>Suggested opening · first 10 seconds</h4>
          <p>{c.hook}</p>
          <h4>Three-part outline</h4>
          <ol>
            {c.outline.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <p className="s-kicker">How to check it</p>
          <p>{c.test}</p>
        </details>
      ))}
      </div>
    </section>,
  );
}

export function VideoComparison({
  studies,
  active,
  onSave,
  jointRoute = null,
}: {
  studies: VideoStudyInput[];
  active: string;
  onSave: (input: VideoStudyInput[]) => VideoStudyInput[];
  jointRoute?: JointRoute;
}) {
  const { localize, t, language } = useLocale();
  useReportPrint("comparison-report");
  const tr = (en: string, zh: string) => language === "zh" ? zh : en;
  const [left, setLeft] = useState<Draft>(() => ({
    ...empty(),
    selected: studies.some((s) => s.id === active) ? active : "",
  }));
  const [right, setRight] = useState<Draft>(()=>{try{const ids=JSON.parse(localStorage.getItem("gaplens:creator-comparison:v1")||"null");return {...empty(),selected:Array.isArray(ids)&&studies.some(s=>s.id===ids[1])?ids[1]:""};}catch{return empty();}});
  const [comparing,setComparing]=useState(false);
  const comparisonRun=useRef(0),comparisonAbort=useRef<AbortController|null>(null);
  useEffect(()=>()=>{comparisonRun.current++;comparisonAbort.current?.abort();},[]);
  const [result, setResult] = useState<ReturnType<typeof compareVideos> | null>(() => {
    try {
      if (new URL(location.href).searchParams.get("compare") === "demo") {
        const a = exampleStudy("creator-tutorial"),
          b = exampleStudy("recipe-short");
        return compareVideos(
          {
            id: a.product.id,
            name: a.product.name,
            post: a.study.post,
            signals: a.signals,
            sample: true,
            coverage: a.study.coverage,
          },
          {
            id: b.product.id,
            name: b.product.name,
            post: b.study.post,
            signals: b.signals,
            sample: true,
            coverage: b.study.coverage,
          },
        );
      }
      const ids = JSON.parse(localStorage.getItem("gaplens:creator-comparison:v1") || "null");
      if (!Array.isArray(ids) || ids.length !== 2) return null;
      const a = studies.find((s) => s.id === ids[0]),
        b = studies.find((s) => s.id === ids[1]);
      return a && b && summarizeVideo(a).audience.length && summarizeVideo(b).audience.length ? compareVideos(a, b) : null;
    } catch {
      return null;
    }
  });
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<ReturnType<typeof findSimilarVideos>>([]);
  const [searched, setSearched] = useState(false);
  function resolve(draft: Draft, side: string): VideoStudyInput {
    const saved = studies.find((s) => s.id === draft.selected);
    if (draft.selected && !saved)
      throw Error("The saved study is no longer available. Select another source.");
    if (saved?.sample) return saved;
    const url = saved?.post.url || normalize(draft.url);
    if (!safeSourceUrl(url) || identifyFeedbackLink(url).source === "Other")
      throw Error("Paste a supported social post or video link, including its platform domain.");
    const id = saved?.id || "comparison-" + side;
    const rows = [...draft.rows, ...(draft.raw.trim() ? parseFeedbackUpload("comments.txt", draft.raw) : [])];
    if (rows.length > 500) throw Error("Add between 1 and 500 comments.");
    const source = identifyFeedbackLink(url).source;
    const context = draft.context;
    const post = context?.post ||
      saved?.post || {
        platform: source,
        url,
        title: draft.name.trim() || source + " study",
        creator: "",
        description: "",
      };
    const imported = uploadedFeedbackRecords(rows, url).flatMap((r) =>
      recordsToSignals(identifyFeedbackLink(r.url).source, [r], id, "manual"),
    );
    const collected = context?.records.length
      ? recordsToSignals(source, context.records, id, "connector")
      : [];
    const all = [...(saved?.signals || []), ...collected, ...imported];
    const seen = new Set<string>();
    const signals = all.filter((s) => {
      const k = s.source + "\n" + s.source_url + "\n" + (s.author_id || "") + "\n" + s.raw_evidence.trim();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return {
      id,
      name: draft.name.trim() || saved?.name || post.title,
      post: { ...post, title: draft.name.trim() || post.title },
      signals,
      sample: false,
      coverage:
        context?.coverage ||
        saved?.coverage ||
        "User-provided comments; post contents have not been independently verified.",
    };
  }
  async function compare() {
    const ticket=++comparisonRun.current;
    comparisonAbort.current?.abort();const abort=new AbortController();comparisonAbort.current=abort;
    setComparing(true);setError("");
    try {
      // Validate both URLs and distinct identities before requesting either source.
      compareVideos(resolve(left,"a"),resolve(right,"b"));
      async function collect(draft:Draft,side:"a"|"b"){
        let study=resolve(draft,side);
        if(summarizeVideo(study).audience.length)return study;
        const patch=side==="a"?setLeft:setRight;patch(d=>({...d,loading:true}));
        try{
          const response=await fetch("/api/social/research",{method:"POST",headers:{"Content-Type":"application/json"},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(40000)]),body:JSON.stringify({url:study.post.url})});
          const result=await readApi(response);
          if(!response.ok||!isSocialStudy(result))throw Error(result.error||"The source could not be opened.");
          if(ticket!==comparisonRun.current)throw new DOMException("Cancelled","AbortError");
          study=resolve({...draft,context:result},side);
          if(!summarizeVideo(study).audience.length)throw Error((result.notices?.[0]||"No audience comments were retrieved.")+" Retry this source or add its comments before comparing.");
          patch(d=>({...d,context:result,name:d.name||result.post.title}));return study;
        }catch(error){if(error instanceof Error&&error.name==='AbortError')throw error;throw Error(`Video ${side.toUpperCase()}: `+(error instanceof Error?error.message:"Comment collection failed."));}
        finally{if(ticket===comparisonRun.current)patch(d=>({...d,loading:false}));}
      }
      // Bound public-reader traffic and retain the first success if the other side needs a retry.
      const a=await collect(left,"a"),b=await collect(right,"b");
      if(ticket!==comparisonRun.current)return;
      compareVideos(a, b);
      if (!summarizeVideo(a).audience.length || !summarizeVideo(b).audience.length)
        throw Error("Both videos need audience comments before generating a comparison.");
      const saved = onSave([a, b]);
      setResult(compareVideos(saved[0]!, saved[1]!));
      try {
        localStorage.setItem("gaplens:creator-comparison:v1", JSON.stringify(saved.map((s) => s.id)));
      } catch {}
      setError("");
      requestAnimationFrame(() =>
        document
          .getElementById("comparison-report")
          ?.scrollIntoView?.({
            block: "start",
            behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          }),
      );
    } catch (e) {
      if(ticket===comparisonRun.current && !(e instanceof Error&&e.name==='AbortError'))setError(e instanceof Error ? e.message : "Check the two sources and comments.");
    } finally {if(ticket===comparisonRun.current)setComparing(false);}
  }
  function patchDraft(side:"a"|"b",patch:Partial<Draft>){
    comparisonRun.current++;comparisonAbort.current?.abort();setComparing(false);
    setLeft(d=>({...d,loading:false}));setRight(d=>({...d,loading:false}));
    (side==="a"?setLeft:setRight)(d=>({...d,...patch}));setResult(null);setError("");
    if(side==="a")setSearched(false);
  }
  function find() {
    try {
      const target = resolve(left, "a");
      const q = query.trim() || target.post.title || target.name;
      setQuery(q);
      setSuggestions(findSimilarVideos(target, studies));
      setSearched(true);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Choose a starting video.");
    }
  }
  function demo() {
    const a = exampleStudy("creator-tutorial"),
      b = exampleStudy("recipe-short");
    const convert = (d: typeof a): VideoStudyInput => ({
      id: d.product.id,
      name: d.product.name,
      post: d.study.post,
      signals: d.signals,
      sample: true,
      coverage: d.study.coverage,
    });
    setResult(compareVideos(convert(a), convert(b)));
    const route = new URL(location.href);
    route.searchParams.delete("demo");
    route.searchParams.delete("example");
    route.searchParams.set("compare", "demo");
    history.replaceState(null, "", route.pathname + route.search);
    setError("");
    requestAnimationFrame(() =>
      document.getElementById("comparison-report")?.scrollIntoView?.({ block: "start" }),
    );
  }
  function exportReport() {
    if (!result) return;
    const lines = [
      "# GapLens — " + t("Two-video comparison"),
      result.left.input.name + " / " + result.right.input.name,
      result.left.input.sample || result.right.input.sample
        ? t("Contains illustrative comments. These are not market findings.")
        : t("Source-backed research draft"),
      t("Comments describe audience experience; video visuals and audio were not analyzed."),
      "\n## " + t("Sources"),
      ...[result.left, result.right].flatMap((s) => [
        s.input.name,
        s.input.sample ? t("Illustrative demo — no real source post") : s.input.post.url,
        t(s.input.coverage),
      ]),
      "\n## " + t("Reported problems"),
      ...result.rows.flatMap((r) => [
        "### " + t(r.title),
        "A: " +
          r.left.length +
          " / " +
          result.left.audience.length +
          " · B: " +
          r.right.length +
          " / " +
          result.right.audience.length,
        t(r.action),
        ...r.left.map(
          (s) =>
            "> A: " +
            s.raw_evidence +
            "\n" +
            (result.left.input.sample ? t("Illustrative comment") : s.source_url),
        ),
        ...r.right.map(
          (s) =>
            "> B: " +
            s.raw_evidence +
            "\n" +
            (result.right.input.sample ? t("Illustrative comment") : s.source_url),
        ),
      ]),
      "\n## " + t("All original comments"),
      ...[result.left, result.right].flatMap((s) =>
        s.signals.map(
          (r) =>
            "### " +
            s.input.name +
            "\n" +
            r.raw_evidence +
            "\n" +
            (s.input.sample ? t("Illustrative comment") : r.source_url),
        ),
      ),
    ];
    const url = URL.createObjectURL(
      new Blob(
        [
          lines.join("\n\n") +
            "\n\n" +
            creatorMarkdown(result.left.input, t) +
            "\n\n" +
            creatorMarkdown(result.right.input, t),
        ],
        { type: "text/markdown;charset=utf-8" },
      ),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "GapLens-comparison-" + language + ".md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return localize(
    <section className="v-comparison" aria-label="Compare two videos">
      <div className="v-intro">
        <div>
          <p className="s-kicker">Two sources, one report</p>
          <h2>What could be better?</h2>
          <p>
            Compare audience questions and reported video issues. Find the next explanation or follow-up to
            make.
          </p>
        </div>
        <button type="button" className="s-secondary" onClick={demo}>
          Try a comparison demo ↗
        </button>
      </div>
      <div className="v-drafts">
        <DraftFields
          side="A"
          draft={left}
          studies={studies}
          onPatch={patch=>patchDraft("a",patch)}
        />
        <DraftFields
          side="B"
          draft={right}
          studies={studies}
          onPatch={patch=>patchDraft("b",patch)}
        />
      </div>
      <section className="v-discover">
        <div>
          <h3>Find a similar video</h3>
          <p>Match titles and topics in your saved studies, or open a browser search.</p>
        </div>
        <div>
          <label>
            <span className="sr-only">Similar video search topic</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={180}
              placeholder="Use the starting video title, or enter a topic"
            />
          </label>
          <button type="button" onClick={find} disabled={left.loading || left.reading}>
            Find similar videos ↗
          </button>
        </div>
        {searched && (
          <div className="v-suggestions">
            {suggestions.map((s) => (
              <article key={s.candidate.id}>
                <div>
                  <strong data-original>{s.candidate.name}</strong>
                  <small>
                    Shared title/topic terms: <span data-original>{s.shared.slice(0, 5).join(", ")}</span>
                  </small>
                </div>
                <button type="button" onClick={() => setRight({ ...empty(), selected: s.candidate.id })}>
                  Use as video B
                </button>
                {originalLink(s.candidate) && (
                  <a href={originalLink(s.candidate)!} target="_blank" rel="noreferrer">
                    Open source ↗
                  </a>
                )}
              </article>
            ))}
            {!suggestions.length && (
              <p>
                No close topic match in your saved studies yet. Try the search links, then paste a result into
                video B.
              </p>
            )}
            <div className="v-search-links">
              {videoSearchLinks(query).map((link) => (
                <a key={link.name} href={link.url} target="_blank" rel="noreferrer">
                  {link.name} ↗
                </a>
              ))}
            </div>
            <small>
              Search links open external results; GapLens has not collected those videos or their comments.
            </small>
          </div>
        )}
      </section>
      <div className="v-generate">
        <button
          type="button"
          className="s-primary"
          disabled={comparing || left.reading || right.reading || left.loading || right.loading}
          onClick={()=>void compare()}
        >
          {comparing ? "Fetching both videos…" : "Generate comparison report ↗"}
        </button>
        <small>Based on provided comments. Video visuals and audio are not analyzed.</small>
      </div>
      {error && (
        <p role="alert" className="s-error">
          {t(error)}
        </p>
      )}
      {result && (
        <section id="comparison-report" className="v-report" aria-label="Comparison report">
          <div className="v-report-heading">
            <div>
              <p className="s-kicker">
                {result.left.input.sample || result.right.input.sample
                  ? "ILLUSTRATIVE COMPARISON"
                  : "COMMENT-BASED COMPARISON"}
              </p>
              <h2>One comparison. Clear next steps.</h2>
            </div>
            <PdfExportButton brief={()=>{const wf=readCreatorWorkflow().state.transcripts,l=result.left.input,r=result.right.input,a=readJointAnalysis(l,wf[canonicalVideoUrl(l.post.url)],language).analysis,b=readJointAnalysis(r,wf[canonicalVideoUrl(r.post.url)],language).analysis,c=a&&b?readJointComparison(a,b,language):null;return a&&b&&c?jointComparisonBrief(l,r,a,b,c):comparisonBrief(l,r,language,t);}}/>
            <button type="button" onClick={exportReport}>
              Export comparison ↗
            </button>
          </div>
          <dl className="r-kpi-strip" aria-label={tr("Comparison briefing metrics", "对比简报指标")}>
            <div>
              <dt>{tr("Video A audience", "视频 A 观众样本")}</dt>
              <dd>{result.left.audience.length}</dd>
              <small>{tr("Comments in this sample", "当前样本中的评论")}</small>
            </div>
            <div>
              <dt>{tr("Video B audience", "视频 B 观众样本")}</dt>
              <dd>{result.right.audience.length}</dd>
              <small>{tr("Comments in this sample", "当前样本中的评论")}</small>
            </div>
            <div>
              <dt>{tr("Shared request themes", "共同请求主题")}</dt>
              <dd>{result.rows.filter((row) => row.left.length && row.right.length).length}</dd>
              <small>{tr("Present in both samples", "两个样本中均有表达")}</small>
            </div>
            <div>
              <dt>{tr("Themes to investigate", "待研究主题")}</dt>
              <dd>{result.rows.length}</dd>
              <small>{tr("Across the two samples", "涵盖两个样本")}</small>
            </div>
          </dl>
          <JointComparisonPanel left={result.left.input} right={result.right.input} route={jointRoute} />
          <nav className="r-local-outline" aria-label={tr("Comparison sections", "对比报告章节")}>
            <a href="#comparison-sources">{tr("Sources", "来源")}</a>
            <a href="#comparison-matrix">{tr("Request matrix", "请求对照")}</a>
            <a href="#comparison-details">{tr("Evidence & next steps", "证据与下一步")}</a>
          </nav>
          {result.mixed && (
            <p className="s-access-note">
              This comparison mixes illustrative and source comments. Keep their conclusions separate; they
              are not comparable market evidence.
            </p>
          )}
          {result.missing && (
            <p className="s-access-note">
              One source has no audience comments. Its problems remain unknown; a zero count does not mean the
              video is better.
            </p>
          )}
          <div className="v-source-pair" id="comparison-sources">
            {[result.left, result.right].map((s, i) => (
              <article key={s.input.id}>
                <span>
                  {i === 0 ? "A" : "B"} · {s.input.sample ? "Illustrative demo" : "Source comments"}
                </span>
                <h3 data-original>{s.input.sample ? t(s.input.name) : s.input.name}</h3>
                <p>
                  {s.audience.length} audience comments · {s.positive.length} positive mentions ·{" "}
                  {s.insight.pain.length} friction expressions
                </p>
                {originalLink(s.input) && (
                  <a href={originalLink(s.input)!} target="_blank" rel="noreferrer">
                    Open video / post ↗
                  </a>
                )}
                <small>{s.input.coverage}</small>
              </article>
            ))}
          </div>
          <div className="v-matrix-wrap" id="comparison-matrix" role="region" tabIndex={0} aria-label={tr("Audience request comparison table", "观众请求对照表")}>
            <table className="v-matrix">
              <caption>Audience requests & reported video issues</caption>
              <thead>
                <tr>
                  <th scope="col">Topic</th>
                  <th scope="col">Video A <small data-original>{result.left.input.sample ? t(result.left.input.name) : result.left.input.name}</small></th>
                  <th scope="col">Video B <small data-original>{result.right.input.sample ? t(result.right.input.name) : result.right.input.name}</small></th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.title}
                      <small>{r.left.length && r.right.length
                        ? tr("Seen in both samples", "两个样本均出现")
                        : tr("Seen in one sample", "在一个样本中出现")}</small>
                    </th>
                    {[
                      { records: r.left, total: result.left.audience.length, side: "A" },
                      { records: r.right, total: result.right.audience.length, side: "B" },
                    ].map(({ records, total, side }) => (
                      <td key={side} className="v-matrix-evidence">
                        {total > 0 ? (
                          <>
                            <strong className="r-metric-value">{records.length}<span> / {total}</span></strong>
                            <small>{Math.round(records.length / total * 100)}% {tr("of this sample", "占当前样本")}</small>
                            <div className="r-share-track" aria-hidden="true"><span style={{ width: `${records.length / total * 100}%` }} /></div>
                          </>
                        ) : <strong>{tr("Unknown · no audience sample", "未知 · 暂无观众样本")}</strong>}
                        {records.length > 0 ? <EvidenceCitations records={records} limit={2} /> : (
                          <p>{total > 0
                            ? tr("No matching request in this sample.", "当前样本未识别到同类请求。")
                            : tr("Add comments to evaluate this topic.", "添加评论后才能核对该主题。")}</p>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!result.rows.length && (
              <p>
                No specific friction pattern was identified in these comments. Read the originals before
                drawing a conclusion.
              </p>
            )}
          </div>
          <p className="s-method">
            Counts show matching comments within each sample, not a quality ranking. Different sample sizes
            and collection methods limit direct comparison. Questions are not confirmed unanswered until you
            check the video.
          </p>
          <div className="v-comparison-details" id="comparison-details">
            {[result.left, result.right].map((s, i) => (
              <section key={s.input.id}>
                <p className="s-kicker">{i === 0 ? "Video A" : "Video B"}</p>
                <CommentSynopsis input={s.input} />
                <h3>Content gaps & smaller issues</h3>
                <ProblemTree input={s.input} />
                <NextVideoBriefs input={s.input} />
                <ReferenceVideos input={s.input} studies={studies} sectionId={"references-" + s.input.id} />
                <details className="v-all-originals">
                  <summary>
                    All original comments <span>{s.signals.length}</span>
                  </summary>
                  {s.signals.map((r, index) => <EvidenceSpecimen key={r.id} record={r} index={index} />)}
                </details>
              </section>
            ))}
          </div>
        </section>
      )}
    </section>,
  );
}
