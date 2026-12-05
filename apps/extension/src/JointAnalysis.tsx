import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  audienceEvidence,
  canonicalVideoUrl,
  jointKindLabel,
  jointFingerprint,
  keyFindings,
  parseCreatorTranscript,
  validCreatorTranscript,
  JOINT_MAX_COMMENTS,
  type CreatorTranscript,
  type JointAnalysis,
  type JointFinding,
  type VideoStudyInput,
} from "@gaplens/core";
import { useLocale } from "./i18n";
import { readApi } from "./api-json";
import { readCreatorWorkflow, saveCreatorWorkflow } from "./creator-workflow-storage";
import { readJointAnalysis, saveJointAnalysis } from "./joint-storage";
import { jointRouteSupport, requestJointAnalysis, type JointRoute } from "./joint-client";

export const JOINT_SCOPE = {
  en: "Scope: transcript text + audience comments. The picture, editing and sound were not analyzed.",
  zh: "分析范围：逐字稿文字 + 观众评论。未分析画面、剪辑和声音。",
};

/** Reads and keeps in sync the saved transcript for one video (shared with the creator workflow). */
export function useTranscript(url: string) {
  const read = () => readCreatorWorkflow().state.transcripts[canonicalVideoUrl(url)];
  const [transcript, setTranscript] = useState<CreatorTranscript | undefined>(read);
  useEffect(() => {
    const sync = () => setTranscript(read());
    sync();
    window.addEventListener("gaplens:creator-workflow", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("gaplens:creator-workflow", sync);
      window.removeEventListener("storage", sync);
    };
  }, [url]);
  return transcript;
}
export function saveTranscriptFor(input: VideoStudyInput, transcript: CreatorTranscript) {
  const state = readCreatorWorkflow().state;
  return saveCreatorWorkflow({ ...state, transcripts: { ...state.transcripts, [canonicalVideoUrl(input.post.url)]: transcript } });
}
const originLabel = (t: CreatorTranscript, zh: boolean) =>
  t.origin === "public" ? (zh ? "公开字幕" : "Public captions") : t.origin === "upload" ? (zh ? "用户提供" : "Supplied by you") : zh ? "示例" : "Sample";

