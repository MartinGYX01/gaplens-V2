import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { readApi } from "./api-json";
import {
  audienceEvidence,
  canonicalVideoUrl,
  creatorFingerprint,
  creatorTopics,
  createCreatorTask,
  coverageLabels,
  followupComparison,
  parseCreatorTranscript,
  timestampLabel,
  transcriptCandidates,
  transcriptLink,
  validateCoverageFindings,
  validCreatorTranscript,
  type CoverageFinding,
  type CreatorAudit,
  type CreatorProfile,
  type CreatorTranscript,
  type CreatorWorkflowState,
  type VideoStudyInput,
} from "@gaplens/core";
import { useLocale } from "./i18n";
import { EvidenceCitations } from "./CommentSpecimen";
import { readCreatorWorkflow, saveCreatorWorkflow } from "./creator-workflow-storage";

export function currentCoverage(input: VideoStudyInput, state: CreatorWorkflowState, language: "en" | "zh") {
  const url = canonicalVideoUrl(input.post.url),
    transcript = state.transcripts[url],
    audit = state.audits[url];
  if (
    !transcript ||
    !audit ||
    audit.fingerprint !== creatorFingerprint(input, transcript, state.profile) + language
  )
    return [];
  try {
    return validateCoverageFindings(audit.findings, input, transcript);
  } catch {
    return [];
  }
}
export function creatorWorkflowMarkdown(
  input: VideoStudyInput,
  state: CreatorWorkflowState,
  language: "en" | "zh",
  t: (text: string) => string = (text) => text,
) {
  const zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en),
    transcript = state.transcripts[canonicalVideoUrl(input.post.url)],
    findings = currentCoverage(input, state, language),
    labels = coverageLabels(language);
  return (
    "\n\n## " +
    tr("Creator production workflow", "创作者制作流程") +
    "\n\n" +
    tr("Audience", "目标观众") +
    ": " +
    (state.profile.audience || tr("Not specified", "未填写")) +
    "\n" +
    tr("Goal", "目标") +
    ": " +
    (state.profile.goal || tr("Not specified", "未填写")) +
    "\n" +
    tr("Production time", "制作时间") +
    ": " +
    state.profile.minutes +
    " min\n\n" +
    tr("Transcript scope", "字幕范围") +
    ": " +
    (transcript
      ? tr(
          transcript.coverage === "full" ? "User-declared full transcript" : "Transcript excerpt",
          transcript.coverage === "full" ? "用户声明的完整字幕" : "字幕片段",
        )
      : tr("Not supplied", "未提供")) +
    "\n\n" +
    creatorTopics(input)
      .map((topic) => {
        const f = findings.find((f) => f.topic_id === topic.id);
        return (
          "### " +
          t(topic.title) +
          "\n" +
          labels[f?.state || "pending"] +
          "\n" +
          (f?.reason ||
            tr(
              "Comment request only. Video coverage has not been verified.",
              "仅识别到评论请求，尚未核对视频覆盖。",
            )) +
          "\n" +
          topic.pain
            .slice(0, 4)
            .map(
              (e) =>
                "> " +
                e.raw_evidence +
                "\n" +
                (input.sample ? tr("Illustrative comment", "虚构演示评论") : e.source_url),
            )
            .join("\n\n") +
          "\n" +
          (f && transcript
            ? f.segments
                .map(
                  (i) =>
                    "> " +
                    transcript.segments[i]!.text +
                    "\n" +
                    (transcript.origin === "sample"
                      ? tr("Illustrative transcript", "虚构演示字幕")
                      : transcriptLink(transcript.url, transcript.segments[i]!.start)),
                )
                .join("\n\n")
            : "") +
          "\n" +
          (f?.brief?.title || t(topic.nextTitle)) +
          "\n" +
          (f?.brief?.hook || t(topic.hook)) +
          "\n" +
          (
            f?.brief?.steps || [
              tr(
                "Review the cited request and the related video segment.",
                "核对引用的观众请求及相关视频片段。",
              ),
              ...(state.profile.minutes <= 30
                ? [
                    tr(
                      "Record one focused clarification or demonstration for this audience.",
                      "面向目标观众录制一段聚焦的补充说明或演示。",
                    ),
                  ]
                : topic.outline.map(t)),
              tr(
                "Use your selected equipment and check that the explanation is readable and audible.",
                "使用所选设备，检查讲解是否清楚可读、可听。",
              ),
            ]
          )
            .map((s, i) => i + 1 + ". " + s)
            .join("\n") +
          "\n" +
          (f?.brief?.check || t(topic.test))
        );
      })
      .join("\n\n") +
    "\n\n" +
    tr(
      "Transcript matching does not measure visuals, audio quality, retention or causal impact.",
      "字幕核对不等于分析画面、音质、留存或因果效果。",
    ) +
    "\n\n## " +
    tr("Tracked next steps", "跟踪中的行动") +
    "\n\n" +
    state.tasks
      .filter((t) => t.study_url === canonicalVideoUrl(input.post.url))
      .map(
        (t) =>
          t.title +
          "\n" +
          (zh ? { planned: "计划中", published: "已发布", reviewed: "已复盘" }[t.status] : t.status) +
          "\n" +
          (t.followup_url || tr("No follow-up attached", "尚未关联后续视频")) +
          "\n" +
          t.baseline_count +
          "/" +
          t.baseline_total,
      )
      .join("\n\n")
  );
}

