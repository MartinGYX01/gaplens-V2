import { useEffect, useRef, useState } from "react";
import { createCreatorInsights, findSimilarVideos, type VideoStudyInput } from "@gaplens/core";
import { useLocale } from "./i18n";
import { isMarketResearch, type MarketResearch } from "../../../backend/intelligence/market-research";
import positions from "./competitor-positioning.json";
import savedMarket from "./market-snapshot.json";
import { StudioIllustration } from "./StudioIllustration";
import { referencesFor } from "./reference-catalog";
export function Highlight({ text }: { text: string }) {
  const pattern =
    /(\b\d+(?:[.,]\d+)?%?\b|\b(?:source code|starter files|deployment|publish|pricing|subscription|mobile|captions|too fast|too quiet|missing|workaround|switching|practice|tutorial hell)\b|源码|文件|部署|发布|手机|字幕|太快|听不清|缺失|价格|订阅|练习)/gi;
  return <>{text.split(pattern).map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))}</>;
}
function useCopy() {
  const { language } = useLocale();
  return (zh: string, en: string) => (language === "zh" ? zh : en);
}
export function HeroPreview() {
  const c = useCopy();
  return <figure className="s-research-preview" aria-label={c("从原文到决策的研究流程示意", "Illustrative evidence-to-decision workflow")}>
    <figcaption><strong>{c("每个结论，都有来处。", "Every insight has a source.")}</strong><span>{c("流程示意", "WORKFLOW PREVIEW")}</span></figcaption>
    <StudioIllustration kind="research" />
    <div className="s-preview-stages"><span>{c("01 · 原始反馈", "01 · Original feedback")}</span><span>{c("02 · 重复信号", "02 · Repeated signals")}</span><span>{c("03 · 决策简报", "03 · Decision brief")}</span></div>
  </figure>;
}
export function DecisionBrief({
  input,
  onEvidence,
}: {
  input: VideoStudyInput;
  onEvidence: (id: string) => void;
}) {
  const c = useCopy();
  const { t } = useLocale();
  const insight = createCreatorInsights(input.signals, input.post);
  const lead = insight.top;
  const n = input.signals.filter((s) => s.author_role !== "creator").length;
  const question = lead?.pain[0] || insight.behaviors.questions[0]?.record;
  return (
    <section className="k-decision" aria-label={c("行动建议摘要", "Decision brief")}>
      <div className="k-decision-label">
        <span>{c("基于评论的建议起点", "COMMENT-BASED STARTING POINT")}</span>
        <small>
          {input.sample
            ? c("演示研究草稿", "ILLUSTRATIVE RESEARCH DRAFT")
            : c("基于本次样本", "BASED ON THIS SAMPLE")}
        </small>
      </div>
      <div className="k-decision-content">
        <div>
          <p className="s-kicker">{c("你的下一步", "YOUR NEXT MOVE")}</p>
          <h3>
            {lead
              ? t(lead.action)
              : c(
                  "换一种评论排序，再采集一批，对比新观众真正提出的问题。",
                  "Capture a second sample with a different comment sort, then compare what new viewers actually ask.",
                )}
          </h3>
          <p>
            {c("围绕", "For")} <b data-original>{input.sample ? t(input.name) : input.name}</b> ·{" "}
            {lead
              ? c(
                  "先解决一个观众明确提出的问题，再扩大制作或开发投入。",
                  "Address one expressed audience need before committing to a larger production or build.",
                )
              : c(
                  "先补充样本并核对重复需求，再建议内容改动。",
                  "Look for a repeated need in another sample before recommending a content change.",
                )}
          </p>
          {question && (
            <button onClick={() => onEvidence(question.id)} className="k-decision-quote">
              <span>{c("关键原话", "THE WORDS BEHIND IT")} ↗</span>
              <p data-original>
                <Highlight
                  text={
                    question.raw_evidence.length > 220
                      ? question.raw_evidence.slice(0, 220) + "…"
                      : question.raw_evidence
                  }
                />
              </p>
            </button>
          )}
        </div>
        {lead ? (
          <aside>
            <span>{c("支持这一方向的评论", "SUPPORT FOR THIS DIRECTION")}</span>
            <strong>
              {lead?.pain.length || 0}
              <small>/ {n}</small>
            </strong>
            <p>{c("条评论支持首要方向", "comments support the leading direction")}</p>
            <div className="k-evidence-meter">
              <span style={{ width: n ? Math.min(100, ((lead?.pain.length || 0) / n) * 100) + "%" : "0%" }} />
            </div>
            <small>
              {c(
                "这是样本计数，不是市场规模或成功概率。",
                "A sample count, not market size or a success probability.",
              )}
            </small>
          </aside>
        ) : (
          <aside className="k-no-pattern">
            <span>{c("研究状态", "RESEARCH STATUS")}</span>
            <p>
              {c(
                "尚未识别出明确的重复问题。补充不同排序的样本，再核对原文。",
                "No clear repeated issue yet. Add a differently sorted sample and inspect the wording.",
              )}
            </p>
          </aside>
        )}
      </div>
    </section>
  );
}
export function ReferenceVideos({
  input,
  studies = [],
  sectionId = "study-references",
}: {
  input: VideoStudyInput;
  studies?: VideoStudyInput[];
  sectionId?: string;
}) {
  const c = useCopy();
  const { t } = useLocale();
  const related = referencesFor(input);
  const saved = findSimilarVideos(input, studies);
  const query =
    input.name + " " + (createCreatorInsights(input.signals, input.post).top?.title || "tutorial");
  return (
    <section className="k-references" id={sectionId}>
      <div className="k-section-heading">
        <div>
          <p className="s-kicker">{c("找一个可参考的方向", "A direction to study")}</p>
          <h3>{c("值得打开的参考视频。", "References worth opening.")}</h3>
        </div>
        <span>
          {c("展示参考理由，不假装看过整条视频。", "A reason to look, with clear analysis limits.")}
        </span>
      </div>
      {!related.length && (
        <p className="k-scope-note">
          {c(
            "当前主题尚无已核验的精选视频，请使用下方针对本主题的搜索入口。",
            "There is no verified curated match for this topic yet. Use the topic-specific search below.",
          )}
        </p>
      )}
      <div className="k-reference-grid">
        {related.map((v, i) => (
          <a href={v.url} target="_blank" rel="noreferrer" key={v.id} className="k-reference">
            <div>
              <img
                src={v.thumbnail}
                alt=""
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              <span>↗</span>
            </div>
            <small>{c("人工筛选的参考 · YouTube", "Curated reference · YouTube")}</small>
            <h4 data-original>{v.title}</h4>
            <p data-original>{v.creator}</p>
            <p>
              {i === 0
                ? c(
                    "参考其主题范围与讲解组织；检查它如何组织你的观众正在追问的步骤。",
                    "Study its scope and structure; check how it organizes the steps your viewers are asking about.",
                  )
                : c(
                    "对照另一种讲解方式，记录你能补充的素材、练习或验证步骤。",
                    "Compare a second teaching approach and note which resources, exercises or checks you could add.",
                  )}
            </p>
            <span>
              {c(
                "已核对公开标题，未分析其评论或画面。",
                "Public title verified. Its comments and footage were not analyzed.",
              )}
            </span>
          </a>
        ))}
      </div>
      {saved.length > 0 && (
        <div className="k-saved-references">
          <strong>{c("来自你的已保存研究", "FROM YOUR SAVED STUDIES")}</strong>
          {saved.map((s) => (
            <a key={s.candidate.id} href={s.candidate.post.url} target="_blank" rel="noreferrer">
              <span data-original>{s.candidate.sample ? t(s.candidate.name) : s.candidate.name}</span>
              <small>{s.shared.slice(0, 3).join(" · ")} ↗</small>
            </a>
          ))}
        </div>
      )}
      <a
        className="k-search-link"
        href={"https://www.youtube.com/results?search_query=" + encodeURIComponent(query)}
        target="_blank"
        rel="noreferrer"
      >
        {c("搜索更多相关视频", "Search for more relevant videos")} ↗{" "}
        <small>{c("外部搜索，不代表已采集结果", "External search; results have not been collected")}</small>
      </a>
    </section>
  );
}