/** Compact transcript intake: public captions (YouTube), SRT / VTT / TXT file, or pasted text. */
export function TranscriptIntake({ input, compact = false }: { input: VideoStudyInput; compact?: boolean }) {
  const { language } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const transcript = useTranscript(input.post.url);
  const [open, setOpen] = useState(!transcript && !compact && !/[?&]v=[\w-]{11}/.test(input.post.url)),
    [raw, setRaw] = useState(""),
    [full, setFull] = useState(false),
    [label, setLabel] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const url = canonicalVideoUrl(input.post.url);
  function save(value: CreatorTranscript, note: string) {
    try {
      saveTranscriptFor(input, value);
      setRaw("");
      setOpen(false);
      setMessage(note);
    } catch {
      setMessage(tr("Storage is full or unavailable. Your previous data is retained.", "存储已满或不可用；之前的数据已保留。"));
    }
  }
  async function fetchCaptions() {
    setBusy(true);
    setMessage("");
    try {
      const id = new URL(url).searchParams.get("v");
      if (!id) throw Error(tr("Public caption lookup supports YouTube videos only.", "公开字幕获取目前只支持 YouTube 视频。"));
      const r = await fetch("/api/creator/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_id: id }),
        signal: AbortSignal.timeout(27000),
      });
      const b = await readApi(r);
      if (!r.ok) throw Error(b.error || "Public captions are unavailable.");
      if (!validCreatorTranscript(b) || canonicalVideoUrl(b.url) !== url) throw Error("The returned transcript does not match this video.");
      save(
        b,
        tr(
          "Public captions saved as an excerpt. Mark them complete only after you check them.",
          "公开字幕已按“节选”保存；核对完整后才能标记为完整逐字稿。",
        ),
      );
    } catch (e) {
      setOpen(true);
      setMessage(
        (e instanceof Error ? e.message : "") +
          " " +
          tr("Import a subtitle file or paste the transcript instead.", "请改为上传字幕文件或粘贴逐字稿。"),
      );
    } finally {
      setBusy(false);
    }
  }
  // Captions are fetched automatically once per video and session; the manual options stay as a fallback.
  useEffect(() => {
    // Only for comments GapLens collected itself: pasted-comment studies never contact the platform unasked.
    const collected = input.signals.some((x) => x.competitor_id === input.id && x.provenance === "connector");
    if (transcript || input.sample || busy || !collected || !/[?&]v=[\w-]{11}/.test(url)) return;
    const key = "gaplens:auto-captions:" + url;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {}
    void fetchCaptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, !!transcript]);
  function savePasted() {
    try {
      const segments = parseCreatorTranscript(raw);
      save(
        { url, segments, coverage: full ? "full" : "excerpt", origin: input.sample ? "sample" : "upload", label: label || tr("Pasted transcript", "粘贴的逐字稿"), saved_at: new Date().toISOString() },
        full
          ? tr("Transcript saved as complete.", "逐字稿已保存，并标记为完整。")
          : tr("Transcript saved as an excerpt. Absence cannot be concluded from an excerpt.", "逐字稿已按节选保存；节选不能用于判断“视频未提及”。"),
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "The transcript could not be read.");
    }
  }
  async function readFile(file?: File) {
    if (!file) return;
    if (!/\.(srt|vtt|txt)$/i.test(file.name) || file.size > 1_000_000) {
      setMessage(tr("Use an SRT, VTT or TXT file under 1 MB.", "请使用 1 MB 以内的 SRT、VTT 或 TXT 文件。"));
      return;
    }
    setRaw(await file.text());
    setLabel(file.name);
    setOpen(true);
  }
  return (
    <div className="j-transcript">
      {transcript ? (
        <p className="j-material">
          <b>{tr("Transcript", "逐字稿")}</b> {transcript.label} · {originLabel(transcript, zh)} ·{" "}
          {transcript.coverage === "full" ? tr("declared complete", "已声明完整") : tr("excerpt", "节选")} ·{" "}
          {transcript.segments.length} {tr("segments", "段")}
          <button type="button" className="j-link" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? tr("Close", "收起") : tr("Replace", "替换")}
          </button>
        </p>
      ) : (
        <p className="j-material is-missing">
          <b>{tr("Transcript", "逐字稿")}</b> {tr("not added yet — the joint analysis needs one.", "尚未添加——联合分析需要逐字稿。")}
        </p>
      )}
      {open && (
        <div className="j-intake">
          <div className="j-intake-row">
            <button type="button" className="s-secondary" disabled={busy || input.sample} onClick={() => void fetchCaptions()}>
              {busy ? tr("Fetching captions…", "正在获取字幕…") : tr("Fetch public captions", "获取公开字幕")}
            </button>
            <label className="s-secondary j-file">
              {tr("Import SRT / VTT / TXT", "导入 SRT / VTT / TXT")}
              <input type="file" accept=".srt,.vtt,.txt,text/plain" onChange={(e) => void readFile(e.currentTarget.files?.[0])} />
            </label>
          </div>
          <label className="j-paste">
            {tr("Or paste the transcript", "或粘贴逐字稿")}
            <textarea rows={5} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={"00:12 First line\n00:18 Next line"} />
          </label>
          <label className="j-check">
            <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
            {tr(
              "This is the complete transcript of the video (needed before GapLens may say a topic is not in it).",
              "这是该视频的完整逐字稿（只有完整逐字稿才能支持“未出现在逐字稿中”的判断）。",
            )}
          </label>
          <button type="button" className="s-primary" disabled={!raw.trim()} onClick={savePasted}>
            {tr("Save transcript", "保存逐字稿")}
          </button>
        </div>
      )}
      {busy && !open && (
        <p className="j-note" role="status">
          {tr("Fetching the video's public captions…", "正在自动获取视频公开字幕…")}
        </p>
      )}
      {message && (
        <p className="j-note" role="status">
          {message}
        </p>
      )}
    </div>
  );
}

function Quote({ children, href, meta }: { children: ReactNode; href?: string; meta: string }) {
  return (
    <blockquote className="j-quote">
      <p>“{children}”</p>
      <footer>
        {href && /^https:\/\//.test(href) ? (
          <a href={href} target="_blank" rel="noreferrer">
            {meta} ↗
          </a>
        ) : (
          meta
        )}
      </footer>
    </blockquote>
  );
}

