import {ProductAdvice} from './ProductAdvice';
import { useEffect, useRef, useState, type FormEvent } from "react";
import { readApi } from "./api-json";
import {
  canonicalVideoUrl,
  createCreatorInsights,
  rankByUsefulness,
  triageFingerprint,
  isCommentTriage,
  type CommentTriage,
  isSocialStudy,
  identifyFeedbackLink,
  mergePastedFeedback,
  parseCreatorWorkflow,
  parseWorkspace,
  safeSourceUrl,
} from "@gaplens/core";
import {
  createPastedRecord,
  recordsToSignals,
  uploadedFeedbackRecords,
  parseCommentClipboard,
  type FeedbackUploadRow,
} from "@gaplens/adapters";
import type { EvidenceSignal, SocialStudy, Workspace } from "@gaplens/types";
import { FeedbackPasteFields } from "./FeedbackPasteFields";
import { loadWorkspace, saveWorkspace, importWorkspace } from "./workspace-storage";
import {
  verifiedReview,
  verifiedTranslations,
  verifiedContextSummary,
  VERIFIED_REVIEW_URL,
} from "./verified-review";
import { EXAMPLES, CREATOR_EXAMPLES, exampleStudy } from "./studio-examples";
import { useLocale, LanguagePicker } from "./i18n";
import { VideoComparison, CommentSynopsis, ProblemTree, NextVideoBriefs } from "./VideoComparison";
import { readTriageMap, saveTriage } from "./comment-triage-storage";
import type { VideoStudyInput } from "@gaplens/core";
import { researchAppendix } from "./research-export";
import { PdfExportButton } from './PdfExportButton';
import { creatorBrief } from './pdf-brief';
import { creatorMarkdown } from "./creator-export";
import { GuideBook } from "./GuideBook";
import { CreatorWorkbench, creatorWorkflowMarkdown } from "./CreatorWorkbench";
import { JointAnalysisPanel } from "./JointAnalysis";
import { readJointAnalysis } from "./joint-storage";
import {
  commentReportContext,
  readCommentReport,
  saveCommentReport,
  validateCommentReport,
} from "./comment-report-storage";
import { readCreatorWorkflow, saveCreatorWorkflow } from "./creator-workflow-storage";
import { ReportOutline } from "./ReportOutline";
import { ExtensionCapture, isExtensionContext } from "./ExtensionCapture";
import youtubeSnapshot from "./youtube-snapshot.json";
import { DecisionBrief, ReferenceVideos, MarketWorkbench, Highlight } from "./CompetitionKit";
import { StudioIllustration } from "./StudioIllustration";
import { LensIntro } from "./intro/LensIntro";
import { ThemeToggle } from "./ThemeToggle";
import { LensSpecimen } from "./intro/LensSpecimen";
import { replayIntro } from "./intro/controller";
import { decideIntro } from "./intro/policy";
import { applyDialogOrigin, installWorkspaceMotion, markReturn } from "./motion/workspace";
import { installGlass } from "./motion/glass";
import { PlatformIntake, type PlatformConnection } from "./PlatformIntake";
import { AIModelPanel, useAccountReturn } from "./AIModelPanel";
import {
  credentialFor,
  patchConnection,
  resolveAIRoute,
  updateAISettings,
  useAISettings,
  type AccountCapabilities,
  type AIRoute,
  type PlanCapability,
} from "./ai-accounts";
import { LiveCaseStudies } from "./LiveCaseStudies";
import { ProductReport } from "./ProductReport";
import { CompetitorResearch } from "./CompetitorResearch";
import { analyzeWithPageClaude, usePageClaude } from "./page-ai";