export function MarketWorkbench({
  input,
  showOpportunity = true,
}: {
  input: VideoStudyInput;
  showOpportunity?: boolean;
}) {
  const c = useCopy();
  const { t } = useLocale();
  const demo =
    (input.sample && /portfolio|website|编程|作品集/i.test(input.name)) ||
    input.post.url.includes("rfscVS0vtbw");
  const [query, setQuery] = useState(demo ? "tutorial hell" : input.name.slice(0, 100));
  const [names, setNames] = useState(demo ? "freeCodeCamp" : "");
  const [result, setResult] = useState<MarketResearch | null>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("gaplens:market:" + input.id) || "null");
      if (isMarketResearch(saved)) return saved;
    } catch {}
    return demo ? (savedMarket as MarketResearch) : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const token = useRef(0);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => {
    if (result) {
      setQuery(result.query);
      setNames(result.competitors.map((v) => v.name).join(", "));
    }
    return () => {
      token.current++;
      abort.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (result)
      try {
        localStorage.setItem("gaplens:market:" + input.id, JSON.stringify(result));
      } catch {}
  }, [result, input.id]);
  async function search() {
    const run = ++token.current;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/market/research", {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          competitors: names
            .split(",")
            .map((n) => n.trim())
            .filter(Boolean)
            .slice(0, 3),
        }),
      });
      const data = await response.json();
      if (!response.ok || !isMarketResearch(data)) throw Error();
      if (run === token.current) setResult(data);
    } catch (e) {
      if (run === token.current && !(e instanceof Error && e.name === "AbortError"))
        setError(
          c(
            "研究来源暂时不可用，已保留当前结果。",
            "Research sources are unavailable. The current results are retained.",
          ),
        );
    } finally {
      if (run === token.current) setBusy(false);
    }
  }
  const outdated =
    !!result &&
    (result.query !== query.trim() ||
      result.competitors.map((v) => v.name.toLowerCase()).join(",") !==
        names
          .split(",")
          .map((v) => v.trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 3)
          .join(","));
  const lead = createCreatorInsights(input.signals, input.post).top;
  return (
    <section className="k-market" id="study-landscape">
      <div className="k-section-heading">
        <div>
          <p className="s-kicker">{c("可选研究 · 更广的背景", "Optional · wider context")}</p>
          <h3>{c("行业在抱怨什么，竞品在解决什么。", "The wider pain. The competitive picture.")}</h3>
        </div>
        <span>
          {c(
            "来源范围：Hacker News 与已匹配的 GitHub 仓库",
            "Coverage: Hacker News and mapped GitHub repositories",
          )}
        </span>
      </div>
      <p className="k-market-intro">
        {c(
          "从公开讨论、产品定位与问题记录中，找到下一步值得验证的差异点。",
          "Connect public discussions, product positioning and issue reports to the next difference worth testing.",
        )}
      </p>
      <form
        className="k-market-form"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <label>
          {c("行业 / 想研究的问题", "Industry / research question")}
          <input
            required
            minLength={2}
            maxLength={140}
            value={query}
            onChange={(e) => {
              token.current++;
              abort.current?.abort();
              setBusy(false);
              setQuery(e.target.value);
            }}
            placeholder={c("例如：编程教程难以独立完成项目", "e.g. tutorial hell")}
          />
        </label>
        <label>
          {c("竞品，逗号分隔 · 最多三个", "Competitors, comma separated · up to three")}
          <input
            maxLength={240}
            value={names}
            onChange={(e) => {
              token.current++;
              abort.current?.abort();
              setBusy(false);
              setNames(e.target.value);
            }}
            placeholder="freeCodeCamp, Joplin"
          />
        </label>
        <button type="submit" className="s-primary" disabled={busy || query.trim().length < 2}>
          {busy
            ? c("正在读取公开来源…", "Reading public sources…")
            : c("研究这个方向", "Research this direction")}{" "}
          ↗
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <div className="k-research-state">
            <span>
              {result.mode === "snapshot"
                ? c("已保存的公开研究", "SAVED PUBLIC RESEARCH")
                : c("本次公开来源查询", "LIVE PUBLIC-SOURCE QUERY")}{" "}
              · {result.fetched_at.slice(0, 10)}
            </span>
            <b>
              {result.evidence.length} {c("条来源摘录", "source excerpts")}
            </b>
          </div>
          {outdated && (
            <p className="k-stale">
              {c(
                "下方仍是之前主题的结果，请点击研究以更新。",
                "The results below belong to the previous query. Run research to update them.",
              )}
            </p>
          )}
          <div className="k-market-coverage">
            {result.coverage.map((v, i) => (
              <span key={i}>
                {v.source} ·{" "}
                {v.status === "collected"
                  ? v.count + " " + c("条结果", "results")
                  : c("暂不可用", "unavailable")}
              </span>
            ))}
          </div>
          <div className="k-market-results">
            {result.evidence.slice(0, 4).map((e) => (
              <a key={e.id} href={e.url} target="_blank" rel="noreferrer">
                <span>
                  {e.source} ·{" "}
                  {e.kind === "issue" ? c("问题记录", "ISSUE REPORT") : c("公开讨论", "PUBLIC DISCUSSION")} ↗
                </span>
                <p data-original>
                  <Highlight text={e.text} />
                </p>
                <small data-original>
                  {e.author || c("作者未知", "Unknown author")} ·{" "}
                  {e.timestamp.slice(0, 10) || c("日期未知", "Date unknown")}
                </small>
              </a>
            ))}
          </div>
          {result.evidence.length > 4 && (
            <details className="k-more-research">
              <summary>
                {c("查看其余来源", "Inspect remaining sources")} ({result.evidence.length - 4})
              </summary>
              {result.evidence.slice(4).map((e) => (
                <a key={e.id} href={e.url} target="_blank" rel="noreferrer">
                  <span>{e.source} ↗</span>
                  <p data-original>{e.text}</p>
                </a>
              ))}
            </details>
          )}
          {!result.evidence.length && (
            <p>
              {c(
                "本次来源未返回匹配结果，不能据此断言没有需求。",
                "No matching results were returned by these sources. This does not establish an absence of demand.",
              )}
            </p>
          )}
          <div className="k-competitors">
            {(demo && /tutorial|coding|code|programming|教程|编程/i.test(result.query)
              ? positions
              : result.competitors.map((p) => ({
                  name: p.name,
                  url: p.source_url,
                  en: p.positioning,
                  zh:
                    p.status === "published"
                      ? "已匹配公开仓库；问题记录不代表完整产品审计。"
                      : "请打开官方功能与定价页面核对，尚未自动验证产品归属。",
                }))
            ).map((p) => (
              <a key={p.name} href={p.url} target="_blank" rel="noreferrer">
                <span>{c("已公开的产品定位", "PUBLISHED POSITIONING")} ↗</span>
                <h4 data-original>{p.name}</h4>
                <p>{c(p.zh, p.en)}</p>
              </a>
            ))}
          </div>
          {showOpportunity && (
            <div className="k-opportunity">
              <span>{c("待验证的差异点", "A DIFFERENCE TO VALIDATE")}</span>
              <h4>
                {demo && /tutorial|coding|code|programming|教程|编程/i.test(result.query)
                  ? c(
                      "把教程、可用素材、独立实践与发布反馈，连成一个完整任务。",
                      "Connect the lesson, usable assets, independent practice and publishing feedback into one complete task.",
                    )
                  : c(
                      "围绕已观察到的需求，验证一个可交付的小改进。",
                      "Validate one deliverable improvement around the observed need.",
                    )}{" "}
                {lead && <span>{t(lead.title)}</span>}
              </h4>
              <p>
                {c(
                  "这是一项验证假设，不是“竞品从没考虑过”的事实判断。检查竞品的课程、价格和用户流程，再邀请目标用户完成同一个任务。",
                  "This is a validation hypothesis, not proof that competitors never considered it. Inspect their curriculum, pricing and workflow, then ask target users to complete the same task.",
                )}
              </p>
            </div>
          )}
        </>
      )}
      <div className="k-broader-links">
        <span>{c("扩大研究范围", "EXPAND THE SEARCH")}</span>
        {[
          { name: "Google", q: query + " user problems alternatives" },
          { name: "YouTube", q: query + " review comparison" },
          { name: "Reddit", q: "site:reddit.com " + query },
        ].map((s) => (
          <a
            key={s.name}
            href={
              s.name === "YouTube"
                ? "https://www.youtube.com/results?search_query=" + encodeURIComponent(s.q)
                : "https://www.google.com/search?q=" + encodeURIComponent(s.q)
            }
            target="_blank"
            rel="noreferrer"
          >
            {s.name} ↗
          </a>
        ))}
      </div>
      <p className="k-scope-note">
        {c(
          "公开研究与视频评论分别计数。这里不是全网覆盖，也不能据此判断市场规模、用户流失或竞品完整能力。来源仅展示短摘录，请打开原文核对语境。",
          "Public research is counted separately from video comments. This is not whole-web coverage or a measure of market size, churn or complete competitor capabilities. Excerpts are short; open the originals for context.",
        )}
      </p>
    </section>
  );
}