export function FindingCard({ finding, analysis, index, compact = false }: { finding: JointFinding; analysis: JointAnalysis; index: number; compact?: boolean }) {
  const { language } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  return (
    <article className={"j-finding is-" + finding.kind}>
      <p className="j-kind">
        <span>{String(index + 1).padStart(2, "0")}</span> {jointKindLabel(finding.kind, analysis.materials.transcript_coverage, language)}
      </p>
      <h4>{finding.title}</h4>
      <p className="j-problem">{finding.problem}</p>
      <div className="j-evidence">
        <div>
          <p className="j-label">
            {tr("Comments", "观众评论")} · {finding.comments.length}
          </p>
          {finding.comments.slice(0, compact ? 2 : 6).map((c) => (
            <Quote key={c.id} href={c.url} meta={(c.author && !/^UC[\w-]{22}$/.test(c.author) ? c.author : tr("YouTube commenter", "YouTube 评论者")) + " · " + tr("original comment", "原评论")}>
              {c.quote}
            </Quote>
          ))}
        </div>
        <div>
          <p className="j-label">{tr("Transcript", "逐字稿")}</p>
          {finding.transcript.length ? (
            finding.transcript.map((t) => (
              <Quote key={t.index} href={t.url} meta={(t.time || tr("no timestamp", "无时间戳")) + " · " + tr("transcript", "逐字稿")}>
                {t.quote}
              </Quote>
            ))
          ) : (
            <p className="j-none">
              {finding.kind === "unaddressed"
                ? tr("No transcript passage answers this.", "逐字稿中没有回应这一点的段落。")
                : tr("No transcript passage cited.", "未引用逐字稿段落。")}
            </p>
          )}
        </div>
      </div>
      <p className="j-scope">{finding.scope_note}</p>
      <p className="j-limits">
        <b>{tr("Confirm before acting:", "行动前请确认：")}</b> {finding.limits}
      </p>
    </article>
  );
}