type Connection = PlatformConnection;
const savedStudyKey = "gaplens:social-studies:v2";
function studyMap(value: unknown): Record<string, SocialStudy> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return Object.create(null);
  return Object.assign(
    Object.create(null),
    Object.fromEntries(
      Object.entries(value as Record<string, SocialStudy>).filter(([, s]) => isSocialStudy(s)),
    ),
  );
}
function readStudies(): Record<string, SocialStudy> {
  try {
    return studyMap(JSON.parse(localStorage.getItem(savedStudyKey) || "{}"));
  } catch {
    return Object.create(null);
  }
}
function readableSource(source: string) {
  return source === "Douyin" ? "Douyin (China)" : source === "Xiaohongshu" ? "Xiaohongshu / RED" : source;
}
function normalizedInput(value: string) {
  const text = value.trim();
  return /^https?:\/\//i.test(text) ? text : "https://" + text;
}
function setExampleRoute(kind?: "demo" | "example", id?: string) {
  const route = new URL(window.location.href);
  route.searchParams.delete("demo");
  route.searchParams.delete("example");
  route.searchParams.delete("compare");
  route.searchParams.delete("guide");
  if (kind && id) route.searchParams.set(kind, id);
  window.history.replaceState(null, "", route.pathname + route.search + route.hash);
}
function reveal(id: string) {
  requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView?.({
      block: "start",
      behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    }),
  );
}
const format = (n: number) =>
  new Intl.NumberFormat("en", {
    notation: n >= 10000 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(n);
function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d={diagonal ? "M5 19 19 5M5 5h14v14" : "M4 12h16m-6-6 6 6-6 6"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
export function SocialStudio() {
  const { t, localize, language } = useLocale();
  const [workflow, setWorkflow] = useState<"product" | "creator">(() => {
    try { return new URL(location.href).searchParams.get("workflow") === "product" ||
      (!location.search && localStorage.getItem("gaplens:workflow") === "product") ? "product" : "creator"; }
    catch { return "creator"; }
  });
  useEffect(() => { try { localStorage.setItem("gaplens:workflow", workflow); } catch {} }, [workflow]);
  function chooseWorkflow(next: "product" | "creator") {
    setWorkflow(next);
    setMode("single");
    const route = new URL(location.href);
    if (next === "product") route.searchParams.set("workflow", "product");
    else route.searchParams.delete("workflow");
    history.replaceState(null, "", route.pathname + route.search + route.hash);
  }
  function openCase(id: string) {
    const productCase = ["earbuds", "subscription", "skincare", "community", "airpods", "competitors"].includes(id);
    chooseWorkflow(productCase ? "product" : "creator");
    if (id === "competitors") {
      setExampleRoute();
      setActive(workspace.competitors.find((c) => ["motion", "sunsama", "todoist", "notion"].includes(c.id))?.id || "");
      reveal("study");
    }
    else if (id === "airpods") openVerified();
    else if (id === "youtube") openYouTubeSnapshot();
    else if (id === "comparison") {
      setExampleRoute();
      const route = new URL(location.href);
      route.searchParams.set("compare", "demo");
      history.replaceState(null, "", route.pathname + route.search);
      setMode("compare");
      reveal("comparison-start");
    } else demo(id);
  }
  const [mode, setMode] = useState<"single" | "compare">(() => {
    try {
      return new URL(location.href).searchParams.get("compare") === "demo" ||
        localStorage.getItem("gaplens:creator-mode") === "compare"
        ? "compare"
        : "single";
    } catch {
      return "single";
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("gaplens:creator-mode", mode);
    } catch {}
  }, [mode]);
  const [initial] = useState(loadWorkspace);
  const [workspace, setWorkspace] = useState(initial.workspace);
  const [studies, setStudies] = useState(readStudies);
  const [active, setActive] = useState(() => {
    try {
      const saved = localStorage.getItem("gaplens:studio-active") || "";
      return initial.workspace.competitors.some((c) => c.id === saved) ? saved : "";
    } catch {
      return "";
    }
  });
  const [url, setUrl] = useState("");
  const [target, setTarget] = useState("");
  const [goal, setGoal] = useState("");
  const [accessCheck, setAccessCheck] = useState<SocialStudy | null>(null);
  const [uploadRequest, setUploadRequest] = useState(0);
  const [intakeReset, setIntakeReset] = useState(0);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState(
    initial.warning ? "Saved data could not be read. Your original storage has not been overwritten." : "",
  );
  const [panel, setPanel] = useState<"connections" | "library" | "extension" | "guide" | "ai" | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  /** null = still checking; false = this page has no GapLens service (static preview or stopped server). */
  const [serviceOnline, setServiceOnline] = useState<boolean | null>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent | MouseEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest?.(".s-header"))
        setMenuOpen(false);
    };
    document.addEventListener("keydown", close);
    document.addEventListener("click", close);
    return () => {
      document.removeEventListener("keydown", close);
      document.removeEventListener("click", close);
    };
  }, [menuOpen]);
  const [accounts, setAccounts] = useState<AccountCapabilities | null>(null);
  const [plan, setPlan] = useState<PlanCapability | null>(null);
  const [aiNotice, setAiNotice] = useState("");
  const aiSettings = useAISettings();
  const pageClaude = usePageClaude();
  const [connections, setConnections] = useState<Connection[]>([]);
  const [providers, setProviders] = useState<{ id: string; configured: boolean; model: string }[]>([]);
  const [original, setOriginal] = useState<EvidenceSignal | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadRows, setUploadRows] = useState<FeedbackUploadRow[]>([]);
  const [raw, setRaw] = useState("");
  const [uploadReading, setUploadReading] = useState(false);
  const [uploadKey, setUploadKey] = useState(0);
  const [feedbackUrl, setFeedbackUrl] = useState(() => {
    try {
      const id = localStorage.getItem("gaplens:studio-active");
      return (
        studies[id || ""]?.post.url ||
        initial.workspace.competitors.find((c) => c.id === id)?.feedback_url ||
        ""
      );
    } catch {
      return "";
    }
  });
  const [notice, setNotice] = useState("");
  const youtubeLive = connections.some((c) => c.platform === "YouTube" && c.configured);
  const [autoModelFor, setAutoModelFor] = useState("");
  const [triageMap, setTriageMap] = useState(readTriageMap);
  const [triagePhase, setTriagePhase] = useState<"" | "sorting">("");
  const [triageMessage, setTriageMessage] = useState("");
  const [sharedPreview, setSharedPreview] = useState(() => location.hostname.endsWith(".workers.dev"));
  const localClaude = !sharedPreview && providers.some((p) => p.id === "claude-local" && p.configured);
  const serverAI = !sharedPreview && providers.some((p) => p.id !== "claude-local" && p.configured);
  const aiRoute: AIRoute | { kind: "server"; label: string; limit: number } | null =
    resolveAIRoute(aiSettings, { localClaude, pageClaude, plan }) ||
    (serverAI && !aiSettings.choice ? { kind: "server", label: "Server AI", limit: 30 } : null);
  useAccountReturn(language, (message) => {
    setAiNotice(message);
    setPanel("ai");
  });
  const [modelStatus, setModelStatus] = useState<
    "idle" | "saved" | "running" | "success" | "error" | "cancelled"
  >("idle");
  const [modelMessage, setModelMessage] = useState("");
  const [modelSeconds, setModelSeconds] = useState(0);
  const [modelGeneratedAt, setModelGeneratedAt] = useState("");
  const [modelBusy, setModelBusy] = useState(false);
  const [modelResult, setModelResult] = useState<
    { title: string; rationale: string; next_step: string; evidence_ids: string[] }[]
  >([]);
  const [modelName, setModelName] = useState("");
  const [modelReviewed, setModelReviewed] = useState(0);
  const modelFlight = useRef(false);
  const run = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const latest = useRef(workspace);
  latest.current = workspace;
  const product = workspace.competitors.find((c) => c.id === active);
  const planningIds = ["motion", "sunsama", "todoist", "notion"];
  const scopedCompetitors = workspace.competitors.filter(c => planningIds.includes(active)
    ? planningIds.includes(c.id) : c.id === active || c.category === product?.category);
  const scopedIds = new Set(scopedCompetitors.map(c => c.id));
  const productWorkspace = { ...workspace, competitors: scopedCompetitors, signals: workspace.signals.filter(s => scopedIds.has(s.competitor_id)) };
  function commitProduct(next: Workspace) {
    const current = latest.current;
    commit({ ...current, builder_profile: next.builder_profile,
      competitors: [...current.competitors.filter(c => !scopedIds.has(c.id)), ...next.competitors],
      signals: [...current.signals.filter(s => !scopedIds.has(s.competitor_id)), ...next.signals] });
    return "";
  }

  const study = studies[active];
  const records = workspace.signals.filter((s) => s.competitor_id === active);
  const real = records.filter((s) => s.provenance !== "sample");
  const used = real.length ? real : records;
  const triage = triageMap[active] || null;
  const insight = createCreatorInsights(used, study?.post, triage);
  const sample = insight.sample;
  const top = insight.top;
  const [evidenceView, setEvidenceView] = useState<"all" | "friction" | "questions" | "requests" | "other">(
    "all",
  );
  const [evidenceQuery, setEvidenceQuery] = useState("");
  const [originalsExpanded, setOriginalsExpanded] = useState(false);
  const categoryRecords =
    evidenceView === "all"
      ? used
      : evidenceView === "friction"
        ? insight.pain
        : insight.behaviors[evidenceView].map((match) => match.record);
  const originalRecords = categoryRecords.filter((s) =>
    (s.raw_evidence + " " + (s.author_id || "")).toLowerCase().includes(evidenceQuery.trim().toLowerCase()),
  );
  useEffect(() => {
    setEvidenceView("all");
    setEvidenceQuery("");
  }, [active]);
  useEffect(() => {
    setOriginalsExpanded(false);
  }, [active, evidenceView, evidenceQuery]);
  const [libraryQuery, setLibraryQuery] = useState("");
  const library = workspace.competitors.filter(
    (c) =>
      studies[c.id] || workspace.signals.some((s) => s.competitor_id === c.id && s.provenance !== "sample"),
  );
  const matchingStudies = library.filter((c) =>
    (c.name + " " + (studies[c.id]?.post.platform || "") + " " + c.category)
      .toLowerCase()
      .includes(libraryQuery.toLowerCase()),
  );
  useEffect(() => {
    try {
      localStorage.setItem("gaplens:studio-active", active);
    } catch {}
  }, [active]);
  useEffect(() => {
    if (new URL(location.href).searchParams.get("guide") === "1") setPanel("guide");
    const id = new URL(window.location.href).searchParams.get("demo");
    if (id && [...CREATOR_EXAMPLES, ...EXAMPLES].some((e) => e.id === id)) demo(id);
    else if (new URL(window.location.href).searchParams.get("example") === "youtube") openYouTubeSnapshot();
    else if (new URL(window.location.href).searchParams.get("example") === "airpods") openVerified();
  }, []);
  useEffect(() => {
    if (isExtensionContext()) return;
    const refresh = () => {
      if (document.hidden) return;
      void fetch("/api/capabilities")
        .then((r) => {
          if (!r.ok) throw Error("Connection status unavailable");
          return r.json();
        })
        .then((b) => {
          setConnections(b.social || []);
          setProviders(b.providers || []);
          setAccounts(b.accounts || null);
          setPlan(b.plan || null);
          setSharedPreview(b.deployment?.mode === "shared-preview");
          setServiceOnline(true);
        })
        .catch(() => setServiceOnline(false));
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      controller.current?.abort();
      run.current++;
    };
  }, []);
  useEffect(() => {
    if (product && !used.length && study) {
      setAccessCheck(study);
      setUrl(study.post.url);
      setUploadRequest((n) => n + 1);
      setActive("");
    }
  }, []);
  useEffect(() => installWorkspaceMotion(), []);
  useEffect(() => installGlass(), []);
  // Mobile menu: lock the page behind it, close with Esc, a tap outside, or a wider viewport.
  useEffect(() => {
    if (!menuOpen) return;
    const root = document.documentElement;
    root.classList.add("s-menu-open");
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    const wide = window.matchMedia?.("(min-width: 861px)");
    const onWide = () => { if (wide?.matches) setMenuOpen(false); };
    window.addEventListener("keydown", key);
    wide?.addEventListener?.("change", onWide);
    return () => {
      root.classList.remove("s-menu-open");
      window.removeEventListener("keydown", key);
      wide?.removeEventListener?.("change", onWide);
    };
  }, [menuOpen]);
  useEffect(() => {
    if (!busy) return;
    const start = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [busy]);
  useEffect(() => {
    if (!panel && !original) return;
    returnFocus.current = document.activeElement as HTMLElement;
    dialogRef.current?.showModal();
    applyDialogOrigin(dialogRef.current);
    return () => {
      dialogRef.current?.close();
      returnFocus.current?.focus();
      markReturn(returnFocus.current);
    };
  }, [panel, original]);
  useEffect(() => {
    let previous = JSON.stringify(readCreatorWorkflow().state.profile);
    const changed = () => {
      const next = JSON.stringify(readCreatorWorkflow().state.profile);
      if (next === previous) return;
      previous = next;
      if (modelFlight.current) {
        run.current++;
        controller.current?.abort();
        modelFlight.current = false;
        setModelBusy(false);
      }
      clearModel();
    };
    window.addEventListener("gaplens:creator-workflow", changed);
    window.addEventListener("storage", changed);
    return () => {
      window.removeEventListener("gaplens:creator-workflow", changed);
      window.removeEventListener("storage", changed);
    };
  }, []);
  useEffect(() => {
    if (!modelBusy) return;
    const started = Date.now();
    const timer = setInterval(() => setModelSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [modelBusy]);
  function closePanel() {
    setPanel(null);
    const route = new URL(location.href);
    route.searchParams.delete("guide");
    history.replaceState(null, "", route.pathname + route.search + route.hash);
  }
  function openGuide() {
    const route = new URL(location.href);
    route.searchParams.set("guide", "1");
    history.replaceState(null, "", route.pathname + route.search);
    setPanel("guide");
  }
  function commit(next: Workspace) {
    const checked = parseWorkspace(next);
    latest.current = checked;
    setWorkspace(checked);
    const warning = saveWorkspace(checked);
    if (warning) setNotice("Browser storage is full. Export a backup to keep this study.");
  }
  function updateStudies(next: Record<string, SocialStudy>) {
    setStudies(studyMap(next));
    try {
      localStorage.setItem(savedStudyKey, JSON.stringify(next));
    } catch {
      setNotice("Post context could not be saved. Comments remain available in this session.");
    }
  }
  function activate(id: string) {
    if (!workspace.signals.some((s) => s.competitor_id === id)) {
      const pending = studies[id];
      if (pending) {
        setMode("single");
        closePanel();
        setAccessCheck(pending);
        setUrl(pending.post.url);
        setUploadRequest((n) => n + 1);
        setActive("");
        reveal("research-link");
        return;
      }
    }
    setAccessCheck(null);
    setMode("single");
    setExampleRoute();
    run.current++;
    controller.current?.abort();
    setBusy(false);
    modelFlight.current = false;
    setModelBusy(false);
    setActive(id);
    clearModel();
    setUploadRows([]);
    setUploadReading(false);
    setRaw("");
    setUploadKey((k) => k + 1);
    setNotice("");
    setError("");
    setUploadOpen(false);
    closePanel();
    setFeedbackUrl(
      studies[id]?.post.url ||
        workspace.competitors.find((c) => c.id === id)?.feedback_url ||
        workspace.competitors.find((c) => c.id === id)?.website ||
        "",
    );
    reveal("study");
  }
  function clearModel() {
    setModelStatus("idle");
    setModelMessage("");
    setModelGeneratedAt("");
    setModelResult([]);
    setModelName("");
    setModelReviewed(0);
  }
  function startNewVideo() {
    run.current++;
    controller.current?.abort();
    modelFlight.current = false;
    setModelBusy(false);
    setBusy(false);
    setActive("");
    setMode("single");
    chooseWorkflow("creator");
    setAccessCheck(null);
    setUrl("");
    setTarget("");
    setGoal("");
    setNotice("");
    setError("");
    setUploadOpen(false);
    setExampleRoute();
    closePanel();
    setUploadRequest(0);
    setIntakeReset((n) => n + 1);
    requestAnimationFrame(() => {
      const input = document.getElementById("research-link");
      input?.scrollIntoView?.({ block: "center", behavior: "auto" });
      input?.focus({ preventScroll: true });
    });
  }
  function demo(id: string) {
    setAccessCheck(null);
    setMode("single");
    setExampleRoute("demo", id);
    run.current++;
    controller.current?.abort();
    setBusy(false);
    modelFlight.current = false;
    setModelBusy(false);
    const d = exampleStudy(id);
    const current = latest.current;
    commit({
      ...current,
      competitors: [d.product, ...current.competitors.filter((c) => c.id !== d.product.id)],
      signals: [...current.signals.filter((s) => s.competitor_id !== d.product.id), ...d.signals],
    });
    updateStudies({ ...studies, [d.product.id]: d.study });
    setActive(d.product.id);
    setUploadOpen(false);
    setFeedbackUrl("");
    clearModel();
    setError("");
    setNotice("");
    setUploadKey((k) => k + 1);
    setUploadRows([]);
    setUploadReading(false);
    setRaw("");
    reveal("study");
  }
  function openVerified() {
    setMode("single");
    setExampleRoute("example", "airpods");
    run.current++;
    controller.current?.abort();
    setBusy(false);
    modelFlight.current = false;
    setModelBusy(false);
    const id =
      latest.current.competitors.find((c) => c.website === VERIFIED_REVIEW_URL)?.id ||
      "studio-verified-airpods";
    const competitor = {
      id,
      name: "AirPods 4 vs AirPods Pro 3",
      website: VERIFIED_REVIEW_URL,
      category: "Consumer tech",
      tracking: false,
      feedback_url: VERIFIED_REVIEW_URL,
    };
    const current = latest.current;
    const incoming = recordsToSignals("Bilibili", verifiedReview.records, id, "connector");
    commit({
      ...current,
      competitors: [competitor, ...current.competitors.filter((c) => c.id !== id)],
      signals: mergePastedFeedback(current.signals, incoming),
    });
    updateStudies({ ...studies, [id]: verifiedReview });
    setActive(id);
    setFeedbackUrl(VERIFIED_REVIEW_URL);
    setUploadOpen(false);
    setUploadRows([]);
    setUploadReading(false);
    setRaw("");
    setUploadKey((k) => k + 1);
    clearModel();
    setError("");
    setNotice("");
    reveal("study");
  }
  function openYouTubeSnapshot() {
    const snapshot = youtubeSnapshot as SocialStudy;
    setMode("single");
    setExampleRoute("example", "youtube");
    run.current++;
    controller.current?.abort();
    setBusy(false);
    modelFlight.current = false;
    setModelBusy(false);
    const id =
      latest.current.competitors.find(
        (c) => canonicalVideoUrl(c.website) === canonicalVideoUrl(snapshot.post.url),
      )?.id || "studio-youtube-snapshot";
    const competitor = {
      id,
      name: snapshot.post.title,
      website: snapshot.post.url,
      feedback_url: snapshot.post.url,
      category: "YouTube learning",
      tracking: false,
    };
    const current = latest.current;
    const incoming = recordsToSignals("YouTube", snapshot.records, id, "connector");
    commit({
      ...current,
      competitors: [competitor, ...current.competitors.filter((c) => c.id !== id)],
      signals: mergePastedFeedback(current.signals, incoming),
    });
    updateStudies({ ...studies, [id]: snapshot });
    setActive(id);
    setFeedbackUrl(snapshot.post.url);
    setAccessCheck(null);
    setUploadOpen(false);
    clearModel();
    setError("");
    setNotice("");
    reveal("study");
  }
  async function analyzeLink(event?: FormEvent, inputOverride?: string, targetOverride?: string) {
    event?.preventDefault();
    const input = normalizedInput(inputOverride || url);
    if (!safeSourceUrl(input) || identifyFeedbackLink(input).source === "Other") {
      setError("Paste a supported social post or video link, including its platform domain.");
      return;
    }
    if (serviceOnline === false && !isExtensionContext()) {
      // No service to collect from: keep the link and move straight to the paste path.
      setAccessCheck(null);
      setUrl(input);
      setNotice("");
      setError(
        "This preview can't fetch comments from a link. The link is kept — paste the comments below and your report opens right here.",
      );
      setUploadRequest((n) => n + 1);
      requestAnimationFrame(() => document.getElementById("intake-comments")?.focus());
      return;
    }
    setAccessCheck(null);
    const token = ++run.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    modelFlight.current = false;
    setModelBusy(false);
    setElapsed(0);
    setError("");
    setNotice("");
    try {
      const response = isExtensionContext()
        ? null
        : await fetch("/api/social/research", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: abort.signal,
            body: JSON.stringify({ url: input }),
          });
      const data = response
        ? await readApi(response)
        : {
            post: {
              platform: identifyFeedbackLink(input).source,
              url: input,
              title: target.trim() || "Creator video study",
              creator: "",
              description: "",
            },
            records: [],
            access: "upload_required",
            metadata_status: "unavailable",
            coverage: "Use loaded page comments or add your own sample. No remote collection was performed.",
            notices: [],
            fetched_at: new Date().toISOString(),
          };
      if (response && !response.ok) throw Error(data.error || "The link could not be analyzed.");
      if (token !== run.current) return;
      const result = data as SocialStudy;
      if (!isSocialStudy(result)) throw Error("The server returned an invalid study.");
      const current = latest.current;
      const existing = current.competitors.find(
        (c) =>
          canonicalVideoUrl(c.website) === canonicalVideoUrl(result.post.url) &&
          c.category !== "Illustrative demo",
      );
      const id = existing?.id || crypto.randomUUID();
      const name =
        targetOverride?.trim() ||
        target.trim() ||
        (result.metadata_status !== "collected" ? existing?.name : "") ||
        result.post.title.slice(0, 90) ||
        readableSource(result.post.platform) + " study";
      const competitor = {
        id,
        name,
        website: result.post.url,
        category: goal.trim() || (workflow === "product" ? "Product research" : "Creator video research"),
        tracking: false,
        feedback_url: result.post.url,
      };
      const incoming = recordsToSignals(result.post.platform, result.records, id, "connector");
      if (
        !incoming.length &&
        !current.signals.some((s) => s.competitor_id === id && s.provenance !== "sample")
      ) {
        setAccessCheck(result);
        if (result.post.platform !== "YouTube" || !youtubeLive) setUploadRequest((n) => n + 1);
        setUrl(result.post.url);
        setActive("");
        clearModel();
        setNotice("No comments were retrieved. Add the actual comments here to generate a report.");
        reveal("research-link");
        return;
      }
      setExampleRoute();
      commit({
        ...current,
        competitors: existing
          ? current.competitors.map((c) => (c.id === id ? competitor : c))
          : [competitor, ...current.competitors],
        signals: mergePastedFeedback(current.signals, incoming),
      });
      const previous = studies[id];
      const displayed =
        result.records.length === 0 &&
        previous &&
        current.signals.some((s) => s.competitor_id === id && s.provenance !== "sample")
          ? {
              ...previous,
              notices: [
                ...new Set([
                  ...previous.notices,
                  "Latest access check returned no new comments. Saved feedback and its original coverage are retained.",
                  ...result.notices,
                ]),
              ],
            }
          : result;
      updateStudies({ ...studies, [id]: displayed });
      setActive(id);
      setFeedbackUrl(result.post.url);
      setUploadOpen(!result.records.length);
      setUploadRows([]);
      setUploadReading(false);
      setRaw("");
      setUploadKey((k) => k + 1);
      clearModel();
      if (result.records.length) setAutoModelFor(id);
      reveal("study");
    } catch (e) {
      if (token === run.current && !(e instanceof Error && e.name === "AbortError")) {
        setError(
          e instanceof Error ? e.message : "The platform could not be reached. Retry or choose an example.",
        );
        setUploadRequest((n) => n + 1);
      }
    } finally {
      if (token === run.current) setBusy(false);
    }
  }
  function importComments(input: string, rows: FeedbackUploadRow[], useAI = false) {
    if (!safeSourceUrl(input) || identifyFeedbackLink(input).source === "Other") {
      setError("Paste a supported social post or video link, including its platform domain.");
      return false;
    }
    try {
      if (!rows.length || rows.length > 500) throw Error("Add between 1 and 500 comments.");
      const source = identifyFeedbackLink(input).source;
      const current = latest.current;
      const canonical = new URL(input).href;
      const existing = current.competitors.find(
        (c) =>
          canonicalVideoUrl(c.website) === canonicalVideoUrl(canonical) && c.category !== "Illustrative demo",
      );
      const id = existing?.id || crypto.randomUUID();
      const originals = uploadedFeedbackRecords(rows, canonical);
      const incoming = originals.flatMap((r) =>
        recordsToSignals(identifyFeedbackLink(r.url).source, [r], id, "manual"),
      );
      const merged = mergePastedFeedback(current.signals, incoming);
      const added = merged.length - current.signals.length;
      const context =
        accessCheck && canonicalVideoUrl(accessCheck.post.url) === canonicalVideoUrl(canonical)
          ? accessCheck
          : undefined;
      const competitor = {
        id,
        name: target.trim() || existing?.name || context?.post.title || source + " comment study",
        website: canonical,
        feedback_url: canonical,
        category: goal.trim() || existing?.category || (workflow === "product" ? "Product research" : "Creator video research"),
        tracking: false,
      };
      const previous = studies[id];
      const nextStudy: SocialStudy = previous || {
        post: context?.post || {
          platform: source,
          url: canonical,
          title: competitor.name,
          creator: "",
          description: "Comments supplied by the user. Post content has not been fetched.",
        },
        records: [],
        access: "collected",
        metadata_status: context?.metadata_status || "unavailable",
        coverage:
          "User-provided comments, analyzed in this browser. Unknown authors and publication dates stay unknown. This is not a complete platform sample.",
        notices: [],
        fetched_at: new Date().toISOString(),
      };
      run.current++;
      controller.current?.abort();
      setBusy(false);
      modelFlight.current = false;
      setModelBusy(false);
      clearModel();
      setError("");
      setAccessCheck(null);
      setExampleRoute();
      commit({
        ...current,
        competitors: existing
          ? current.competitors.map((c) => (c.id === id ? competitor : c))
          : [competitor, ...current.competitors],
        signals: merged,
      });
      updateStudies({ ...studies, [id]: nextStudy });
      setActive(id);
      setFeedbackUrl(canonical);
      setUploadOpen(false);
      setUploadRows([]);
      setRaw("");
      setUploadReading(false);
      setUploadKey((k) => k + 1);
      setNotice(
        added
          ? added + " comment" + (added === 1 ? "" : "s") + " added. Your analysis is ready."
          : "These comments are already saved. No duplicates were added.",
      );
      if (useAI) setAutoModelFor(id);
      reveal("study");
      return true;
    } catch (e) {
      setError(
        e instanceof Error ? t(e.message) : "Comments could not be imported. Check the file and source link.",
      );
      return false;
    }
  }
  const videoStudies: VideoStudyInput[] = library.map((c) => {
    const all = workspace.signals.filter((s) => s.competitor_id === c.id);
    const real = all.filter((s) => s.provenance !== "sample");
    const signals = real.length ? real : all;
    return {
      id: c.id,
      name: c.name,
      post: studies[c.id]?.post || {
        platform: signals[0]?.source || "Other",
        url: c.website,
        title: c.name,
        creator: "",
        description: "",
      },
      signals,
      sample: signals.length > 0 && signals.every((s) => s.provenance === "sample"),
      coverage: studies[c.id]?.coverage || "User-provided comments; original source links are preserved.",
      triage: triageMap[c.id] || null,
    };
  });
  const currentVideo =
    videoStudies.find((s) => s.id === active) ||
    (product
      ? {
          id: product.id,
          name: product.name,
          post: study?.post || {
            platform: used[0]?.source || "Other",
            url: product.website,
            title: product.name,
            creator: "",
            description: "",
          },
          signals: used,
          sample,
          coverage: study?.coverage || "User-provided comments; original source links are preserved.",
          triage,
        }
      : undefined);
  function saveVideoInputs(inputs: VideoStudyInput[]) {
    const current = latest.current;
    let competitors = [...current.competitors],
      signals = [...current.signals];
    const nextStudies = { ...studies };
    const saved = inputs.map((input) => {
      if (input.sample) return input;
      const existing = competitors.find(
        (c) => canonicalVideoUrl(c.website) === canonicalVideoUrl(input.post.url),
      );
      const id = existing?.id || crypto.randomUUID();
      const records = input.signals.map((s) => ({ ...s, competitor_id: id }));
      const c = {
        id,
        name: input.name,
        website: input.post.url,
        feedback_url: input.post.url,
        category: workflow === "product" ? "Product research" : "Creator video research",
        tracking: false,
      };
      competitors = existing ? competitors.map((p) => (p.id === id ? c : p)) : [c, ...competitors];
      signals = mergePastedFeedback(signals, records);
      nextStudies[id] = {
        post: input.post,
        records: [],
        access: records.length ? "collected" : "upload_required",
        metadata_status: input.post.creator ? "collected" : "unavailable",
        coverage: input.coverage,
        notices: [],
        fetched_at: new Date().toISOString(),
      };
      return { ...input, id, signals: signals.filter((s) => s.competitor_id === id) };
    });
    setExampleRoute();
    commit({ ...current, competitors, signals });
    updateStudies(nextStudies);
    return saved;
  }
  function captureStudy(input: VideoStudyInput) {
    const saved = saveVideoInputs([input])[0]!;
    run.current++;
    controller.current?.abort();
    setBusy(false);
    setActive(saved.id);
    setMode("single");
    setUploadOpen(false);
    setFeedbackUrl(saved.post.url);
    setNotice("Loaded comments captured. The creator report is ready.");
    reveal("study");
  }
  function addFeedback(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!product || uploadReading) return;
    const data = new FormData(event.currentTarget);
    try {
      const originals = [
        ...uploadedFeedbackRecords(uploadRows, feedbackUrl),
        ...(raw.trim()
          ? parseCommentClipboard(raw).map((row) =>
              createPastedRecord(
                row.text,
                feedbackUrl,
                String(data.get("published_date") || ""),
                String(data.get("feedback_author") || ""),
              ),
            )
          : []),
      ];
      if (!originals.length) return;
      const incoming = originals.flatMap((r) =>
        recordsToSignals(identifyFeedbackLink(r.url).source, [r], product.id, "manual"),
      );
      const current = latest.current;
      const merged = mergePastedFeedback(current.signals, incoming);
      const added = merged.length - current.signals.length;
      if (!added) {
        setNotice("These comments are already saved. No duplicates were added.");
        return;
      }
      run.current++;
      modelFlight.current = false;
      setModelBusy(false);
      commit({ ...current, signals: merged });
      setNotice(added + " comment" + (added === 1 ? "" : "s") + " added. The analysis has been updated.");
      setUploadRows([]);
      setUploadReading(false);
      setRaw("");
      setUploadKey((k) => k + 1);
      setUploadOpen(false);
      clearModel();
      if (aiRoute) setAutoModelFor(product.id);
      reveal("study");
    } catch (e) {
      setNotice(
        e instanceof Error ? t(e.message) : "Feedback could not be saved. Check the source URL and file.",
      );
    }
  }
  const commentContext = currentVideo
    ? commentReportContext(
        currentVideo,
        readCreatorWorkflow().state.profile,
        language,
        workflow === "product" ? "product:" + JSON.stringify(workspace.builder_profile || {}) : (goal || product?.category || ""),
      )
    : "";
  useEffect(() => {
    run.current++; controller.current?.abort(); modelFlight.current=false; setModelBusy(false);
    if (!currentVideo || sample) { clearModel(); return; }
    const saved = readCommentReport(commentContext, currentVideo);
    if (saved) {
      setModelResult(saved.recommendations);
      setModelName(saved.model);
      setModelReviewed(saved.reviewed);
      setModelGeneratedAt(saved.generated_at || "");
      setModelStatus("saved");
    } else clearModel();
  }, [commentContext, sharedPreview]);
  function toggleUpload() {
    if (!uploadOpen) reveal("report-comment-intake");
    setUploadOpen((v) => !v);
    setUploadRows([]);
    setRaw("");
    setUploadReading(false);
    setUploadKey((k) => k + 1);
  }
  function download(name: string, content: string, type: string) {
    const objectUrl = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }
  function exportStudy() {
    if (!product || !currentVideo) return;
    const text =
      creatorMarkdown(
        currentVideo,
        t,
        language === "en" && study?.post.platform === "Bilibili" && study?.mode === "snapshot"
          ? verifiedTranslations
          : {},
        researchAppendix(currentVideo, language),
      ) +
      creatorWorkflowMarkdown(currentVideo, readCreatorWorkflow().state, language, t) +
      (modelResult.length
        ? "\n## " +
          t("AI recommendations") +
          " · " +
          modelName +
          "\n\n" +
          modelResult
            .map(
              (r) =>
                "### " +
                r.title +
                "\n" +
                r.rationale +
                "\n\n" +
                r.next_step +
                "\n\n" +
                r.evidence_ids
                  .map((id) => {
                    const e = used.find((s) => s.id === id);
                    return e ? "> " + e.raw_evidence + "\n" + e.source_url : "";
                  })
                  .join("\n"),
            )
            .join("\n\n")
        : "");
    download(
      "GapLens-" + product.name.replace(/[^a-zA-Z0-9_-]/g, "-") + "-" + language + ".md",
      text,
      "text/markdown;charset=utf-8",
    );
  }

  const lastModelLanguage = useRef(language);
  useEffect(() => {
    if (lastModelLanguage.current === language) return;
    lastModelLanguage.current = language;
    if (active && real.length && !sample) {
      run.current++;
      controller.current?.abort();
      modelFlight.current = false;
      setModelBusy(false);
      clearModel();
      setAutoModelFor(active);
    }
  }, [language]);
  useEffect(() => {
    if (autoModelFor && autoModelFor === active && real.length && aiRoute) {
      setAutoModelFor("");
      if (!currentVideo || !readCommentReport(commentContext, currentVideo)) void enrich();
    }
  }, [autoModelFor, active, providers, aiRoute?.label]);
  async function enrich(refresh = false) {
    if (modelFlight.current) return;
    const route = aiRoute;
    if (!route) {
      setAiNotice("");
      setPanel("ai");
      return;
    }
    const limit = route.limit;
    const token = ++run.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    modelFlight.current = true;
    setModelBusy(true);
    setModelSeconds(0);
    setModelStatus("running");
    setModelMessage("");
    setNotice("");
    let timedOut = false;
    const timeout = setTimeout(
      () => {
        timedOut = true;
        abort.abort();
      },
      route.kind === "page" ? 240000 : 300000,
    );
    try {
      const profile = workflow === "product" ? {
        workflow:"product",
        ...workspace.builder_profile,
        focus:workspace.gaps.find(g=>g.id===workspace.builder_profile?.focus)?.title || workspace.builder_profile?.focus || goal || product?.category,
        product:{name:product?.name,url:product?.website},
        constraints:workspace.builder_profile?.constraints || "Validate one small product experiment using captured comments only",
      } : {
        ...readCreatorWorkflow().state.profile,
        audience: readCreatorWorkflow().state.profile.audience || "Audience of this video",
        video: {
          title: product?.name,
          creator: study?.post.creator,
          description: study?.post.description,
          url: study?.post.url,
        },
        focus: goal || product?.category,
        constraints: "Use only the captured source evidence",
      };
      // 1. Creator studies: let the AI sort every captured comment first (questions, requests, problems),
      //    so the counts and themes reflect what viewers actually ask for, not keyword matches.
      let labels = workflow === "product" ? undefined : triage?.labels;
      const audienceReal = real.filter((s) => s.author_role !== "creator");
      const fingerprint = triageFingerprint(audienceReal);
      if (workflow !== "product" && (route.kind === "local" || route.kind === "user") && audienceReal.length && (refresh || triage?.fingerprint !== fingerprint)) {
        setTriagePhase("sorting");
        setTriageMessage("");
        try {
          const sortRouting =
            route.kind === "user"
              ? { provider: "user", credential: await credentialFor(route.connection) }
              : { provider: "claude-local" };
          const ranked = rankByUsefulness(audienceReal, (s) => s.raw_evidence).slice(0, 500);
          const response = await fetch("/api/triage", {
            method: "POST",
            signal: abort.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...sortRouting,
              language,
              video: { title: study?.post.title || product?.name, creator: study?.post.creator, description: study?.post.description },
              signals: ranked.map((s) => ({ id: s.id, raw_evidence: s.raw_evidence.replace(/\s+/g, " ").trim().slice(0, 320), author_role: s.author_role })),
            }),
          });
          const sorted = await readApi(response);
          if (!response.ok) throw Error(sorted.error || "AI comment sorting failed.");
          if (token !== run.current) return;
          // The triage covers the most informative comments when a study holds more than the AI can read.
          const made: CommentTriage = {
            version: 1,
            model: route.kind === "user" ? t(route.label) : t("Claude Code · local subscription"),
            generated_at: new Date().toISOString(),
            reviewed: sorted.reviewed,
            fingerprint,
            labels: sorted.labels,
            themes: sorted.themes,
          };
          if (!isCommentTriage(made)) throw Error("The AI sorting could not be checked against the comments.");
          setTriageMap((map) => saveTriage(map, active, made));
          labels = made.labels;
        } catch (e) {
          if (token !== run.current || (e instanceof Error && e.name === "AbortError" && !timedOut)) throw e;
          setTriageMessage(
            (e instanceof Error ? e.message : "AI comment sorting failed.") + " " + t("Counts use the rule-based sorting."),
          );
        } finally {
          setTriagePhase("");
        }
      }
      // 2. Recommendations read the most useful comments first, not simply the first ones captured.
      const evidence = rankByUsefulness(audienceReal, (s) => s.raw_evidence, labels, (s) => s.id).slice(0, limit);
      let b: any;
      if (route.kind === "page") {
        const page = await analyzeWithPageClaude(evidence, profile, {
          language,
          refresh,
          signal: abort.signal,
        });
        b = {
          model: page.model,
          analyzed_count: page.analyzed_count,
          result: { recommendations: page.recommendations },
        };
      } else {
        const routing =
          route.kind === "user"
            ? { provider: "user", credential: await credentialFor(route.connection) }
            : route.kind === "plan"
              ? { provider: "plan", pass: aiSettings.pass }
              : { provider: route.kind === "local" ? "claude-local" : "auto" };
        const response = await fetch("/api/analyze", {
          method: "POST",
          signal: abort.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...routing, refresh, language, signals: evidence, profile }),
        });
        b = await readApi(response);
        if (!response.ok) {
          // A rejected key, exhausted credit or unavailable model switches that connection off, as promised in the panel.
          if (route.kind === "user" && ["auth", "quota", "model"].includes(b.reason)) {
            patchConnection(route.connection.id, {
              status: "failed",
              error: b.error,
              checked_at: new Date().toISOString(),
            });
            updateAISettings((s) => (s.choice === "conn:" + route.connection.id ? { ...s, choice: "" } : s));
          }
          throw Error(b.error || "Model analysis failed.");
        }
      }
      if (token !== run.current || !currentVideo) return;
      const modelLabel =
        route.kind === "user" || route.kind === "page"
          ? t(route.label)
          : route.kind === "plan"
            ? "GapLens AI · DeepSeek V4 Flash"
            : (b.provider
                ? (b.provider === "claude-local"
                    ? t("Claude Code · local subscription")
                    : b.provider === "qwen"
                      ? "Qwen"
                      : "DeepSeek") + " / "
                : "") + b.model;
      const generatedAt = new Date().toISOString(),
        report = validateCommentReport(
          {
            model: modelLabel,
            generated_at: generatedAt,
            reviewed:
              b.analyzed_count || Math.min(real.filter((s) => s.author_role !== "creator").length, limit),
            recommendations: b.result?.recommendations,
          },
          currentVideo,
        );
      try {
        saveCommentReport(commentContext, report, currentVideo);
      } catch {
        setModelMessage("AI report is ready, but browser storage is full. Export the brief to keep it.");
      }
      setModelResult(report.recommendations);
      setModelReviewed(report.reviewed);
      setModelName(modelLabel);
      setModelGeneratedAt(generatedAt);
      setModelStatus("success");
      reveal(workflow === "product" ? "product-ai-advice" : "study-ai-report");
    } catch (e) {
      if (token === run.current) {
        setModelStatus("error");
        setModelMessage(
          timedOut
            ? "AI analysis timed out. Your saved report is retained. Please retry."
            : e instanceof Error
              ? e.message
              : "Model analysis unavailable.",
        );
      }
    } finally {
      clearTimeout(timeout);
      if (token === run.current) {
        modelFlight.current = false;
        setModelBusy(false);
      }
    }
  }
  function cancelModel() {
    run.current++;
    controller.current?.abort();
    modelFlight.current = false;
    setModelBusy(false);
    setModelStatus("cancelled");
    setModelMessage("AI generation cancelled. Your previous report and comments are retained.");
  }

  async function restore(file?: File) {
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw Error("Backup files must be 5 MB or smaller.");
      const contents = await file.text();
      const parsed = JSON.parse(contents);
      const bundled = parsed?.format === "gaplens-social-backup-v1";
      const next = importWorkspace(bundled ? JSON.stringify(parsed.workspace) : contents);
      const workflow =
        bundled && parsed.creatorWorkflow ? parseCreatorWorkflow(parsed.creatorWorkflow) : undefined;
      if (workflow) saveCreatorWorkflow(workflow);
      setExampleRoute();
      commit(next);
      if (bundled) updateStudies(studyMap(parsed.studies));
      setActive("");
      setMode("single");
      closePanel();
      setNotice("Workspace restored. Your studies are available in the local library.");
    } catch {
      setNotice("This backup could not be read. Your current workspace was not changed.");
    }
  }
  const evidenceButton = (s: EvidenceSignal) => {
    const translation =
      language === "en" && study?.post.platform === "Bilibili" && study?.mode === "snapshot"
        ? verifiedTranslations[s.source_record_id]
        : undefined;
    const shown = translation || s.raw_evidence;
    return (
      <button className="s-evidence" key={s.id} data-evidence-id={s.id} onClick={() => setOriginal(s)}>
        <span className="s-evidence-label">
          {s.provenance === "sample"
            ? "ILLUSTRATIVE COMMENT"
            : translation
              ? "CURATED ENGLISH TRANSLATION"
              : s.author_role === "creator"
                ? "CREATOR COMMENT"
                : "SOURCE COMMENT"}{" "}
          <Arrow diagonal />
        </span>
        <p data-original>
          <Highlight text={shown.length > 300 ? shown.slice(0, 300) + "…" : shown} />
        </p>
        <small>
          <span data-original>
            {s.provenance === "sample"
              ? t("Sample participant") + " " + s.author_id?.match(/\d+$/)?.[0]
              : s.author_id || t("Unknown author")}
          </span>{" "}
          · {s.timestamp.slice(0, 10) || "Date unknown"}
        </small>
      </button>
    );
  };
  const info = (study?.post.title || "") + " " + (study?.post.description || "");
  const tags = [...new Set(info.match(/#[\p{L}\p{N}_]+/gu) || [])].slice(0, 8);
  return localize(
    <div
      data-release="research-workbench-2026-10-21"
      className={
        "studio " +
        (mode === "compare" ? "is-comparing" : product && used.length > 0 && !busy ? "has-report" : "")
      }
    >
      <LensIntro />
      <a
        className="skip-link"
        href={
          mode === "compare" ? "#comparison-start" : product && used.length > 0 ? "#study" : "#research-link"
        }
      >
        {product && used.length > 0 ? "Skip to report" : "Skip to link input"}
      </a>
      <header
        className={"s-header" + (menuOpen ? " is-menu-open" : "")}
        onClick={(e) => {
          // The dimmed area below an open menu is the header's own backdrop.
          if (menuOpen && e.target === e.currentTarget) setMenuOpen(false);
        }}
      >
        <a
          href="#"
          className="s-brand"
          onClick={(e) => {
            e.preventDefault();
            setExampleRoute();
            run.current++;
            controller.current?.abort();
            setActive("");
            setMode("single");
            setBusy(false);
            modelFlight.current = false;
            setModelBusy(false);
            setError("");
            setNotice("");
          }}
        >
          <span className="s-brand-mark">
            g<sup>↗</sup>
          </span>
          <span className="s-brand-word">
            gaplens<span className="s-brand-period">.</span>
          </span>
        </a>
        <nav
          id="s-main-nav"
          aria-label="Main navigation"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a,button")) setMenuOpen(false);
          }}
        >
          <a
            href="#examples"
            onClick={(e) => {
              if (product || mode === "compare") {
                e.preventDefault();
                startNewVideo();
                reveal("examples");
              }
            }}
          >
            Examples
          </a>
          <button onClick={openGuide}>User guide</button>
          <button onClick={() => setPanel("library")}>
            Your studies
            {workspace.competitors.filter((c) => studies[c.id]).length > 0 && (
              <span className="s-nav-count">{workspace.competitors.filter((c) => studies[c.id]).length}</span>
            )}
          </button>
          <button
            onClick={() => {
              setAiNotice("");
              setPanel("ai");
            }}
          >
            AI model <span className={"s-status-dot" + (aiRoute ? " is-on" : "")} aria-hidden="true" />
          </button>
          <button onClick={() => setPanel("connections")}>
            Connections <span className="s-status-dot" aria-hidden="true" />
          </button>
          <LanguagePicker />
          <ThemeToggle />
        </nav>
        <div className="s-header-tools">
          <button type="button" className="s-primary s-new-video" onClick={startNewVideo}>
            <span aria-hidden="true">＋</span>
            <span className="s-new-full">Analyze new video</span>
            <span className="s-new-short">New video</span>
          </button>
          <button
            type="button"
            className="s-menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="s-main-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
          </button>
        </div>
      </header>
      {menuOpen && <div className="s-menu-backdrop" aria-hidden="true" onClick={() => setMenuOpen(false)} />}
      {serviceOnline === false && !sharedPreview && !isExtensionContext() && (
        <aside className="s-preview-note" aria-label="Preview mode">
          <strong>Preview without the GapLens service</strong>
          <span>
            Examples and pasted comments work here. Fetching comments from a link needs the local app.
          </span>
        </aside>
      )}
      {sharedPreview && (
        <aside className="s-preview-note" aria-label="Shared preview">
          <strong>Shared preview</strong>
          <span>Explore reports and original comments. For AI advice, connect your own AI account.</span>
        </aside>
      )}
      <main>
        <div className="s-start-grid">
          <section className="s-hero">
            <div className="s-hero-copy">
              <p className="s-kicker s-hero-eyebrow">Evidence-backed intelligence</p>
              <h1>
                <span className="s-hero-line">Find the gap.<span className="s-gap-mark" aria-hidden="true" /></span>{" "}
                <span className="s-hero-line">Make your next move.</span>
              </h1>
              <p className="s-hero-description">
                Know what to build. Know what to create. Turn customer and audience feedback into decisions you can trace to the source.
              </p>
              <div className="s-workflow-choices" role="group" aria-label="Choose your research workflow">
                <button className="s-workflow-card" aria-pressed={workflow === "product"} onClick={() => chooseWorkflow("product")}>
                  <span className="s-workflow-number">01 <span aria-hidden="true">↗</span></span>
                  <strong>Product Gap &amp; Competitor Research</strong>
                  <span>Find pain points, unmet needs and a defensible product direction.</span>
                  <small>Customer evidence → product brief</small>
                </button>
                <button className="s-workflow-card" aria-pressed={workflow === "creator"} onClick={() => chooseWorkflow("creator")}>
                  <span className="s-workflow-number">02 <span aria-hidden="true">↗</span></span>
                  <strong>Creator Content &amp; Video Comparison</strong>
                  <span>Find content hooks, compare audience needs and plan your next video.</span>
                  <small>Audience evidence → content brief</small>
                </button>
              </div>
              <div className="s-hero-actions">
                <button className="s-secondary" onClick={() => openCase("creator-tutorial")}>
                  Try the YouTube demo <Arrow />
                </button>
                <span>60 illustrative comments · no setup</span>
              </div>
              <button className="s-hero-real-example" onClick={() => openCase("youtube")}>
                Or view 15 captured YouTube comments <Arrow diagonal />
              </button>
            </div>
          </section>
          <LensSpecimen />
          <section className="s-input-section" aria-label="Analyze a social link">
            <p className="s-kicker s-intake-workflow">{workflow === "product" ? "PRODUCT RESEARCH" : "CREATOR RESEARCH"}</p>
            <div className="s-task-picker" role="group" aria-label="Research task">
              <button aria-pressed={mode === "single"} onClick={() => setMode("single")}>
                {workflow === "product" ? "Review customer feedback" : "Review one video"}
              </button>
              <button aria-pressed={mode === "compare"} onClick={() => { chooseWorkflow("creator"); setMode("compare"); }}>
                Compare two videos
              </button>
            </div>
            {mode === "single" ? (
              <>
                <ExtensionCapture onCapture={captureStudy} />
                <PlatformIntake
                  workflow={workflow}
                  sharedPreview={sharedPreview}
                  key={intakeReset}
                  uploadRequest={uploadRequest}
                  offline={serviceOnline === false && !isExtensionContext()}
                  recovery={
                    <>
                      {error && (
                        <div role="alert" className="s-error">
                          {error}
                        </div>
                      )}
                      {notice && (
                        <div role="status" className="s-notice">
                          {notice}
                        </div>
                      )}
                      {accessCheck && mode === "single" && (
                        <section className="s-access-recovery" role="status">
                          <p className="s-kicker">COMMENTS NOT RETRIEVED · NO REPORT GENERATED</p>
                          <h3>
                            {sharedPreview && !youtubeLive && accessCheck.post.platform === "YouTube"
                              ? "Choose a recorded example, or bring comments for this video."
                              : accessCheck.post.platform === "Instagram"
                                ? "Instagram needs a different comment path."
                                : "The link is identified. The comments are not available yet."}
                          </h3>
                          <p>
                            {accessCheck.post.platform === "Instagram"
                              ? "This website is not connected to approved Instagram comment access. Retrying the same link will not unlock the post. Paste or upload the comments below; the YouTube extension cannot capture Instagram comments."
                              : accessCheck.coverage}
                          </p>
                          {accessCheck.notices.map((n, i) => (
                            <p className="s-access-reason" key={i}>
                              {n}
                            </p>
                          ))}
                          {accessCheck.metadata_status === "collected" && (
                            <p data-original>{accessCheck.post.title}</p>
                          )}
                          <div>
                            <a href={accessCheck.post.url} target="_blank" rel="noreferrer">
                              Open this post ↗
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadRequest((n) => n + 1);
                                requestAnimationFrame(() =>
                                  document.getElementById("intake-comments")?.focus(),
                                );
                              }}
                            >
                              Paste comments here ↓
                            </button>
                            <button type="button" onClick={openGuide}>
                              How to bring comments ↗
                            </button>
                            {sharedPreview && !youtubeLive && accessCheck.post.platform === "YouTube" && (
                              <button type="button" onClick={() => openCase("youtube")}>
                                View a captured YouTube example ↗
                              </button>
                            )}
                          </div>
                          {youtubeLive && accessCheck.post.platform === "YouTube" && (
                            <button
                              type="button"
                              className="s-secondary"
                              disabled={busy}
                              onClick={() => void analyzeLink(undefined, accessCheck.post.url)}
                            >
                              Retry comment collection ↗
                            </button>
                          )}
                          <small>
                            Adding a link alone does not provide audience evidence. Your saved studies are
                            unchanged.
                          </small>
                        </section>
                      )}
                    </>
                  }
                  aiAvailable={!!aiRoute}
                  url={url}
                  setUrl={(value) => {
                    setUrl(value);
                    setAccessCheck(null);
                  }}
                  target={target}
                  setTarget={setTarget}
                  goal={goal}
                  setGoal={setGoal}
                  busy={busy}
                  connections={connections}
                  onExplore={analyzeLink}
                  onImport={importComments}
                  onError={setError}
                />
              </>
            ) : (
              <VideoComparison studies={videoStudies} active={active} onSave={saveVideoInputs} jointRoute={aiRoute} />
            )}

            {mode === "compare" && error && (
              <div role="alert" className="s-error">
                {error}
              </div>
            )}
            {mode === "compare" && notice && (
              <div role="status" className="s-notice">
                {notice}
              </div>
            )}
            {busy && (
              <div className="s-progress" role="status">
                <span className="s-progress-ring" />
                <div>
                  <strong>
                    {identifyFeedbackLink(normalizedInput(url)).source === "YouTube"
                      ? "Fetching public comments and preparing your report"
                      : "Opening the source and checking comment access"}
                  </strong>
                  <p>{elapsed}s elapsed. Your existing studies are safe.</p>
                </div>
                <button
                  onClick={() => {
                    run.current++;
                    controller.current?.abort();
                    setBusy(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </div>
        {product && used.length > 0 && mode === "single" && workflow === "product" && (
          <section id="study" tabIndex={-1} className="s-product-workbench" aria-label="Product intelligence report">
            <div className="s-product-heading">
              <p className="s-kicker">PRODUCT GAP &amp; COMPETITOR RESEARCH</p>
              <button className="s-secondary" onClick={() => { setActive(""); reveal("examples"); }}>Choose another case study <Arrow /></button>
            </div>
            <ProductReport workspace={productWorkspace} activeId={active} setActiveId={setActive} aiBusy={modelBusy} ai={modelReviewed>0?{model:modelName,reviewed:modelReviewed,recommendations:modelResult}:undefined}
              commit={commitProduct}
              onEvidence={(id) => setOriginal(workspace.signals.find((s) => s.id === id) || null)} />
            <details className="s-product-comparison" open>
              <summary>Compare product evidence</summary>
              <CompetitorResearch workspace={productWorkspace} onSignals={setActive} commit={commitProduct}
                advice={<ProductAdvice workspace={productWorkspace} activeId={active} onEvidence={id=>setOriginal(workspace.signals.find(s=>s.id===id)||null)} ai={{model:modelName,reviewed:modelReviewed,recommendations:modelResult,busy:modelBusy,message:modelMessage,available:!!aiRoute,onGenerate:()=>void enrich(true),onCancel:cancelModel,onChoose:()=>setPanel("ai")}}/>}
                onEvidence={(id) => setOriginal(workspace.signals.find((s) => s.id === id) || null)} />
            </details>
          </section>
        )}
        {product && used.length > 0 && mode === "single" && workflow === "creator" && (
          <section id="study" tabIndex={-1} className="s-study" aria-label="Research report">
            <div className="s-study-toolbar">
              <span className={"s-study-status " + (sample ? "sample" : "")}>
                {sample
                  ? "ILLUSTRATIVE DEMO"
                  : study?.mode === "snapshot"
                    ? used.some((s) => s.provenance === "manual")
                      ? "SNAPSHOT + USER COMMENTS"
                      : study.post.platform === "YouTube"
                        ? "RECORDED YOUTUBE COMMENTS"
                        : "VERIFIED SNAPSHOT / 14 OCT 2026"
                    : used.length
                      ? "SOURCE-BACKED STUDY"
                      : "POST CONTEXT / ACCESS CHECK"}
              </span>
              <div>
                <button onClick={() => setMode("compare")}>Compare videos ↗</button>
                {!sample && (
                  <button onClick={toggleUpload}>
                    Add comments <span>+</span>
                  </button>
                )}
                {currentVideo && <PdfExportButton disabled={modelBusy} brief={() => creatorBrief(currentVideo, language, t, modelReviewed > 0 ? { model:modelName, reviewed:modelReviewed, recommendations:modelResult } : undefined, readJointAnalysis(currentVideo, readCreatorWorkflow().state.transcripts[canonicalVideoUrl(currentVideo.post.url)], language).analysis)} />}
                <button className="s-export-button" onClick={exportStudy}>
                  Full evidence (.md) <Arrow diagonal />
                </button>
              </div>
            </div>
            <ol className="s-pipeline" aria-label={language === "zh" ? "报告生成进度" : "Report progress"}>
              <li className="is-complete"><span className="s-pipeline-dot" aria-hidden="true">✓</span>{language === "zh" ? `已保存 ${used.length} 条评论` : `${used.length} comments saved`}</li>
              <li className={modelBusy ? "is-current" : modelReviewed > 0 ? "is-complete" : ""} aria-current={modelBusy ? "step" : undefined}><span className="s-pipeline-dot" aria-hidden="true">{modelReviewed > 0 ? "✓" : "2"}</span>{language === "zh" ? (modelBusy ? "AI 分析中" : modelReviewed > 0 ? `AI 已分析 ${modelReviewed} 条` : sample ? "虚构案例 · 规则报告" : "等待 AI 分析") : (modelBusy ? "AI analyzing" : modelReviewed > 0 ? `${modelReviewed} reviewed by AI` : sample ? "Illustrative rule-based report" : "AI analysis pending")}</li>
              <li className={modelBusy ? "" : "is-complete"}><span className="s-pipeline-dot" aria-hidden="true">3</span>{language === "zh" ? (modelBusy ? "完成后下载 PDF" : "精简 PDF 可下载") : (modelBusy ? "PDF after analysis" : "PDF brief ready")}</li>
            </ol>
            {notice && (
              <p className="s-notice" role="status">
                {notice}
              </p>
            )}
            <div className="s-study-title">
              <div>
                <p className="s-kicker">
                  {readableSource(study?.post.platform || used[0]?.source || "Other")} / {product.category}
                </p>
                <h2 data-original>
                  {sample
                    ? t(product.name)
                    : product.name === study?.post.platform + " comment study"
                      ? readableSource(study!.post.platform) + " · " + t("Comment study")
                      : product.name}
                </h2>
                <p>
                  {sample
                    ? "Invented comments for an interactive demo. Choose “New video” to start your own study with real comments."
                    : study?.coverage ||
                      "User-provided comments. Original language and source links are preserved."}
                </p>
              </div>
              <span className="s-study-number">
                {String(used.length).padStart(2, "0")}
                <small>{sample ? "sample comments" : "captured comments"}</small>
              </span>
            </div>
            {study?.notices.length ? (
              <div className="s-access-note">
                {study.notices.map((n, i) => (
                  <p key={i}>{n}</p>
                ))}
              </div>
            ) : null}
            {study?.collection && (
              <details className="s-collection-details">
                <summary>Collection details</summary>
                <section className="s-collection-coverage" aria-label="Collection coverage">
                  <p className="s-kicker">Bulk comment collection</p>
                  <div>
                    <span>
                      {study.collection.top_level} <small>top-level comments</small>
                    </span>
                    <span>
                      {study.collection.replies} <small>replies captured</small>
                    </span>
                    <span>
                      {study.collection.requests}{" "}
                      <small>
                        {study.collection.method === "public_web"
                          ? "Public page requests"
                          : "API pages requested"}
                      </small>
                    </span>
                  </div>
                  <p>
                    {study.collection.state === "partial"
                      ? "Partial batch · additional comments may remain."
                      : study.collection.method === "public_web"
                        ? "Returned public pages exhausted · restricted comments are excluded."
                        : "Available API pages exhausted · restricted comments are excluded."}{" "}
                    {t("Remaining comments: unknown.")}
                  </p>
                </section>
              </details>
            )}
            <ReportOutline studyId={active} />
            <section id="study-overview" tabIndex={-1} className="s-overview" aria-label="Report overview">
              <div className="s-report-intro">
                <div>
                  <p className="s-kicker">
                    <span className="s-step">01</span> Main finding
                  </p>
                  <h3>{top ? t(top.title) : "A first look at this audience."}</h3>
                  <p>
                    {top ? (
                      <>
                        <strong>
                          {top.pain.length} {t("supporting comments")}
                        </strong>{" "}
                        {t("point to this theme. Review the evidence before choosing a change.")}
                      </>
                    ) : (
                      "Read the sample before drawing a conclusion. Praise and questions are not automatically problems."
                    )}
                  </p>
                </div>
                <a className="s-decision-shortcut" href="#study-decision">
                  {modelBusy
                    ? "AI is running · View progress"
                    : modelReviewed > 0
                      ? "AI ready · View next steps"
                      : "Jump to next steps"}{" "}
                  <Arrow />
                </a>
              </div>

              <CommentSynopsis
                input={currentVideo!}
                onFilter={(view) => {
                  setEvidenceView(view);
                  setEvidenceQuery("");
                  reveal("study-originals");
                }}
              />
            </section>
            <section
              id="study-findings"
              tabIndex={-1}
              className="s-pattern-section"
              aria-label="Patterns in the feedback"
            >
              <div className="s-section-title">
                <div>
                  <p className="s-kicker">Themes in this sample</p>
                  <h3>What keeps coming up.</h3>
                </div>
                <span>Read the words before choosing a response.</span>
              </div>
              <ProblemTree input={currentVideo!} showActions={false} />
              <details className="s-source-drawer">
                <summary>Video details & analysis notes</summary>
                <div className="s-report-grid">
                  <aside className="s-post-card">
                    <div className="s-post-visual">
                      {sample ? (
                        <StudioIllustration kind={active.replace("studio-demo-", "")} />
                      ) : (
                        <>
                          <div className="s-cover-fallback" aria-hidden="true">
                            ↗
                          </div>
                          {study?.post.thumbnail && (
                            <img
                              src={study.post.thumbnail}
                              alt="Source video cover"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          )}
                        </>
                      )}
                      <span>
                        {sample
                          ? "SAMPLE CONTEXT"
                          : study?.mode === "snapshot"
                            ? "CAPTURED POST CONTEXT"
                            : study?.metadata_status === "collected"
                              ? "PUBLIC POST CONTEXT"
                              : "LINK IDENTIFIED"}
                      </span>
                    </div>
                    <div className="s-post-content">
                      <p className="s-kicker">The source</p>
                      <h3 data-original>
                        {study?.post.creator || readableSource(study?.post.platform || "Other")}
                      </h3>
                      <p className="s-post-description" data-original>
                        {study?.mode === "snapshot" && study.post.platform === "Bilibili"
                          ? t(verifiedContextSummary)
                          : study?.post.description
                            ? t(study.post.description.slice(0, 320)) +
                              (study.post.description.length > 320 ? "…" : "")
                            : t(
                                "A description was not captured. Use the source link to check the video context.",
                              )}
                      </p>
                      {tags.length > 0 && (
                        <div className="s-tags">
                          {tags.map((t) => (
                            <span key={t}>{t}</span>
                          ))}
                        </div>
                      )}
                      {study?.post.metrics && (
                        <div className="s-post-metrics">
                          {Object.entries(study.post.metrics)
                            .filter(([, v]) => typeof v === "number")
                            .map(([k, v]) => (
                              <span key={k}>
                                <b>{format(v!)}</b>
                                {k === "comments" ? "video-wide comments" : k}
                              </span>
                            ))}
                        </div>
                      )}
                      {!sample && (
                        <a href={study?.post.url || product.website} target="_blank" rel="noreferrer">
                          Open original source <Arrow diagonal />
                        </a>
                      )}
                      <small>Post context is not counted as audience feedback.</small>
                    </div>
                  </aside>
                  <div className="s-findings">
                    <p className="s-method">
                      Statements can overlap. Identified creator comments are excluded. These are
                      comment-based requests and reported issues. Retention, drop-off, hook performance and
                      actual video content have not been measured.{" "}
                      {insight.creatorComments > 0 &&
                        insight.creatorComments + " identified creator comments are excluded. "}{" "}
                      {insight.stats.unknownDates > 0 &&
                        insight.stats.unknownDates + " comments have an unknown date."}
                    </p>
                  </div>
                </div>
              </details>
            </section>
            {!sample && uploadOpen && (
              <form id="report-comment-intake" className="s-upload-form" onSubmit={addFeedback}>
                <div className="s-section-title">
                  <div>
                    <p className="s-kicker">Add the audience view</p>
                    <h3>Bring the comments. Keep the source.</h3>
                  </div>
                  <button type="button" onClick={toggleUpload} aria-label="Close comment upload">
                    ×
                  </button>
                </div>
                <label>
                  Source post or video URL
                  <input
                    value={feedbackUrl}
                    onChange={(e) => setFeedbackUrl(e.target.value)}
                    type="url"
                    required
                  />
                </label>
                <FeedbackPasteFields
                  key={uploadKey}
                  onRecordsChange={setUploadRows}
                  onTextChange={setRaw}
                  onReadingChange={setUploadReading}
                />
                <button
                  type="submit"
                  className="s-primary"
                  disabled={uploadReading || (!uploadRows.length && !raw.trim())}
                >
                  Add comments & update analysis <Arrow />
                </button>
                <p className="s-method">
                  Files are read in this browser. The draft uses these originals; screenshots and PDFs are not
                  supported yet.
                </p>
              </form>
            )}
            {used.length > 0 && (
              <section
                id="study-originals"
                tabIndex={-1}
                className="s-originals"
                aria-label="Original comments"
              >
                <div className="s-section-title">
                  <div>
                    <p className="s-kicker">
                      <span className="s-step">02</span> The evidence
                    </p>
                    <h3>Read what was actually said.</h3>
                  </div>
                  <span>
                    {used.length} {t("Original comments")} ·{" "}
                    {insight.stats.authors
                      ? t("Source-scoped authors") + ": " + insight.stats.authors
                      : "Authors not provided"}
                  </span>
                </div>
                <div className="s-original-controls">
                  <label className="s-comment-search">
                    Search comments
                    <input
                      type="search"
                      value={evidenceQuery}
                      onChange={(e) => setEvidenceQuery(e.target.value)}
                      placeholder="Search wording or author"
                    />
                  </label>
                  <label>
                    Show comments
                    <select
                      value={evidenceView}
                      onChange={(e) => setEvidenceView(e.target.value as typeof evidenceView)}
                    >
                      <option value="all">All originals ({used.length})</option>
                      <option value="friction">Video friction ({insight.pain.length})</option>
                      <option value="questions">
                        Viewer questions ({insight.behaviors.questions.length})
                      </option>
                      <option value="requests">Content requests ({insight.behaviors.requests.length})</option>
                      <option value="other">Other feedback ({insight.behaviors.other.length})</option>
                    </select>
                  </label>
                  <span>
                    {t("Showing")}{" "}
                    {originalsExpanded ? originalRecords.length : Math.min(6, originalRecords.length)} /{" "}
                    {originalRecords.length} · {t("Categories can overlap")}
                  </span>
                </div>
                <div className="s-original-grid">{originalRecords.slice(0, 6).map(evidenceButton)}</div>
                {!originalRecords.length && (
                  <p className="s-empty-filter">
                    No matching comments. Clear the search or choose “All originals”.
                  </p>
                )}
                {originalRecords.length > 6 && (
                  <details
                    key={active + evidenceView + evidenceQuery}
                    open={originalsExpanded}
                    onToggle={(e) => setOriginalsExpanded(e.currentTarget.open)}
                  >
                    <summary>Read the remaining {originalRecords.length - 6} comments</summary>
                    <div className="s-original-grid">{originalRecords.slice(6).map(evidenceButton)}</div>
                  </details>
                )}
              </section>
            )}{" "}
            <section
              id="study-references"
              tabIndex={-1}
              className="s-context-section"
              aria-label="Reference context"
            >
              <details className="s-reference-drawer">
                <summary>
                  Reference videos & wider research <span className="s-meta">Optional</span>
                </summary>
                <ReferenceVideos
                  input={currentVideo!}
                  studies={videoStudies}
                  sectionId="reference-video-list"
                />
                <details className="s-wider-research">
                  <summary>
                    <span>Explore industry & competitors</span>
                    <small>Optional · public sources beyond these comments</small>
                  </summary>
                  <MarketWorkbench key={active} input={currentVideo!} showOpportunity={false} />
                </details>
              </details>
            </section>
            <section
              id="study-decision"
              tabIndex={-1}
              className="s-decision-section"
              aria-label="Decision and next steps"
            >
              <p className="s-kicker s-decision-label">
                <span className="s-step">03</span> Next steps
              </p>
              <JointAnalysisPanel key={"joint-" + active} input={currentVideo!} route={aiRoute} />
              <CreatorWorkbench
                key={active}
                input={currentVideo!}
                studies={videoStudies}
                aiAvailable={!sharedPreview && providers.some((p) => p.id === "claude-local" && p.configured)}
                hasAIReport={modelReviewed > 0}
                commentAnalysis={localize(
                  <>
                    {!sample && used.length > 0 && (
                      <section className="s-model-section">
                        <div>
                          <p className="s-kicker">AI advice that cites the comments</p>
                          <h3>
                            {aiRoute
                              ? "Your AI report — no transcript needed."
                              : sharedPreview
                                ? "Connect an AI account for written advice."
                                : "Choose an AI model for written advice."}
                          </h3>
                          <p>
                            {aiRoute
                              ? t("{model} reviews up to {n} audience comments per run.")
                                  .replace("{model}", t(aiRoute.label))
                                  .replace("{n}", String(aiRoute.limit)) +
                                " " +
                                t("All captured comments remain in the report.")
                              : sharedPreview
                                ? "Explore this report and its original comments here. Generative AI is not enabled on this shared preview. Use the local demo, or connect your own AI account."
                                : "Use your own AI account, a GapLens AI plan, or Claude Code on this computer. The evidence report works without any of them."}
                          </p>
                          {aiRoute && (
                            <p className="s-model-choice">
                              <strong>{t(aiRoute.label)}</strong>
                              <button
                                type="button"
                                onClick={() => {
                                  setAiNotice("");
                                  setPanel("ai");
                                }}
                              >
                                Change AI model
                              </button>
                            </p>
                          )}
                        </div>
                        <div className="s-model-actions">
                          <button
                            onClick={() => void enrich(true)}
                            disabled={modelBusy}
                            className="s-primary"
                          >
                            {modelBusy
                              ? "Analyzing…"
                              : aiRoute
                                ? modelReviewed > 0
                                  ? "Regenerate AI report"
                                  : "Generate AI report"
                                : sharedPreview
                                  ? "View model availability"
                                  : "Choose an AI model"}{" "}
                            <Arrow />
                          </button>
                          {modelBusy && (
                            <button type="button" onClick={cancelModel}>
                              Cancel AI analysis
                            </button>
                          )}
                        </div>
                      </section>
                    )}
                    {!sample && (
                      <div
                        className={"s-ai-status " + modelStatus}
                        role={modelStatus === "error" ? "alert" : "status"}
                        aria-live="polite"
                      >
                        {modelStatus === "running" ? (
                          <>
                            <strong>
                              {triagePhase === "sorting"
                                ? t("AI is sorting the comments: questions, requests and problems…")
                                : modelReviewed > 0
                                  ? "Generating a fresh AI report…"
                                  : "Generating your AI report…"}
                            </strong>
                            <span>
                              {modelSeconds}{" "}
                              {triagePhase === "sorting"
                                ? t("seconds elapsed. Sorting can take up to 2 minutes for a long discussion.")
                                : t("seconds elapsed. This can take up to 90 seconds.")}
                            </span>
                            <small>Your previous report stays visible until the new one is ready.</small>
                          </>
                        ) : modelStatus === "success" ? (
                          <>
                            <strong>AI report completed.</strong>
                            <span>
                              {modelResult.length} {t("recommendations ready.")} {modelReviewed}{" "}
                              {t("audience comments reviewed.")}
                            </span>
                          </>
                        ) : modelStatus === "saved" ? (
                          <>
                            <strong>Saved AI report restored.</strong>
                            <span>Choose “Regenerate AI report” to run the model again.</span>
                          </>
                        ) : null}
                        {modelGeneratedAt && modelStatus !== "running" && (
                          <time dateTime={modelGeneratedAt}>
                            {t("Last completed:")}{" "}
                            {new Date(modelGeneratedAt).toLocaleString(language === "zh" ? "zh-CN" : "en-GB")}
                          </time>
                        )}
                        {modelMessage && <p>{t(modelMessage)}</p>}
                        {triageMessage && <p>{triageMessage}</p>}
                      </div>
                    )}
                    {modelReviewed > 0 && (
                      <section
                        id="study-ai-report"
                        className="s-model-results"
                        tabIndex={-1}
                        aria-busy={modelBusy}
                      >
                        <p className="s-kicker">AI recommendations · {modelName}</p>
                        <p className="s-ai-sample">
                          {modelReviewed}{" "}
                          {t(
                            "audience comments reviewed by AI. Full-sample totals are calculated separately.",
                          )}
                        </p>
                        {!modelResult.length && (
                          <p>
                            AI reviewed this sample but found no supported change to recommend. Your original
                            comments remain in the evidence section.
                          </p>
                        )}
                        {modelResult.map((r, i) => (
                          <article
                            className="s-ai-recommendation"
                            key={active + language + i + modelGeneratedAt}
                          >
                            <details open={i === 0}>
                              <summary>
                                <span className="s-recommendation-number">
                                  {String(i + 1).padStart(2, "0")}
                                </span>
                                <h3>{r.title}</h3>
                              </summary>
                              <div className="s-recommendation-body">
                                <p className="s-recommendation-label">Why this matters</p>
                                <p>
                                  <CitedText
                                    text={r.rationale}
                                    ids={r.evidence_ids}
                                    onOpen={(id) => {
                                      const s = used.find((s) => s.id === id);
                                      if (s) setOriginal(s);
                                    }}
                                  />
                                </p>
                                <p>
                                  <CitedText
                                    text={r.next_step}
                                    ids={r.evidence_ids}
                                    onOpen={(id) => {
                                      const s = used.find((s) => s.id === id);
                                      if (s) setOriginal(s);
                                    }}
                                  />
                                </p>
                                <div>
                                  {r.evidence_ids.map((id, n) => (
                                    <button
                                      key={id}
                                      data-cite-for={id}
                                      onClick={() => {
                                        const s = used.find((s) => s.id === id);
                                        if (s) setOriginal(s);
                                      }}
                                    >
                                      <span className="s-cite" aria-hidden="true">
                                        {n + 1}
                                      </span>{" "}
                                      {t("Read cited comment")} <Arrow diagonal />
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </details>
                          </article>
                        ))}
                      </section>
                    )}
                  </>,
                )}
                onOpenStudy={activate}
                onEvidence={(id) => {
                  const record = used.find((s) => s.id === id);
                  if (record) setOriginal(record);
                }}
              />
              <details className="s-extra-brief">
                <summary>More planning tools</summary>
                <DecisionBrief
                  input={currentVideo!}
                  onEvidence={(id) => {
                    const record = used.find((s) => s.id === id);
                    if (record) setOriginal(record);
                  }}
                />

                {insight.clusters.some((c) => c.pain.length) && (
                  <section id="study-actions" className="s-additional-briefs">
                    <NextVideoBriefs input={currentVideo!} />
                  </section>
                )}
              </details>
              <div className="s-report-end">
                <p>You have the evidence. Choose one change to test.</p>
                {currentVideo && <PdfExportButton disabled={modelBusy} brief={() => creatorBrief(currentVideo, language, t, modelReviewed > 0 ? { model:modelName, reviewed:modelReviewed, recommendations:modelResult } : undefined, readJointAnalysis(currentVideo, readCreatorWorkflow().state.transcripts[canonicalVideoUrl(currentVideo.post.url)], language).analysis)} />}
                <button className="s-primary" onClick={exportStudy}>
                  Full evidence (.md) <Arrow diagonal />
                </button>
                <a href="#study-overview">Back to overview ↑</a>
              </div>
            </section>
          </section>
        )}
        <section
          id="examples"
          className="s-examples"
          hidden={!!product && used.length > 0 && mode === "single"}
        >
          <LiveCaseStudies workflow={workflow} onOpen={openCase} />
          <div className="s-youtube-captured">
            <div>
              <p className="s-kicker">Captured public YouTube comments</p>
              <h3 data-original>Learn Python — freeCodeCamp.org</h3>
              <p>
                15 short original comments, captured from a public YouTube page. Source links retained; this
                is a curated sample.
              </p>
            </div>
            <div>
              <button onClick={() => openCase("youtube")}>
                View YouTube study <Arrow />
              </button>
              <a href={youtubeSnapshot.post.url} target="_blank" rel="noreferrer">
                Open the original video <Arrow diagonal />
              </a>
            </div>
          </div>
        </section>
      </main>
      <footer className="s-footer">
        <a href="#" className="s-brand">
          gaplens.
        </a>
        <p>Original evidence. Clearer decisions.</p>
        <button onClick={() => setPanel("connections")}>
          Platform access & methodology <Arrow diagonal />
        </button>
        <button onClick={openGuide}>User guide ↗</button>
        <span>English / 中文 · Your studies stay in this browser.</span>
        {decideIntro() !== "static" && (
          <button type="button" className="s-footer-replay" onClick={replayIntro}>
            Replay intro
          </button>
        )}
      </footer>
      {(panel || original) && (
        <dialog
          className={"s-dialog " + (original ? "is-quote" : panel === "guide" ? "is-guide" : "")}
          ref={dialogRef}
          onCancel={() => {
            closePanel();
            setOriginal(null);
          }}
          onClick={(e) => {
            // Close only for clicks on the backdrop, not on the sheet's own padding.
            const r = e.currentTarget.getBoundingClientRect();
            const outside =
              !r.width ||
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom;
            if (e.target === e.currentTarget && outside) {
              closePanel();
              setOriginal(null);
            }
          }}
        >
          <div className="s-dialog-header">
            <p className="s-kicker">
              {original
                ? "The evidence"
                : panel === "connections"
                  ? "Platform access"
                  : panel === "guide"
                    ? "User guide"
                    : panel === "extension"
                      ? "Browser extension"
                      : panel === "ai"
                        ? "AI model"
                        : "Your library"}
            </p>
            <button
              onClick={() => {
                closePanel();
                setOriginal(null);
              }}
              aria-label="Close dialog"
            >
              ×
            </button>
          </div>
          {original ? (
            <>
              <h2>{original.provenance === "sample" ? "Illustrative comment" : "Original comment"}</h2>
              <p className="s-dialog-meta">
                {readableSource(original.source)} · {original.author_id || "Unknown author"} ·{" "}
                {original.timestamp.slice(0, 10) || "Date unknown"}
              </p>
              {language === "en" &&
                study?.post.platform === "Bilibili" &&
                study?.mode === "snapshot" &&
                verifiedTranslations[original.source_record_id] && (
                  <>
                    <p className="s-kicker">CURATED ENGLISH TRANSLATION</p>
                    <blockquote data-original>{verifiedTranslations[original.source_record_id]}</blockquote>
                    <p className="s-kicker">ORIGINAL SOURCE TEXT</p>
                  </>
                )}
              <blockquote data-original>{original.raw_evidence}</blockquote>
              {original.provenance === "sample" ? (
                <p className="s-access-note">
                  This comment was invented for the interactive demo. It is not a real testimonial or market
                  evidence.
                </p>
              ) : (
                <a href={original.source_url} target="_blank" rel="noreferrer">
                  Open original discussion <Arrow diagonal />
                </a>
              )}
            </>
          ) : panel === "connections" ? (
            <>
              <h2>Connections for the demo.</h2>
              <p className="s-dialog-intro">
                A link does not grant access to every comment. These are the exact supported paths. Setup
                links open official documentation; they do not start an unconfigured login.
              </p>
              <div className="s-connections">
                {connections.length ? (
                  connections
                    .filter((c) => !["Bilibili", "Douyin", "Xiaohongshu"].includes(c.platform))
                    .map((c) => (
                      <article key={c.platform}>
                        <div>
                          <h3>{readableSource(c.platform)}</h3>
                          <span className={c.configured ? "s-connected" : "s-connection-label"}>
                            {c.configured
                              ? "Server configured"
                              : c.kind === "public_metadata"
                                ? "Public context adapter"
                                : c.kind === "experimental_public"
                                  ? "Experimental web adapter"
                                  : c.kind === "upload"
                                    ? "Comment upload available"
                                    : "Application / permission required"}
                          </span>
                        </div>
                        <p>{c.scope}</p>
                        <a href={c.docs} target="_blank" rel="noreferrer">
                          Official access guide <Arrow diagonal />
                        </a>
                        {c.requirements.length > 0 && (
                          <details>
                            <summary>Server setup requirements</summary>
                            <p>
                              Apply for the documented access first. Configure these variables on the server;
                              never place tokens in a public URL or browser storage.
                            </p>
                            <code>{c.requirements.join(", ")}</code>
                          </details>
                        )}
                      </article>
                    ))
                ) : (
                  <p>
                    Connection status could not be loaded. You can still explore examples and upload comments.
                  </p>
                )}
              </div>
              <section className="s-model-status">
                <h3>Analysis providers</h3>
                <button
                  type="button"
                  className="s-secondary"
                  onClick={() => {
                    setAiNotice("");
                    setPanel("ai");
                  }}
                >
                  Choose your AI model <Arrow />
                </button>
                {["qwen", "deepseek"].map((id) => (
                  <p key={id}>
                    {id === "qwen" ? "Qwen" : "DeepSeek"}{" "}
                    <b>
                      {providers.find((p) => p.id === id)?.configured ? "Server configured" : "Not connected"}
                    </b>
                  </p>
                ))}
                <details className="s-provider-guides">
                  <summary>Server API settings</summary>
                  <p>
                    Use server-side environment variables from the included configuration template. Keep keys
                    out of browser storage. Restart the local demo after configuration.
                  </p>
                  <div>
                    <a
                      href="https://console.cloud.google.com/apis/credentials"
                      target="_blank"
                      rel="noreferrer"
                    >
                      YouTube API credentials ↗
                    </a>
                    <a
                      href="https://www.alibabacloud.com/help/en/model-studio/base-url"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Qwen regional setup ↗
                    </a>
                    <a href="https://platform.deepseek.com/" target="_blank" rel="noreferrer">
                      DeepSeek platform ↗
                    </a>
                  </div>
                </details>
                <p>
                  On this computer, a signed-in Claude subscription can power analysis through the official
                  local CLI. It is not exposed to public visitors. API routing uses configured provider
                  availability and fallback, not a universal quality ranking. The standard draft uses
                  explainable rules. Model-generated recommendations appear separately and cite actual
                  evidence.
                </p>
              </section>
            </>
          ) : panel === "ai" ? (
            <AIModelPanel
              accounts={accounts}
              plan={plan}
              localClaude={localClaude}
              pageClaude={pageClaude}
              notice={aiNotice}
            />
          ) : panel === "guide" ? (
            <GuideBook
              onStart={startNewVideo}
              onCompare={() => {
                closePanel();
                setMode("compare");
              }}
              onDemo={() => {
                closePanel();
                demo("creator-tutorial");
              }}
              onExtension={() => setPanel("extension")}
            />
          ) : panel === "extension" ? (
            <>
              <h2>Bring comments from the page.</h2>
              <p className="s-dialog-intro">
                The Chrome extension can load and read a visible YouTube comment sample when you ask. Preview
                the capture, then analyze it locally. Bounded loading temporarily scrolls the tab and restores
                your position; it does not fetch every comment or bypass access.
              </p>
              <ol className="s-extension-steps">
                <li>Download and unzip the extension.</li>
                <li>
                  Open chrome://extensions, turn on Developer mode, choose Load unpacked and select the
                  unzipped folder.
                </li>
                <li>
                  Refresh a YouTube watch page, open the GapLens side panel and choose Load & capture
                  comments.
                </li>
              </ol>
              <a
                className="s-primary"
                href={
                  isExtensionContext()
                    ? "https://gaplens.gaplens-cloudflare-deployment.workers.dev/downloads/gaplens-extension.zip"
                    : "/downloads/gaplens-extension.zip"
                }
                download
              >
                Download Chrome extension ↗
              </a>
              <p className="s-method">
                Developer installation · not published in the Chrome Web Store. Website and extension storage
                are separate; use workspace backup to move studies.
              </p>
            </>
          ) : (
            <>
              <h2>Your studies, in one place.</h2>
              <p className="s-dialog-intro">
                Saved on this browser. Export a backup before moving to a different device or website address.
                Restoring replaces the current workspace.
              </p>
              <label className="s-library-search">
                Find a study
                <input
                  type="search"
                  value={libraryQuery}
                  onChange={(e) => setLibraryQuery(e.target.value)}
                  placeholder="Search by name, platform or focus"
                />
              </label>
              <div className="s-library">
                {matchingStudies.map((c) => (
                  <button key={c.id} onClick={() => activate(c.id)}>
                    <span>
                      {c.name}
                      <small>
                        {readableSource(
                          studies[c.id]?.post.platform ||
                            workspace.signals.find((s) => s.competitor_id === c.id)?.source ||
                            "Other",
                        )}{" "}
                        · {workspace.signals.filter((s) => s.competitor_id === c.id).length} comments
                      </small>
                    </span>
                    <Arrow />
                  </button>
                ))}
                {!library.length ? (
                  <p>No social studies yet. Explore an example or paste your first link.</p>
                ) : !matchingStudies.length ? (
                  <p>No studies match this search. Try another name or platform.</p>
                ) : null}
              </div>
              <div className="s-backup">
                <button
                  onClick={() =>
                    download(
                      "gaplens-workspace.json",
                      JSON.stringify(
                        {
                          format: "gaplens-social-backup-v1",
                          workspace,
                          studies,
                          creatorWorkflow: readCreatorWorkflow().state,
                        },
                        null,
                        2,
                      ),
                      "application/json",
                    )
                  }
                >
                  Export workspace backup
                </button>
                <label>
                  Restore workspace backup
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={(e) => {
                      void restore(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </>
          )}
        </dialog>
      )}
    </div>,
  );
}

/** Model prose may mention internal evidence IDs; show them as numbered, clickable citations instead of raw identifiers. */
const EVIDENCE_ID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export function citationParts(text: string, ids: readonly string[]) {
  const group = new RegExp(
    "\\s*\\(\\s*((?:" +
      EVIDENCE_ID.source +
      ")(?:\\s*(?:,|;|and)\\s*(?:" +
      EVIDENCE_ID.source +
      "))*)\\s*\\)",
    "gi",
  );
  const marked = text
    .replace(group, (_m, list: string) => "\u27e6" + list + "\u27e7")
    .replace(new RegExp("(?<!\u27e6[^\u27e7]*)" + EVIDENCE_ID.source, "gi"), (m) => "\u27e6" + m + "\u27e7");
  return marked.split(/\u27e6([^\u27e7]+)\u27e7/).map((part, i) =>
    i % 2
      ? {
          cites: (part.match(EVIDENCE_ID) || [])
            .map((id) => ids.findIndex((x) => x.toLowerCase() === id.toLowerCase()))
            .filter((n) => n >= 0),
        }
      : { text: part },
  );
}
function CitedText({
  text,
  ids,
  onOpen,
}: {
  text: string;
  ids: readonly string[];
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {citationParts(text, ids).map((p, i) =>
        "text" in p ? (
          <Highlight key={i} text={p.text!} />
        ) : (
          <span key={i} className="s-cite-group">
            {p.cites!.map((n) => (
              <button
                key={n}
                type="button"
                className="s-cite"
                data-cite-for={ids[n]}
                aria-label={"Open cited comment " + (n + 1)}
                onClick={() => onOpen(ids[n]!)}
              >
                {n + 1}
              </button>
            ))}
          </span>
        ),
      )}
    </>
  );
}