export function CreatorWorkbench({
  input,
  studies,
  aiAvailable,
  onEvidence,
  onOpenStudy,
  commentAnalysis,
  hasAIReport = false,
}: {
  input: VideoStudyInput;
  studies: VideoStudyInput[];
  aiAvailable: boolean;
  onEvidence: (id: string) => void;
  onOpenStudy: (id: string) => void;
  commentAnalysis?: ReactNode;
  hasAIReport?: boolean;
}) {
  const { language, t } = useLocale(),
    zh = language === "zh",
    tr = (en: string, cn: string) => (zh ? cn : en);
  const [initial] = useState(readCreatorWorkflow),
    [state, setState] = useState(initial.state),
    [message, setMessage] = useState(initial.warning),
    [busy, setBusy] = useState(false),
    [reading, setReading] = useState(false);
  const url = canonicalVideoUrl(input.post.url),
    topics = creatorTopics(input),
    audience = audienceEvidence(input),
    labels = coverageLabels(language);
  const [target, setTarget] = useState(url),
    [reference, setReference] = useState(""),
    [raw, setRaw] = useState(""),
    [fileName, setFileName] = useState(""),
    [full, setFull] = useState(false),
    [selected, setSelected] = useState(topics[0]?.id || "");
  const epoch = useRef(0),
    fileEpoch = useRef(0),
    abort = useRef<AbortController | null>(null);
  const transcript = state.transcripts[url],
    fingerprint = creatorFingerprint(input, transcript, state.profile) + language,
    findings = currentCoverage(input, state, language),
    audit = state.audits[url];
  const candidates = studies.filter(
      (s) => s.sample === input.sample && canonicalVideoUrl(s.post.url) !== url,
    ),
    referenceInput = candidates.find((s) => s.id === reference),
    referenceTranscript = referenceInput
      ? state.transcripts[canonicalVideoUrl(referenceInput.post.url)]
      : undefined,
    referenceFindings = referenceInput ? currentCoverage(referenceInput, state, language) : [];
  const chosen = topics.find((c) => c.id === selected) || topics[0],
    finding = findings.find((f) => f.topic_id === chosen?.id),
    savedTasks = state.tasks.filter((t) => t.study_url === url);
  useEffect(() => {
    const sync = () => setState(readCreatorWorkflow().state);
    window.addEventListener("gaplens:creator-workflow", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("gaplens:creator-workflow", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  useEffect(() => {
    epoch.current++;
    abort.current?.abort();
    setBusy(false);
    return () => {
      epoch.current++;
      abort.current?.abort();
    };
  }, [fingerprint]);
  useEffect(() => {
    fileEpoch.current++;
    setRaw("");
    setFileName("");
    setFull(state.transcripts[target]?.coverage === "full");
    setReading(false);
  }, [target]);
  useEffect(
    () => () => {
      fileEpoch.current++;
    },
    [],
  );
  function persist(next: CreatorWorkflowState) {
    try {
      const saved = saveCreatorWorkflow(next);
      setState(saved);
      return true;
    } catch {
      setMessage(
        tr(
          "Storage is full or unavailable. Export a backup before changing more studies. Your previous saved data is retained.",
          "存储已满或不可用。请先导出备份；之前保存的数据已保留。",
        ),
      );
      return false;
    }
  }
  function profile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const profile: CreatorProfile = {
      audience: String(f.get("audience") || "").trim(),
      goal: String(f.get("goal") || "").trim(),
      minutes: Number(f.get("minutes")),
      equipment: String(f.get("equipment")) as CreatorProfile["equipment"],
    };
    if (persist({ ...state, profile }))
      setMessage(
        tr(
          "Creator settings saved. New briefs use these constraints.",
          "已保存创作者设置，新的方案会采用这些制作条件。",
        ),
      );
  }
  function saveTranscript(event: FormEvent) {
    event.preventDefault();
    try {
      const segments = parseCreatorTranscript(raw),
        targetInput =
          target === url ? input : candidates.find((s) => canonicalVideoUrl(s.post.url) === target);
      if (!targetInput) throw Error("Choose a saved video for this transcript.");
      const value: CreatorTranscript = {
        url: target,
        segments,
        coverage: full ? "full" : "excerpt",
        origin: targetInput.sample ? "sample" : "upload",
        label: fileName || tr("Pasted transcript", "粘贴的字幕"),
        saved_at: new Date().toISOString(),
      };
      if (persist({ ...state, transcripts: { ...state.transcripts, [target]: value } })) {
        setRaw("");
        setMessage(
          tr(
            "Transcript saved. Keyword matches remain candidates until reviewed.",
            "字幕已保存；关键词命中只作为候选片段，仍需核对。",
          ),
        );
      }
    } catch (e) {
      setMessage(errorText(e));
    }
  }
  function errorText(e: unknown) {
    const text = e instanceof Error ? e.message : "The review could not finish.";
    return zh
      ? t(text) === text
        ? "操作未完成。请检查字幕格式、视频来源及本地模型连接；现有报告已保留。"
        : t(text)
      : text;
  }
  async function readFile(file?: File) {
    const token = ++fileEpoch.current;
    if (!file) return;
    setReading(true);
    try {
      if (!/\.(srt|vtt|txt)$/i.test(file.name) || file.size > 1000000)
        throw Error("Use an SRT, VTT or TXT file smaller than 1 MB.");
      const text = await file.text();
      parseCreatorTranscript(text);
      if (token !== fileEpoch.current) return;
      setRaw(text);
      setFull(false);
      setFileName(file.name);
    } catch (e) {
      if (token === fileEpoch.current) setMessage(errorText(e));
    } finally {
      if (token === fileEpoch.current) setReading(false);
    }
  }
  async function publicCaptions() {
    const token = ++fileEpoch.current;
    setReading(true);
    setMessage("");
    try {
      const u = new URL(target),
        id = u.hostname === "www.youtube.com" ? u.searchParams.get("v") : null;
      if (!id) throw Error("Public caption lookup currently supports YouTube videos only.");
      const r = await fetch("/api/creator/transcript", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_id: id }),
        signal: AbortSignal.timeout(27000),
      });
      const b = await readApi(r);
      if (token !== fileEpoch.current) return;
      if (!r.ok)
        throw Error(b.error || "Public captions are unavailable. Paste or import a transcript instead.");
      if (!validCreatorTranscript(b) || canonicalVideoUrl(b.url) !== target)
        throw Error("The returned transcript does not match this video.");
      if (
        persist({
          ...readCreatorWorkflow().state,
          transcripts: { ...readCreatorWorkflow().state.transcripts, [target]: b },
        })
      ) {
        setFull(false);
        setMessage(
          tr(
            "Public captions imported as an excerpt. Verify completeness before marking them as full.",
            "公开字幕已按片段导入，请核对完整性后再标记为完整字幕。",
          ),
        );
      }
    } catch (e) {
      if (token === fileEpoch.current) setMessage(errorText(e));
    } finally {
      if (token === fileEpoch.current) setReading(false);
    }
  }
  function loadDemo() {
    setFull(false);
    setTarget(url);
    const v: CreatorTranscript = {
      url,
      coverage: "excerpt",
      origin: "sample",
      label: "Illustrative transcript",
      saved_at: new Date().toISOString(),
      segments: [
        {
          start: 0,
          end: 15,
          text: "This is an illustrative portfolio tutorial transcript, not a transcript of a real video.",
        },
        {
          start: 15,
          end: 45,
          text: "Download the starter files from the project resources. Open index.html and the stylesheet.",
        },
        {
          start: 45,
          end: 110,
          text: "We build the desktop layout first. Adjust the grid and typography in the stylesheet.",
        },
        {
          start: 110,
          end: 140,
          text: "For the mobile layout, change the grid to one column below the breakpoint.",
        },
        {
          start: 140,
          end: 160,
          text: "Deployment and hosting are outside this example. The publishing steps are not shown.",
        },
      ],
    };
    persist({ ...state, transcripts: { ...state.transcripts, [url]: v } });
    setMessage(
      tr(
        "Illustrative transcript loaded. It is not source evidence. Review the candidate segments or use your own transcript.",
        "已载入虚构字幕，不能作为真实证据。请核对候选片段或导入自己的字幕。",
      ),
    );
  }
  async function reviewWithAI() {
    if (!transcript || input.sample) return;
    const token = ++epoch.current,
      controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setMessage("");
    try {
      const ids = new Set(
        topics.flatMap((c) => [...c.pain.slice(0, 4), ...c.related.slice(0, 2)].map((s) => s.id)),
      );
      const evidence = { ...input, signals: input.signals.filter((s) => ids.has(s.id)).slice(0, 60) };
      const r = await fetch("/api/creator/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ input: evidence, transcript, profile: state.profile, language }),
      });
      const b = await readApi(r);
      if (token !== epoch.current) return;
      if (!r.ok) throw Error(b.error || "AI coverage review could not finish.");
      const checked = validateCoverageFindings(b.findings, input, transcript).map((f) => ({
        ...f,
        reviewer: "ai" as const,
      }));
      const nextAudit: CreatorAudit = {
        fingerprint,
        findings: checked,
        method: "ai",
        model: String(b.model || "Claude").slice(0, 180),
      };
      persist({
        ...readCreatorWorkflow().state,
        audits: { ...readCreatorWorkflow().state.audits, [url]: nextAudit },
      });
      setMessage(
        tr(
          "AI review saved. Open the original comments and transcript excerpts before accepting the plan.",
          "AI 核对已保存，请查看原评论及字幕片段后再采纳方案。",
        ),
      );
    } catch (e) {
      if (token === epoch.current && !(e instanceof Error && e.name === "AbortError"))
        setMessage(errorText(e));
    } finally {
      if (token === epoch.current) setBusy(false);
    }
  }
  function manual(event: FormEvent<HTMLFormElement>, topicId: string) {
    event.preventDefault();
    if (!transcript) return;
    const f = new FormData(event.currentTarget),
      segment = String(f.get("segment")),
      topic = topics.find((t) => t.id === topicId)!;
    try {
      const checked = validateCoverageFindings(
        [
          {
            topic_id: topicId,
            state: String(f.get("state")),
            reason: String(f.get("reason")).trim(),
            evidence_ids: topic.pain.slice(0, 8).map((e) => e.id),
            segments: segment === "" ? [] : [Number(segment)],
          },
        ],
        input,
        transcript,
      );
      const others = findings.filter((f) => f.topic_id !== topicId);
      if (
        persist({
          ...state,
          audits: {
            ...state.audits,
            [url]: {
              fingerprint,
              findings: [
                ...others,
                ...checked.map((f) => ({
                  ...f,
                  reviewer: input.sample ? ("sample" as const) : ("manual" as const),
                })),
              ],
              method: input.sample ? "sample" : "manual",
              model: "",
            },
          },
        })
      )
        setMessage(tr("Review saved with the supplied transcript evidence.", "核对结果及其字幕依据已保存。"));
    } catch (e) {
      setMessage(errorText(e));
    }
  }
  function track() {
    if (!chosen) return;
    if (savedTasks.some((t) => t.topic_id === chosen.id)) {
      setMessage(tr("This request is already in your tracker.", "这个问题已经在跟踪列表中。"));
      return;
    }
    const title = finding?.brief?.title || t(chosen.nextTitle);
    if (persist({ ...state, tasks: [createCreatorTask(input, chosen.id, title), ...state.tasks] }))
      setMessage(
        tr(
          "Next step saved. Attach the follow-up study after publishing.",
          "行动已保存，发布后可关联后续视频研究。",
        ),
      );
  }
  const equipment = {
    screen: tr("Screen recording", "录屏"),
    phone: tr("Phone camera", "手机拍摄"),
    studio: tr("Studio setup", "工作室设备"),
  };
  const scope = (value?: CreatorTranscript) =>
    !value
      ? tr("No transcript", "未提供字幕")
      : value.coverage === "full"
        ? tr("Declared complete", "声明为完整字幕")
        : tr("Excerpt only", "仅字幕片段");
  function snippet(value: CreatorTranscript, index: number) {
    const segment = value.segments[index]!;
    return (
      <blockquote key={index}>
        <p data-original>{segment.text}</p>
        {value.origin === "sample" ? (
          <small>
            {tr("Illustrative transcript", "虚构演示字幕")} {timestampLabel(segment.start)}
          </small>
        ) : (
          <a href={transcriptLink(value.url, segment.start)} target="_blank" rel="noreferrer">
            {segment.start === null
              ? tr("Open source video", "打开来源视频")
              : timestampLabel(segment.start) + " ↗"}
          </a>
        )}
      </blockquote>
    );
  }
  const productionBrief = chosen && (
    <article className="cw-production-brief" id="creator-production-draft" tabIndex={-1}>
      <p className="s-kicker">
        {finding?.brief
          ? tr("AI production draft", "AI 制作草案")
          : tr("Production draft", "制作草案")}
      </p>
      <label>
        {tr("Priority request", "优先处理的请求")}
        <select value={chosen.id} onChange={(e) => setSelected(e.target.value)}>
          {topics.map((c) => (
            <option key={c.id} value={c.id}>
              {t(c.title)}
            </option>
          ))}
        </select>
      </label>
      <h4>{finding?.brief?.title || t(chosen.nextTitle)}</h4>
      <p className="cw-brief-metric">
        <strong>{chosen.pain.length}</strong> / {audience.length}{" "}
        {tr("audience comments support this request", "条样本内观众评论提出此请求")}{" "}
        <button type="button" onClick={() => onEvidence(chosen.pain[0]!.id)}>
          {tr("Read the supporting comment", "查看支持原文")} ↗
        </button>
      </p>
      <EvidenceCitations records={chosen.pain} onEvidence={onEvidence} />
      <p className="cw-state-note">
        {labels[finding?.state || "pending"]} · {state.profile.minutes} {tr("minutes available", "分钟可用")}{" "}
        · {equipment[state.profile.equipment]}
      </p>
      {finding?.state === "covered" ? (
        <p>
          {tr(
            "The supplied transcript already addresses this topic. Start with chapter navigation or a clarification before filming a duplicate explanation.",
            "提供的字幕已说明该主题，优先考虑章节导航或补充说明，避免重复拍摄。",
          )}
        </p>
      ) : finding?.state === "partial" ? (
        <p>
          {tr(
            "Clarify the part the transcript leaves incomplete. Keep the existing explanation as context.",
            "针对字幕中解释不完整的部分补充，保留原有讲解作为上下文。",
          )}
        </p>
      ) : finding?.state === "not_found" ? (
        <p>
          {tr(
            "This topic was not located in the supplied full transcript. Check the video visuals before deciding it needs a new explanation.",
            "完整字幕中未找到该主题；决定补拍前，还需查看相关画面。",
          )}
        </p>
      ) : (
        <p>
          {tr(
            "Check whether the original video answers this request before choosing an edit or follow-up.",
            "选择修改或补拍前，先确认原视频是否已经回答这个请求。",
          )}
        </p>
      )}
      <p>
        <strong>{tr("Audience", "目标观众")}:</strong>{" "}
        {state.profile.audience || tr("Set the audience in creator settings", "请在创作者设置中填写")}{" "}
        {state.profile.goal && (
          <>
            <br />
            <strong>{tr("Goal", "目标")}:</strong> {state.profile.goal}
          </>
        )}
      </p>
      <h5>{tr("Opening", "开头")}</h5>
      <p>{finding?.brief?.hook || t(chosen.hook)}</p>
      <h5>{tr("Production steps", "制作步骤")}</h5>
      <ol>
        {(
          finding?.brief?.steps || [
            tr(
              "Review the cited request and the related video segment.",
              "核对引用的观众请求及相关视频片段。",
            ),
            ...(state.profile.minutes <= 30
              ? [
                  tr(
                    "Record one focused clarification or demonstration for this audience.",
                    "面向目标观众录制一段聚焦的补充说明或演示。",
                  ),
                ]
              : chosen.outline.map(t)),
            tr(
              state.profile.equipment === "screen"
                ? "Use screen recording with readable commands and labels."
                : state.profile.equipment === "phone"
                  ? "Use a phone-friendly demonstration and check speech clarity."
                  : "Keep conditions consistent and label the comparison setup.",
              state.profile.equipment === "screen"
                ? "采用录屏，并保证命令与标注清楚可读。"
                : state.profile.equipment === "phone"
                  ? "采用手机可完成的演示，并检查人声清晰度。"
                  : "保持测试条件一致，明确标注对照设置。",
            ),
          ]
        ).map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      <h5>{tr("How to check the result", "如何核验效果")}</h5>
      <p>{finding?.brief?.check || t(chosen.test)}</p>
      <button type="button" className="s-primary" onClick={track}>
        {tr("Track this next step", "跟踪这项行动")} ＋
      </button>
      <p className="cw-method">
        {tr(
          "A proposed experiment, not a prediction of views or retention.",
          "这是待验证的实验，不预测播放量或留存。",
        )}
      </p>
    </article>
  );
  return (
    <section
      className="cw-workbench"
      id="study-production"
      aria-label={tr("Creator production plan", "创作者制作方案")}
    >
      <div className="cw-heading">
        <div>
          <p className="s-kicker">
            {tr("REQUESTS · COVERAGE · PRODUCTION", "观众请求 · 内容核对 · 制作方案")}
          </p>
          <h3>{tr("Your next video, planned.", "下一支视频的制作方案")}</h3>
          <p>
            {tr(
              "Choose one practical change, grounded in your audience’s comments.",
              "基于观众原话，选择一项改进开始制作。",
            )}
          </p>
        </div>
        {savedTasks.length > 0 && (
          <a href="#cw-tracker">
            {tr("Your action tracker", "行动跟踪")} <span>{savedTasks.length}</span> ↓
          </a>
        )}
      </div>
      <dl className="r-kpi-strip" aria-label={tr("Creator briefing metrics", "创作者简报指标")}>
        <div>
          <dt>{tr("Audience sample", "观众样本")}</dt>
          <dd>{audience.length}</dd>
          <small>{tr("Creator comments excluded", "不含创作者评论")}</small>
        </div>
        <div>
          <dt>{tr("Request themes", "请求主题")}</dt>
          <dd>{topics.length}</dd>
          <small>{tr("Grounded in comments", "均有评论依据")}</small>
        </div>
        <div>
          <dt>{tr("Coverage reviewed", "已核对内容覆盖")}</dt>
          <dd>{findings.filter((f) => f.state !== "pending").length}<span> / {topics.length}</span></dd>
          <small>{tr("Against supplied transcript", "依据所提供的字幕")}</small>
        </div>
        <div>
          <dt>{tr("Tracked actions", "跟踪行动")}</dt>
          <dd>{savedTasks.length}</dd>
          <small>{tr("For this video", "对应当前视频")}</small>
        </div>
      </dl>
      {topics.length > 0 && (
        <section className="cw-insights" aria-label={tr("Audience requests and content hooks", "观众请求与内容切入点")}>
          <div className="r-section-heading">
            <div>
              <p className="s-kicker">{tr("FROM EVIDENCE TO AN EDIT", "从原文到改进")}</p>
              <h4>{tr("The requests worth a closer look.", "值得进一步核对的请求。")}</h4>
            </div>
            <span>{tr("Proposed content hooks · verify coverage first", "候选内容切入点 · 先核对已有内容")}</span>
          </div>
          <div className="r-insight-grid cw-insight-grid">
            {topics.slice(0, 3).map((topic, i) => (
              <article className="r-insight-card" key={topic.id} data-selected={chosen?.id === topic.id}>
                <div className="r-card-meta">
                  <span>{tr("Audience request", "观众请求")} {String(i + 1).padStart(2, "0")}</span>
                  <strong>{topic.pain.length}<small> / {audience.length}</small></strong>
                </div>
                <h4>{t(topic.title)}</h4>
                <p>{t(topic.detail)}</p>
                <div className="r-content-hook">
                  <span>{tr("Content hook to test", "待验证的内容切入点")}</span>
                  <p>{t(topic.hook)}</p>
                </div>
                <EvidenceCitations records={topic.pain} onEvidence={onEvidence} />
                <button
                  type="button"
                  className="r-card-action"
                  onClick={() => {
                    setSelected(topic.id);
                    const draft = document.getElementById("creator-production-draft");
                    const drawer = draft?.closest("details");
                    if (drawer) drawer.open = true;
                    draft?.scrollIntoView?.({ block: "start" });
                    draft?.focus({ preventScroll: true });
                  }}
                >
                  {tr("Build this brief", "制定这份方案")} ↗
                </button>
              </article>
            ))}
          </div>
        </section>
      )}
      <details className="cw-settings">
        <summary>
          {tr("Creator settings", "创作者设置")}{" "}
          <span>
            {state.profile.audience ||
              tr("Set your audience and production constraints", "设置观众及制作条件")}
          </span>
        </summary>
        <form key={JSON.stringify(state.profile)} className="cw-profile" onSubmit={profile}>
          <label>
            {tr("Audience", "目标观众")}
            <input
              name="audience"
              defaultValue={state.profile.audience}
              maxLength={180}
              placeholder={tr("e.g. beginners using Windows", "例如：使用 Windows 的初学者")}
            />
          </label>
          <label>
            {tr("Goal for this channel", "频道目标")}
            <input
              name="goal"
              defaultValue={state.profile.goal}
              maxLength={240}
              placeholder={tr(
                "e.g. help students finish their first project",
                "例如：帮助学生完成第一个项目",
              )}
            />
          </label>
          <label>
            {tr("Production time available", "可用制作时间")}
            <select name="minutes" defaultValue={state.profile.minutes}>
              {[15, 30, 60, 120].map((n) => (
                <option key={n} value={n}>
                  {n} {tr("minutes", "分钟")}
                </option>
              ))}
            </select>
          </label>
          <label>
            {tr("Available equipment", "可用设备")}
            <select name="equipment" defaultValue={state.profile.equipment}>
              {Object.entries(equipment).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button type="submit">{tr("Save creator settings", "保存创作者设置")}</button>
        </form>
      </details>
      {commentAnalysis}
      {message && (
        <p className="cw-message" role="status">
          {zh ? t(message) : message}
        </p>
      )}
      <details className="cw-transcript">
        <summary>
          {tr("Optional: verify video coverage with a transcript", "可选：通过字幕核对视频内容")}{" "}
          <span>{scope(transcript)}</span>
        </summary>
        <p>
          {tr(
            "Import SRT, VTT or TXT, or paste the full transcript in one step. Original wording stays unchanged. Subtitle text does not describe everything visible in a video.",
            "导入 SRT、VTT、TXT，或一次性粘贴字幕。保留原文；字幕不代表视频中的全部画面信息。",
          )}
        </p>
        <label>
          {tr("Transcript belongs to", "字幕对应的视频")}
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label={tr("Transcript video", "字幕对应视频")}
          >
            <option value={url}>{input.sample ? t(input.name) : input.name}</option>
            {candidates.map((s) => (
              <option key={s.id} value={canonicalVideoUrl(s.post.url)}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <div className="cw-source-tools">
          <a href={target} target="_blank" rel="noreferrer">
            {tr("Open video and its transcript", "打开视频及字幕")} ↗
          </a>
          {input.sample ? (
            <button type="button" onClick={loadDemo}>
              {tr("Load illustrative transcript", "载入虚构演示字幕")}
            </button>
          ) : (
            <button type="button" disabled={reading} onClick={() => void publicCaptions()}>
              {tr("Try public captions", "尝试读取公开字幕")}
            </button>
          )}
          <label>
            {tr("Import subtitle file", "导入字幕文件")}
            <input
              type="file"
              accept=".srt,.vtt,.txt"
              onChange={(e) => {
                void readFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <form onSubmit={saveTranscript}>
          <label>
            {tr("Paste transcript", "粘贴字幕")}
            <textarea
              aria-label={tr("Transcript text", "字幕原文")}
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                setFull(false);
              }}
              maxLength={250000}
              rows={5}
              placeholder={tr("00:00 Introduction\n00:15 The first step...", "00:00 开场\n00:15 第一步……")}
            />
          </label>
          <label className="cw-checkbox">
            <input type="checkbox" checked={full} onChange={(e) => setFull(e.target.checked)} />
            {tr(
              "I checked that this is the complete transcript for this video",
              "我已核对：这是该视频的完整字幕",
            )}
          </label>
          <button type="submit" disabled={!raw.trim() || reading}>
            {reading ? tr("Reading…", "读取中…") : tr("Save transcript", "保存字幕")}
          </button>
        </form>
        {state.transcripts[target] && (
          <p className="cw-method">
            {state.transcripts[target]!.label} · {state.transcripts[target]!.segments.length}{" "}
            {tr("segments", "个片段")} · {scope(state.transcripts[target])}
          </p>
        )}
        <div className="cw-audit-toolbar">
          <div>
            <strong>{tr("What did the video actually cover?", "视频实际覆盖了什么？")}</strong>
            <p>
              {tr(
                "Keyword matches suggest places to inspect. They do not establish that a question was answered.",
                "关键词只用于定位候选片段，不代表问题已经得到回答。",
              )}
            </p>
          </div>
          <button
            type="button"
            className="s-primary"
            disabled={!transcript || !topics.length || busy || input.sample || !aiAvailable}
            onClick={() => void reviewWithAI()}
          >
            {busy ? tr("Reviewing transcript…", "正在核对字幕…") : tr("AI coverage review", "AI 内容核对")}
          </button>
          {busy && (
            <button
              type="button"
              onClick={() => {
                epoch.current++;
                abort.current?.abort();
                setBusy(false);
              }}
            >
              {tr("Cancel", "取消")}
            </button>
          )}
        </div>
        {!transcript && (
          <p className="cw-method">
            {tr(
              "Only this optional coverage check needs a transcript. Generate your AI comment report above without one.",
              "只有这项可选内容核对需要字幕。上方的 AI 评论报告无需字幕即可生成。",
            )}
          </p>
        )}
        {input.sample && (
          <p className="cw-method">
            {tr(
              "Illustrative demo: use the sample transcript and manual review to explore. Live AI coverage is reserved for source-backed studies.",
              "虚构演示：可使用演示字幕和人工核对体验流程。AI 内容核对仅用于有真实来源的研究。",
            )}
          </p>
        )}
        {!aiAvailable && !input.sample && (
          <p className="cw-method">
            {tr(
              "AI review needs the signed-in local demo device. Import and manual review work without a model connection.",
              "AI 核对需要已登录模型的本地演示设备；字幕导入和人工核对可独立使用。",
            )}
          </p>
        )}
        {audit && findings.length === 0 && (
          <p className="cw-method">
            {tr(
              "Saved review is out of date for these comments, settings, transcript or language. Review again before using it.",
              "评论、设置、字幕或语言已变化，旧核对不再应用；请重新核对。",
            )}
          </p>
        )}
        {!topics.length && (
          <p>
            {tr(
              "No specific audience request was identified. Read the originals before proposing changes.",
              "当前未识别到具体观众请求，请先查看原评论。",
            )}
          </p>
        )}
      </details>
      {productionBrief &&
        (hasAIReport ? (
          <details className="cw-alternative-plan">
            <summary>
              {tr("Plan from another comment theme", "从其他评论主题制定方案")}
            </summary>
            {productionBrief}
          </details>
        ) : (
          productionBrief
        ))}
      <details className="cw-coverage-details">
        <summary>
          {tr("Inspect topic coverage and evidence", "查看各主题的覆盖与证据")}{" "}
          <span>
            {topics.length} {tr("topics", "个主题")}
          </span>
        </summary>
        <div className="cw-coverage-list">
          {topics.map((topic) => {
            const f = findings.find((f) => f.topic_id === topic.id),
              matches = transcriptCandidates(topic.id, transcript);
            return (
              <article key={topic.id}>
                <div className="cw-topic-heading">
                  <h4>{t(topic.title)}</h4>
                  <span className={"cw-state " + (f?.state || "pending")}>
                    {labels[f?.state || "pending"]}
                  </span>
                </div>
                <p className="cw-method">
                  {topic.pain.length} / {audience.length}{" "}
                  {tr("audience comments in this sample", "条样本内观众评论")}{" "}
                  {f
                    ? "· " +
                      tr(
                        (f.reviewer || audit?.method) === "ai"
                          ? "AI checked"
                          : (f.reviewer || audit?.method) === "sample"
                            ? "Illustrative review"
                            : "Human reviewed",
                        (f.reviewer || audit?.method) === "ai"
                          ? "AI 核对"
                          : (f.reviewer || audit?.method) === "sample"
                            ? "演示核对"
                            : "人工核对",
                      )
                    : ""}
                </p>
                <p>
                  {f?.reason ||
                    tr(
                      "A request appears in the comments. Coverage has not been verified.",
                      "评论中出现了这个请求，视频覆盖情况尚未核实。",
                    )}
                </p>
                <div className="cw-evidence-buttons">
                  <EvidenceCitations records={topic.pain} onEvidence={onEvidence} />
                </div>
                {transcript && (
                  <details>
                    <summary>{tr("Transcript evidence and review", "字幕依据与核对")}</summary>
                    {f?.segments.length ? (
                      f.segments.map((i) => snippet(transcript, i))
                    ) : matches.length ? (
                      <>
                        <p>{tr("Candidate excerpts, not verified answers", "候选片段，尚未确认已回答")}</p>
                        {matches.map((m) => snippet(transcript, m.index))}
                      </>
                    ) : (
                      <p>
                        {tr(
                          "No keyword candidate was located. This does not prove the video omitted the topic.",
                          "未定位到关键词片段，不能据此断定视频未讲到这个问题。",
                        )}
                      </p>
                    )}
                    <form
                      className="cw-review-form"
                      key={fingerprint + topic.id + f?.state}
                      onSubmit={(e) => manual(e, topic.id)}
                    >
                      <label>
                        {tr("Your review", "你的核对结论")}
                        <select name="state" defaultValue={f?.state || "pending"}>
                          {Object.entries(labels).map(([id, label]) => (
                            <option
                              key={id}
                              value={id}
                              disabled={id === "not_found" && transcript.coverage !== "full"}
                            >
                              {label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {tr("Supporting transcript segment", "支持这一结论的字幕片段")}
                        <select name="segment" defaultValue={f?.segments[0] ?? ""}>
                          <option value="">{tr("No supporting segment", "暂无支持片段")}</option>
                          {transcript.segments.map((s, i) => (
                            <option key={i} value={i}>
                              {timestampLabel(s.start) || String(i + 1)} · {s.text.slice(0, 85)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {tr("Reason for this conclusion", "核对依据")}
                        <textarea
                          name="reason"
                          required
                          maxLength={1200}
                          defaultValue={f?.reason || ""}
                          rows={2}
                        />
                      </label>
                      <button type="submit">{tr("Save human review", "保存人工核对")}</button>
                    </form>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      </details>
      <details className="cw-reference">
        <summary>{tr("Compare coverage with a reference video", "与参考视频对照内容覆盖")}</summary>
        <label>
          {tr("Reference study", "参考视频研究")}
          <select value={reference} onChange={(e) => setReference(e.target.value)}>
            <option value="">{tr("Choose a saved study", "选择已保存的研究")}</option>
            {candidates.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        {referenceInput ? (
          <>
            <p>
              {tr(
                "Each column uses its own comments and transcript. Missing data stays unknown.",
                "每列采用各自的评论和字幕；缺少材料时保留未知状态。",
              )}
            </p>
            <div className="cw-table-scroll">
              <table>
                <caption>{tr("Audience request and transcript coverage", "观众请求与字幕覆盖")}</caption>
                <thead>
                  <tr>
                    <th>{tr("Topic", "主题")}</th>
                    <th>{input.name}</th>
                    <th>{referenceInput.name}</th>
                  </tr>
                </thead>
                <tbody>
                  {topics.map((topic) => {
                    const a = findings.find((f) => f.topic_id === topic.id),
                      b = referenceFindings.find((f) => f.topic_id === topic.id),
                      referenceTopic = creatorTopics(referenceInput).find((c) => c.id === topic.id);
                    return (
                      <tr key={topic.id}>
                        <th scope="row">{t(topic.title)}</th>
                        <td>
                          <strong>{labels[a?.state || "pending"]}</strong>
                          <small>{topic.pain.length} / {audience.length} {tr("audience comments", "条观众评论")}</small>
                          <EvidenceCitations records={topic.pain} onEvidence={onEvidence} limit={2} />
                          {a &&
                            transcript &&
                            a.segments.map((i) => <div key={i}>{snippet(transcript, i)}</div>)}
                        </td>
                        <td>
                          <strong>{labels[b?.state || "pending"]}</strong>
                          <small>
                            {referenceTopic
                              ? referenceTopic.pain.length + " / " + audienceEvidence(referenceInput).length
                              : tr("No matching request in this sample", "本样本未识别到同类请求")}
                          </small>
                          {referenceTopic && <EvidenceCitations records={referenceTopic.pain} limit={2} />}
                          {b &&
                            referenceTranscript &&
                            b.segments.map((i) => <div key={i}>{snippet(referenceTranscript, i)}</div>)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <button type="button" onClick={() => onOpenStudy(referenceInput.id)}>
              {tr("Review reference study", "核对参考视频研究")} ↗
            </button>
            <a href={referenceInput.post.url} target="_blank" rel="noreferrer">
              {tr("Open reference video", "打开参考视频")} ↗
            </a>
          </>
        ) : (
          <p>
            {tr(
              "Save a related video study, import its transcript above and review it to build this comparison.",
              "先保存相关视频研究，在上方导入它的字幕并完成核对，即可在这里对照。",
            )}
          </p>
        )}
      </details>
      <section id="cw-tracker" className="cw-tracker">
        <h4>{tr("Your action tracker", "行动跟踪")}</h4>
        <p>
          {tr(
            "Attach a saved follow-up study after publishing. Compare requests within each captured sample, without claiming causation.",
            "发布后关联已保存的后续研究，比较各自样本中的请求变化，不将变化直接归因于建议。",
          )}
        </p>
        {!savedTasks.length && (
          <p>{tr("Choose one request above to start tracking.", "在上方选择一个请求，开始跟踪。")}</p>
        )}
        {savedTasks.map((task) => {
          const followup = studies.find((s) => canonicalVideoUrl(s.post.url) === task.followup_url),
            comparison = followupComparison(task, followup);
          return (
            <article key={task.id}>
              <h5>{task.title}</h5>
              <div className="cw-tracker-controls">
                <label>
                  {tr("Status", "状态")}
                  <select
                    value={task.status}
                    onChange={(e) =>
                      persist({
                        ...state,
                        tasks: state.tasks.map((t) =>
                          t.id === task.id ? { ...t, status: e.target.value as typeof task.status } : t,
                        ),
                      })
                    }
                  >
                    {(["planned", "published", "reviewed"] as const).map((id, i) => (
                      <option key={id} value={id}>
                        {tr(["Planned", "Published", "Reviewed"][i]!, ["计划中", "已发布", "已复盘"][i]!)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {tr("Follow-up study", "后续视频研究")}
                  <select
                    value={followup?.id || ""}
                    onChange={(e) => {
                      const selected = studies.find((s) => s.id === e.target.value);
                      persist({
                        ...state,
                        tasks: state.tasks.map((t) =>
                          t.id === task.id
                            ? { ...t, followup_url: selected ? canonicalVideoUrl(selected.post.url) : "" }
                            : t,
                        ),
                      });
                    }}
                  >
                    <option value="">
                      {tr("Attach after analyzing the follow-up video", "分析后续视频后再关联")}
                    </option>
                    {candidates.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  onClick={() => persist({ ...state, tasks: state.tasks.filter((t) => t.id !== task.id) })}
                >
                  {tr("Remove action", "移除行动")}
                </button>
              </div>
              {comparison ? (
                <p className="cw-followup">
                  <strong>
                    {comparison.before} / {comparison.beforeTotal}
                  </strong>{" "}
                  {tr("before", "原样本")}　
                  <strong>
                    {comparison.after} / {comparison.afterTotal}
                  </strong>{" "}
                  {tr("follow-up", "后续样本")}
                  <small>
                    {tr(
                      "Matching request comments / audience comments. Different samples and collection dates limit comparison. Zero matches does not prove resolution.",
                      "同类请求评论数／观众评论数。采集时间和样本不同，比较存在限制；零命中不等于问题已解决。",
                    )}
                  </small>
                </p>
              ) : (
                <small>
                  {tr("Original baseline:", "原始基线：")} {task.baseline_count} / {task.baseline_total}
                </small>
              )}
            </article>
          );
        })}
      </section>
    </section>
  );
}