function ActionCard({ finding, input, analysis, index }: { finding: JointFinding; input: VideoStudyInput; analysis: JointAnalysis; index: number }) {
  const { language } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const url = canonicalVideoUrl(input.post.url),
    topic = "joint:" + finding.title.slice(0, 80);
  const [saved, setSaved] = useState(() => readCreatorWorkflow().state.tasks.some((t) => t.study_url === url && t.topic_id === topic));
  function track() {
    try {
      const state = readCreatorWorkflow().state;
      if (state.tasks.some((t) => t.study_url === url && t.topic_id === topic)) return setSaved(true);
      saveCreatorWorkflow({
        ...state,
        tasks: [
          {
            id: crypto.randomUUID(),
            study_url: url,
            study_name: input.name,
            topic_id: topic,
            title: finding.what.slice(0, 500),
            evidence_ids: finding.comments.map((c) => c.id),
            baseline_count: finding.comments.length,
            baseline_total: analysis.materials.comments_used,
            sample: input.sample,
            status: "planned",
            followup_url: "",
            created_at: new Date().toISOString(),
          },
          ...state.tasks,
        ],
      });
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }
  return (
    <article className="j-action">
      <p className="j-kind">
        <span>{String(index + 1).padStart(2, "0")}</span> {finding.title}
      </p>
      <dl>
        <dt>{tr("What to change", "改什么")}</dt>
        <dd>{finding.what}</dd>
        <dt>{tr("Why", "为什么")}</dt>
        <dd>{finding.why}</dd>
        <dt>{tr("How", "怎么做")}</dt>
        <dd>{finding.how}</dd>
        <dt>{tr("Evidence", "证据")}</dt>
        <dd>
          {finding.comments.length} {tr("cited comments", "条引用评论")}
          {finding.transcript.length > 0 &&
            " · " + tr("transcript ", "逐字稿 ") + finding.transcript.map((t) => t.time || "—").join(", ")}
        </dd>
      </dl>
      <button type="button" className="s-secondary" disabled={saved || input.sample} onClick={track}>
        {saved ? tr("In your action tracker", "已加入行动追踪") : tr("Add to action tracker", "加入行动追踪")}
      </button>
    </article>
  );
}

export function JointChecks({ analysis }: { analysis: JointAnalysis }) {
  const { language } = useLocale(),
    zh = language === "zh";
  const c = analysis.checks,
    e = analysis.excluded,
    shown = analysis.findings.length;
  return (
    <p className="j-checks">
      {zh
        ? `核验：模型初稿 ${c.draft_findings} 项；${c.rejected_invalid} 项因引文、时间戳或格式不符被程序拒绝；${c.support_checked ? `证据支持复核移除 ${c.removed_unsupported} 项` : "无需支持复核"}；最终显示 ${shown} 项。共逐字核对 ${c.quotes_checked} 处引文。未作为发现：赞美 ${e.praise}、玩笑 ${e.joke}、无关 ${e.off_topic}、信息不足 ${e.insufficient}。`
        : `Checks: ${c.draft_findings} draft findings; ${c.rejected_invalid} rejected by code (quote, timestamp or format mismatch); ${c.support_checked ? `${c.removed_unsupported} removed by the support check` : "no support check needed"}; ${shown} shown. ${c.quotes_checked} quotes matched character by character. Not used as findings: praise ${e.praise}, jokes ${e.joke}, off-topic ${e.off_topic}, too little information ${e.insufficient}.`}
    </p>
  );
}

export function JointAnalysisPanel({ input, route }: { input: VideoStudyInput; route: JointRoute }) {
  const { language, t } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const transcript = useTranscript(input.post.url);
  const [analysis, setAnalysis] = useState<JointAnalysis | null>(null),
    [stale, setStale] = useState(false),
    [busy, setBusy] = useState(false),
    [seconds, setSeconds] = useState(0),
    [error, setError] = useState(""),
    [showAll, setShowAll] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const audience = audienceEvidence(input).length,
    support = jointRouteSupport(route, language),
    fingerprint = jointFingerprint(input, transcript, language);
  useEffect(() => {
    const sync = () => {
      const r = readJointAnalysis(input, transcript, language);
      setAnalysis(r.analysis);
      setStale(r.stale);
    };
    sync();
    window.addEventListener("gaplens:joint-analysis", sync);
    return () => window.removeEventListener("gaplens:joint-analysis", sync);
    // The fingerprint changes whenever the comments, transcript or language change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!busy) return;
    const started = Date.now(),
      timer = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  async function run() {
    if (!transcript || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setSeconds(0);
    setError("");
    try {
      const result = await requestJointAnalysis(input, transcript, route, language, controller.signal);
      // Never trust a result blindly: re-check it against this study before saving and showing it.
      saveJointAnalysis(input, result);
      const r = readJointAnalysis(input, transcript, language);
      if (!r.analysis) throw Error(tr("The result did not match the current study, so it was not shown.", "结果与当前研究不一致，因此未显示。"));
      setAnalysis(r.analysis);
      setStale(false);
    } catch (e) {
      setError(
        controller.signal.aborted
          ? tr("Cancelled. Your transcript, comments and earlier results are retained.", "已取消。逐字稿、评论和之前的结果都已保留。")
          : (e instanceof Error ? e.message : "") + " " + tr("Your transcript and comments are retained.", "逐字稿和评论均已保留。"),
      );
    } finally {
      setBusy(false);
    }
  }
  const keys = analysis ? keyFindings(analysis) : [],
    rest = analysis ? analysis.findings.slice(3) : [];
  return (
    <section className="j-panel" aria-labelledby="joint-title" id="joint-analysis">
      <header className="j-head">
        <p className="s-kicker">{tr("Video content × audience comments", "视频内容 × 观众评论")}</p>
        <h3 id="joint-title">{tr("What the video said, and why viewers still ask", "视频讲了什么，观众为什么仍有疑问")}</h3>
        <p className="j-scope-line">{JOINT_SCOPE[language]}</p>
      </header>
      <div className="j-materials" aria-label={tr("Materials used", "实际使用的资料")}>
        <p className="j-material">
          <b>{tr("Title & description", "标题与简介")}</b> {tr("background only, not treated as the video content", "仅作背景，不当作视频正文")}
        </p>
        <TranscriptIntake input={input} />
        <p className="j-material">
          <b>{tr("Comments", "评论")}</b>{" "}
          {zh
            ? `${Math.min(audience, JOINT_MAX_COMMENTS)} / ${audience} 条观众评论将被分析`
            : `${Math.min(audience, JOINT_MAX_COMMENTS)} of ${audience} audience comments will be analyzed`}
          {audience > JOINT_MAX_COMMENTS && tr(" (first 60 in report order)", "（按报告顺序取前 60 条）")}
        </p>
      </div>
      {input.sample ? (
        <p className="j-note">{tr("Illustrative studies use invented comments and are not sent for AI analysis.", "演示研究使用虚构评论，不会发送给 AI 分析。")}</p>
      ) : (
        <div className="j-run">
          <button type="button" className="s-primary" disabled={!transcript || !audience || !support.ok || busy} onClick={() => void run()} aria-busy={busy}>
            {busy
              ? tr(`Analyzing… ${seconds}s`, `正在分析… ${seconds} 秒`)
              : analysis
                ? tr("Run again", "重新分析")
                : tr("Analyze transcript + comments", "分析逐字稿 + 评论")}
          </button>
          {busy && (
            <button type="button" className="s-secondary" onClick={() => abort.current?.abort()}>
              {tr("Cancel", "取消")}
            </button>
          )}
          <p className="j-note">
            {!support.ok
              ? support.reason
              : tr(
                  `${t(route?.label || "")} drafts the findings; GapLens checks every quote and timestamp, then a second pass checks that each quote supports its finding. Usually 30–90 seconds.`,
                  `${t(route?.label || "")} 生成初稿；GapLens 逐条核对引文与时间戳，并进行第二轮“引用是否支持结论”复核。通常需要 30–90 秒。`,
                )}
          </p>
          {stale && !analysis && (
            <p className="j-note">{tr("The comments, transcript or language changed since the last analysis. Run it again.", "评论、逐字稿或语言已变化，请重新分析。")}</p>
          )}
          {error && (
            <p className="j-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      {analysis && (
        <div className="j-result">
          <p className="j-meta">
            {analysis.model} · {new Date(analysis.generated_at).toLocaleString(zh ? "zh-CN" : "en-GB")} ·{" "}
            {zh
              ? `逐字稿 ${analysis.materials.transcript_coverage === "full" ? "完整" : "节选"}（${analysis.materials.segments} 段）· 评论 ${analysis.materials.comments_used} 条`
              : `transcript ${analysis.materials.transcript_coverage === "full" ? "complete" : "excerpt"} (${analysis.materials.segments} segments) · ${analysis.materials.comments_used} comments`}
            {analysis.materials.transcript_truncated && tr(" · transcript shortened to fit, treated as an excerpt", " · 逐字稿过长已截断，按节选处理")}
          </p>
          {analysis.status === "no_findings" ? (
            <div className="j-empty">
              <h4>{tr("No recommendation: the evidence is not strong enough.", "暂不建议改动：证据不足。")}</h4>
              <p>
                {tr(
                  "No finding passed both the quote check and the support check. That is a valid result, not an error; more comments or a fuller transcript may help.",
                  "没有发现同时通过引文核对和支持度复核。这是有效结果而非错误；补充评论或更完整的逐字稿可能有帮助。",
                )}
              </p>
            </div>
          ) : (
            <>
              <h4 className="j-section">{zh ? `关键发现（${keys.length}）` : `Key findings (${keys.length})`}</h4>
              <div className="j-findings">
                {keys.map((f, i) => (
                  <FindingCard key={f.id} finding={f} analysis={analysis} index={i} />
                ))}
              </div>
              <h4 className="j-section">{tr("Priority actions", "优先行动")}</h4>
              <div className="j-actions">
                {keys.map((f, i) => (
                  <ActionCard key={f.id} finding={f} input={input} analysis={analysis} index={i} />
                ))}
              </div>
              {rest.length > 0 && (
                <>
                  <button type="button" className="j-link" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
                    {showAll ? tr("Hide other findings", "收起其他发现") : zh ? `其他发现（${rest.length}）` : `Other findings (${rest.length})`}
                  </button>
                  {showAll && (
                    <div className="j-findings">
                      {rest.map((f, i) => (
                        <FindingCard key={f.id} finding={f} analysis={analysis} index={i + 3} compact />
                      ))}
                    </div>
                  )}
                </>
              )}
            </>
          )}
          <JointChecks analysis={analysis} />
        </div>
      )}
    </section>
  );
}
