import { useEffect, useRef, useState } from "react";
import {
  audienceEvidence,
  comparisonReadiness,
  jointFingerprint,
  jointKindLabel,
  type JointAnalysis,
  type JointComparison,
  type VideoStudyInput,
} from "@gaplens/core";
import { useLocale } from "./i18n";
import { readJointAnalysis, readJointComparison, saveJointAnalysis, saveJointComparison } from "./joint-storage";
import { jointRouteSupport, requestJointAnalysis, requestJointComparison, type JointRoute } from "./joint-client";
import { JOINT_SCOPE, TranscriptIntake, useTranscript } from "./JointAnalysis";

/** One side of the comparison. Each side is analyzed and retried on its own; a failure never clears the other side. */
function Side({ name, input, route, onChange }: { name: "A" | "B"; input: VideoStudyInput; route: JointRoute; onChange: () => void }) {
  const { language } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const transcript = useTranscript(input.post.url);
  const [analysis, setAnalysis] = useState<JointAnalysis | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  const fingerprint = jointFingerprint(input, transcript, language),
    audience = audienceEvidence(input).length,
    support = jointRouteSupport(route, language);
  useEffect(() => {
    const sync = () => setAnalysis(readJointAnalysis(input, transcript, language).analysis);
    sync();
    window.addEventListener("gaplens:joint-analysis", sync);
    return () => window.removeEventListener("gaplens:joint-analysis", sync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fingerprint]);
  useEffect(() => () => abort.current?.abort(), []);
  async function run() {
    if (!transcript || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    try {
      saveJointAnalysis(input, await requestJointAnalysis(input, transcript, route, language, controller.signal));
      onChange();
    } catch (e) {
      setError(
        (zh ? `视频 ${name}：` : `Video ${name}: `) +
          (e instanceof Error ? e.message : "") +
          tr(" The other side's result is kept; retry this side only.", " 另一侧结果已保留，只需重试这一侧。"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className={"j-side" + (error ? " is-failed" : "")}>
      <p className="s-kicker">{tr("Video", "视频")} {name}</p>
      <h4>{input.name}</h4>
      <p className="j-material">
        <b>{tr("Audience comments", "观众评论")}</b> {audience}
        {input.sample && " · " + tr("illustrative (invented)", "演示（虚构）")}
      </p>
      <TranscriptIntake input={input} compact />
      {!input.sample && (
        <div className="j-run">
          <button type="button" className="s-secondary" disabled={!transcript || !audience || !support.ok || busy} onClick={() => void run()} aria-busy={busy}>
            {busy ? tr("Analyzing…", "正在分析…") : analysis ? tr("Re-run this side", "重新分析此侧") : tr("Analyze this side", "分析此侧")}
          </button>
          {!support.ok && <p className="j-note">{support.reason}</p>}
        </div>
      )}
      {analysis && (
        <p className="j-note">
          {zh
            ? `已完成：${analysis.findings.length} 项核验后的发现 · 逐字稿${analysis.materials.transcript_coverage === "full" ? "完整" : "节选"} · 分析 ${analysis.materials.comments_used} 条评论`
            : `Done: ${analysis.findings.length} verified findings · transcript ${analysis.materials.transcript_coverage === "full" ? "complete" : "excerpt"} · ${analysis.materials.comments_used} comments analyzed`}
        </p>
      )}
      {error && (
        <p className="j-error" role="alert">
          {error}
        </p>
      )}
    </article>
  );
}

export function JointComparisonPanel({ left, right, route }: { left: VideoStudyInput; right: VideoStudyInput; route: JointRoute }) {
  const { language } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const ta = useTranscript(left.post.url),
    tb = useTranscript(right.post.url);
  const [version, setVersion] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [comparison, setComparison] = useState<JointComparison | null>(null);
  const abort = useRef<AbortController | null>(null);
  const a = readJointAnalysis(left, ta, language).analysis,
    b = readJointAnalysis(right, tb, language).analysis;
  const ready = comparisonReadiness(
    { analysis: a, audience: audienceEvidence(left).length, transcript: ta ? ta.coverage : "none" },
    { analysis: b, audience: audienceEvidence(right).length, transcript: tb ? tb.coverage : "none" },
    language,
  );
  useEffect(() => {
    setComparison(a && b ? readJointComparison(a, b, language) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a?.generated_at, b?.generated_at, language, version]);
  useEffect(() => {
    const sync = () => setVersion((v) => v + 1);
    window.addEventListener("gaplens:joint-analysis", sync);
    return () => {
      window.removeEventListener("gaplens:joint-analysis", sync);
      abort.current?.abort();
    };
  }, []);
  async function compare() {
    if (!a || !b || !ready.ready || busy) return;
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    try {
      const value = await requestJointComparison(a, b, route, language, controller.signal);
      saveJointComparison(value);
      setComparison(value);
    } catch (e) {
      setError((e instanceof Error ? e.message : "") + tr(" Both side analyses are kept.", " 两侧的分析结果均已保留。"));
    } finally {
      setBusy(false);
    }
  }
  const title = (side: "A" | "B", id: string) => {
    const f = (side === "A" ? a : b)?.findings.find((x) => x.id === id);
    if (!f) return id;
    const times = f.transcript.map((t) => t.time).filter(Boolean);
    return f.title + (times.length ? " (" + times.join(", ") + ")" : "");
  };
  if (left.sample || right.sample)
    return (
      <section className="j-panel" aria-label={tr("Transcript + comment comparison", "逐字稿 + 评论对比")}>
        <p className="j-note">{tr("Joint analysis compares source-backed videos only; illustrative studies use invented comments.", "联合对比只用于有真实来源的视频；演示研究使用虚构评论。")}</p>
      </section>
    );
  return (
    <section className="j-panel" aria-labelledby="joint-compare-title">
      <header className="j-head">
        <p className="s-kicker">{tr("Video content × audience comments", "视频内容 × 观众评论")}</p>
        <h3 id="joint-compare-title">{tr("Compare what each video explains and what its viewers still ask", "对比两个视频讲了什么、观众仍在问什么")}</h3>
        <p className="j-scope-line">{JOINT_SCOPE[language]}</p>
      </header>
      <div className="j-compare-sides">
        <Side name="A" input={left} route={route} onChange={() => setVersion((v) => v + 1)} />
        <Side name="B" input={right} route={route} onChange={() => setVersion((v) => v + 1)} />
      </div>
      <div className="j-run">
        <button type="button" className="s-primary" disabled={!ready.ready || busy} onClick={() => void compare()} aria-busy={busy}>
          {busy ? tr("Comparing…", "正在对比…") : comparison ? tr("Compare again", "重新对比") : tr("Compare the two analyses", "对比两侧分析")}
        </button>
        {!ready.ready && (
          <ul className="j-note">
            {ready.problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {error && (
          <p className="j-error" role="alert">
            {error}
          </p>
        )}
      </div>
      {comparison && a && b && (
        <div className="j-result">
          <p className="j-meta">
            {comparison.model} · {zh ? `A：${a.materials.comments_used} 条评论，逐字稿${a.materials.transcript_coverage === "full" ? "完整" : "节选"}；B：${b.materials.comments_used} 条评论，逐字稿${b.materials.transcript_coverage === "full" ? "完整" : "节选"}` : `A: ${a.materials.comments_used} comments, transcript ${a.materials.transcript_coverage}; B: ${b.materials.comments_used} comments, transcript ${b.materials.transcript_coverage}`}
          </p>
          <h4 className="j-section">{tr("Shared audience needs", "两边观众的共同需求")}</h4>
          {comparison.shared.length ? (
            comparison.shared.map((s, i) => (
              <div className="j-pair" key={i}>
                <h5>{s.need}</h5>
                <p>
                  <b>A</b> {s.a.map((id) => title("A", id)).join(" · ")}
                </p>
                <p>
                  <b>B</b> {s.b.map((id) => title("B", id)).join(" · ")}
                </p>
                <p>
                  <b>{tr("How coverage differs", "讲解与覆盖差异")}</b> {s.difference}
                </p>
                <p>
                  <b>{tr("What you can borrow", "可以借鉴的做法")}</b> {s.borrow}
                </p>
              </div>
            ))
          ) : (
            <p className="j-note">{tr("No shared need was identified between the two verified analyses.", "两侧核验后的发现中没有识别出共同需求。")}</p>
          )}
          <div className="j-compare-sides">
            {(["A", "B"] as const).map((side) => {
              const ids = side === "A" ? comparison.only_a : comparison.only_b,
                x = side === "A" ? a : b;
              return (
                <div className="j-side" key={side}>
                  <h4>{zh ? `仅视频 ${side} 的问题` : `Only in video ${side}`}</h4>
                  {ids.length ? (
                    <ul>
                      {ids.map((id) => {
                        const f = x.findings.find((y) => y.id === id)!;
                        return (
                          <li key={id}>
                            {title(side, id)} — <span className="j-note">{jointKindLabel(f.kind, x.materials.transcript_coverage, language)}</span>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="j-note">{tr("None. This does not mean the video is better; its comments may simply not raise it.", "无。这不代表该视频更好，可能只是评论中没有提到。")}</p>
                  )}
                </div>
              );
            })}
          </div>
          {comparison.next_steps.length > 0 && (
            <>
              <h4 className="j-section">{tr("Next steps", "下一步行动")}</h4>
              <ol>
                {comparison.next_steps.map((n, i) => (
                  <li key={i}>
                    {n.text} <span className="j-note">({n.based_on.map((r) => r.side + ": " + title(r.side, r.id)).join("; ")})</span>
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className="j-checks">
            {tr(
              "Comments are separate samples of different sizes. This comparison does not show which video is better, and says nothing about retention or growth.",
              "两侧评论是规模不同的独立样本。本对比不判断哪个视频更好，也不涉及留存或增长效果。",
            )}
            {comparison.checks.rejected > 0 && (zh ? ` 有 ${comparison.checks.rejected} 项对比内容因引用或表述不符被程序移除。` : ` ${comparison.checks.rejected} comparison items were removed by code for invalid references or wording.`)}
          </p>
        </div>
      )}
    </section>
  );
}
