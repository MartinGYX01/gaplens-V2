import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { identifyFeedbackLink, safeSourceUrl } from "@gaplens/core";
import { parseCommentClipboard, type CommentLayout, type FeedbackUploadRow } from "@gaplens/adapters";
import { useLocale } from "./i18n";
import { FeedbackUploadFields } from "./FeedbackUploadFields";

export type PlatformConnection = {
  platform: string;
  kind: string;
  scope: string;
  docs: string;
  configured: boolean;
  requirements: string[];
  reader_state?: "online" | "offline";
};
export const PLATFORMS = [
  "YouTube",
  "Instagram",
  "TikTok",
  "Facebook",
  "X",
  "Reddit",
  "LinkedIn",
  "Threads",
  "Pinterest",
  "Snapchat",
];
const names: Record<string, string> = { Xiaohongshu: "RED / Xiaohongshu", Douyin: "Douyin (China)" };
export const platformName = (p: string) => names[p] || p;
export function platformAccess(platform: string, connections: PlatformConnection[]) {
  const connection = connections.find((c) => c.platform === platform);
  const configured = connection?.configured;
  if (platform === "YouTube" && connection?.reader_state === "offline")
    return {
      label: "Reader reconnecting · saved captures available",
      detail:
        "The demo reader is currently offline. Recent successful captures still open automatically. New videos may need the demo device to reconnect.",
      group: "collection",
    };
  if (platform === "YouTube" && connection?.reader_state === "online")
    return {
      label: "Public comment reader connected",
      detail:
        "The demo reader is connected. We try to retrieve public comments and available replies, up to 200 per run. Restricted videos and platform blocks can still limit access.",
      group: "collection",
    };
  if (platform === "YouTube" && connection?.kind === "public_web")
    return {
      label: "Automatic public comments",
      detail:
        "Paste a public YouTube link. We fetch comments and available replies, then open your report automatically. Up to 200 per run; restricted videos and platform blocks may limit access.",
      group: "collection",
    };
  if (platform === "YouTube")
    return {
      label: configured ? "API comments configured" : "Comments need an API key",
      detail: configured
        ? "Comments and replies are collected across API pages in bounded batches of up to 500. Partial runs are labeled; disabled and restricted comments remain unavailable."
        : "Public video preview is available. Automatic comments need a server API key; paste or upload comments now. The Chrome extension can capture already loaded comments in one batch.",
      group: "collection",
    };
  if (platform === "Bilibili")
    return {
      label: "Experimental collection",
      detail:
        "The public comment adapter may be blocked by network restrictions. Upload works independently; the captured example is a saved snapshot.",
      group: "optimizing",
    };
  if (platform === "TikTok")
    return {
      label: "Preview varies · upload ready",
      detail:
        "We try to open public video details. Audience comments need your upload; this is not an automatic comment integration.",
      group: "optimizing",
    };
  if (platform === "X")
    return {
      label: "Post preview · upload replies",
      detail:
        "A public post preview may be available. Replies are not collected automatically. Paste or upload the replies you want to study.",
      group: "upload",
    };
  if (platform === "Instagram" || platform === "Facebook")
    return {
      label: configured ? "Authorized account scope only" : "Upload ready · authorization pending",
      detail: configured
        ? "Configured access applies only to permitted account-owned content, not arbitrary competitor posts. Upload other comments yourself."
        : "Paste or upload comments now. Account connections require approved permissions; arbitrary competitor comments are not automatically accessible.",
      group: "planned",
    };
  if (platform === "Douyin" || platform === "Xiaohongshu")
    return {
      label: "Upload ready · native access planned",
      detail:
        "Use a post link with comments you provide. Authorized access is being explored; there is no announced release date.",
      group: "planned",
    };
  return {
    label: "Comment upload ready",
    detail:
      "Keep the original post link and bring the comments you want to analyze. Automatic collection is not connected.",
    group: "upload",
  };
}
type Props = {
  workflow?: "product" | "creator";
  sharedPreview?: boolean;
  /** The page has no GapLens service: links cannot be collected, pasted comments still work. */
  offline?: boolean;
  uploadRequest?: number;
  recovery?: ReactNode;
  aiAvailable?: boolean;
  url: string;
  setUrl: (s: string) => void;
  target: string;
  setTarget: (s: string) => void;
  goal: string;
  setGoal: (s: string) => void;
  busy: boolean;
  connections: PlatformConnection[];
  onExplore: (event: FormEvent) => void;
  onImport: (url: string, rows: FeedbackUploadRow[], useAI?: boolean) => boolean;
  onError: (s: string) => void;
};
export function PlatformIntake({
  workflow = "creator",
  sharedPreview = false,
  offline = false,
  uploadRequest = 0,
  recovery,
  aiAvailable = false,
  url,
  setUrl,
  target,
  setTarget,
  goal,
  setGoal,
  busy,
  connections,
  onExplore,
  onImport,
  onError,
}: Props) {
  const { localize } = useLocale();
  const [autoReport, setAutoReport] = useState(true);
  const [layout, setLayout] = useState<CommentLayout>("auto");
  const [useAI, setUseAI] = useState(true);
  const [copyHelp, setCopyHelp] = useState(false);
  const [selected, setSelected] = useState("YouTube");
  const [mode, setMode] = useState<"link" | "upload">("link");
  useEffect(() => {
    if (uploadRequest) setMode("upload");
  }, [uploadRequest]);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<FeedbackUploadRow[]>([]);
  const [reading, setReading] = useState(false);
  const [fileKey, setFileKey] = useState(0);
  const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : "https://" + url.trim();
  const detected = identifyFeedbackLink(normalized).source;
  const current = url.trim() && detected !== "Other" ? detected : selected;
  const baseAccess = platformAccess(current, connections);
  const youtubeLive = connections.some((c) => c.platform === "YouTube" && c.configured);
  const restrictedYouTube = sharedPreview && !youtubeLive;
  const access = offline
    ? {
        ...baseAccess,
        label: "Link collection is off in this preview",
        detail:
          "This page runs without the GapLens service, so it cannot fetch comments from a link. Paste or upload the comments instead; the report is built entirely in your browser. Link collection works in the local app.",
      }
    : restrictedYouTube && current === "YouTube"
      ? {
          ...baseAccess,
          label: "Recorded examples & comment uploads",
          detail:
            "Live YouTube collection is restricted on this shared preview. Explore a recorded example, or add this link and bring comments to build your own report.",
        }
      : baseAccess;
  function changeMode(next: "link" | "upload") {
    if (next !== mode) {
      setReading(false);
      setRows([]);
      setFileKey((k) => k + 1);
    }
    setMode(next);
  }
  function select(p: string) {
    setSelected(p);
    changeMode(["YouTube", "Bilibili", "TikTok"].includes(p) ? "link" : "upload");
    onError("");
  }
  function submit(event: FormEvent) {
    if (mode === "link") {
      onExplore(event);
      return;
    }
    event.preventDefault();
    if (reading) return;
    if (!safeSourceUrl(normalized) || detected === "Other") {
      onError("Paste a supported social post or video link, including its platform domain.");
      return;
    }
    try {
      const originals = [...rows, ...(text.trim() ? parseCommentClipboard(text, layout) : [])];
      if (!originals.length) {
        onError("Add at least one actual comment to generate an analysis.");
        return;
      }
      if (onImport(normalized, originals, aiAvailable && useAI)) {
        setText("");
        setRows([]);
        setReading(false);
        setFileKey((k) => k + 1);
      }
    } catch {
      onError(
        "Check the comments: use up to 500 records and 20,000 characters per comment. Use one comment per line, blank lines, or a line containing ---.",
      );
    }
  }
  async function pasteComments(value: string) {
    setText(value);
    onError("");
    if (!autoReport || !value.trim() || !safeSourceUrl(normalized) || detected === "Other") return;
    try {
      const incoming = [...rows, ...parseCommentClipboard(value, layout)];
      if (incoming.length && onImport(normalized, incoming, aiAvailable && useAI)) {
        setText("");
        setRows([]);
        setFileKey((k) => k + 1);
      }
    } catch {
      onError(
        "Could not split the comments. Review the text and choose a comment layout before generating the report.",
      );
    }
  }
  async function readClipboard() {
    try {
      if (!navigator.clipboard?.readText) throw Error();
      const value = await navigator.clipboard.readText();
      if (!value.trim()) {
        onError("The clipboard has no comment text. Copy some comments first.");
        return;
      }
      await pasteComments(value);
    } catch {
      onError("Clipboard access is unavailable. Click the comments box and paste with Ctrl+V or ⌘V.");
      document.getElementById("intake-comments")?.focus();
    }
  }
  let preview: FeedbackUploadRow[] = [];
  try {
    preview = parseCommentClipboard(text, layout);
  } catch {}
  return localize(
    <div className="s-intake">
      <div className="s-intake-top">
        <h2>{workflow === "product" ? "Start with customer feedback." : "Start with your video."}</h2>
        <span>No account needed</span>
      </div>
      <details className="s-platform-options">
        <summary>
          <span>{platformName(current)}</span>
          <span>Change platform</span>
        </summary>
        <div className="s-platform-picker" aria-label="Choose a source platform">
          {PLATFORMS.slice(0, 5).map((p) => (
            <button
              type="button"
              key={p}
              aria-label={p}
              aria-pressed={current === p}
              disabled={busy}
              onClick={() => select(p)}
            >
              <span className={"s-platform-symbol p-" + p.toLowerCase()} aria-hidden="true">
                {p === "Instagram"
                  ? "◎"
                  : p === "Facebook"
                    ? "f"
                    : p === "TikTok"
                      ? "♪"
                      : p === "YouTube"
                        ? "▶"
                        : "𝕏"}
              </span>
              {p}
            </button>
          ))}
          <label className="s-more-platforms">
            <span className="sr-only">More source platforms</span>
            <select
              value={PLATFORMS.slice(5).includes(current) ? current : ""}
              disabled={busy}
              onChange={(e) => select(e.target.value)}
            >
              <option value="" disabled>
                More platforms
              </option>
              {PLATFORMS.slice(5).map((p) => (
                <option key={p} value={p}>
                  {platformName(p)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </details>
      <div className="s-entry-modes" role="group" aria-label="Choose how to add comments">
        <button
          type="button"
          aria-pressed={mode === "link"}
          onClick={() => changeMode("link")}
          disabled={busy}
        >
          Paste a link
        </button>
        <button
          type="button"
          aria-pressed={mode === "upload"}
          onClick={() => changeMode("upload")}
          disabled={busy}
        >
          Bring comments
        </button>
      </div>
      <form onSubmit={submit} className="s-intake-form">
        <label htmlFor="research-link">
          {mode === "upload" ? "Original post or video link" : "Post or video link"}
        </label>
        <div className="s-link-field">
          <span className="s-link-icon" aria-hidden="true">
            ↗
          </span>
          <input
            id="research-link"
            name="social_url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              onError("");
            }}
            placeholder="Paste a video or post link"
            inputMode="url"
            autoComplete="off"
            required
            aria-describedby="s-access-hint"
            disabled={busy}
          />
          {mode === "link" && (
            <button type="submit" className="s-primary" disabled={busy || !url.trim()}>
              {busy
                ? "Fetching comments…"
                : current === "YouTube"
                  ? restrictedYouTube
                    ? "Add this video link"
                    : "Analyze video"
                  : "Explore this link"}
              <span aria-hidden="true">↗</span>
            </button>
          )}
        </div>
        <div id="s-access-hint" className="s-intake-access">
          <strong
            data-live={
              !offline &&
              current === "YouTube" &&
              !restrictedYouTube &&
              !!connections.find((c) => c.platform === "YouTube")?.configured
            }
          >
            {platformName(current)} · {access.label}
          </strong>
          <span className="s-access-short">
            {offline
              ? "Paste or upload comments — the report is built in your browser."
              : current === "YouTube" &&
                  connections.find((c) => c.platform === "YouTube")?.reader_state === "offline"
                ? "Recent captures remain available. New videos may need the reader to reconnect."
                : current === "YouTube" &&
                    !restrictedYouTube &&
                    access.group === "collection" &&
                    connections.find((c) => c.platform === "YouTube")?.configured
                  ? "Available comments open in your report automatically."
                  : "Paste or upload comments to build your report."}
          </span>
          <details className="s-access-explanation">
            <summary>How access works</summary>
            <p>{access.detail}</p>
          </details>
          {url.trim() && detected !== "Other" && detected !== selected && (
            <span>The link identifies {platformName(detected)}. Comments will use that source.</span>
          )}
        </div>
        {recovery}
        {mode === "upload" && (
          <div className="s-direct-comments">
            <details className="s-transfer-steps" open={uploadRequest > 0}>
              <summary>How to bring comments</summary>
              <ol>
                <li>
                  <a
                    href={safeSourceUrl(normalized) && detected !== "Other" ? normalized : undefined}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open the original post ↗
                  </a>
                  <span>Expand the comments or replies you want to study.</span>
                </li>
                <li>
                  <strong>Copy the comment text</strong>
                  <span>
                    Select the actual comments and copy. Leave out usernames, dates and interface buttons when
                    possible.
                  </span>
                </li>
                <li>
                  <strong>Paste here. Your report opens automatically.</strong>
                  <span>
                    We organize the comments, count the signals and build evidence-linked next steps.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                className="s-copy-help"
                onClick={() => setCopyHelp(!copyHelp)}
                aria-expanded={copyHelp}
              >
                Cannot select the comments?
              </button>
              {copyHelp && (
                <p>
                  Try the platform's desktop website. On a phone, use its Copy text option if available. If
                  copying is blocked, upload a TXT or CSV export instead. Screenshots are not supported yet;
                  there is no need to install GitHub.
                </p>
              )}
            </details>

            <div className="s-paste-header">
              <label htmlFor="intake-comments">Paste the comments</label>
              <button type="button" onClick={() => void readClipboard()} disabled={reading || busy}>
                Paste from clipboard ↙
              </button>
            </div>
            <textarea
              id="intake-comments"
              value={text}
              maxLength={200000}
              rows={4}
              disabled={busy || reading}
              placeholder={"Paste comment text here. One comment per line also works."}
              onPaste={(e) => {
                const value = e.clipboardData.getData("text/plain");
                if (value && autoReport && !reading && !busy) {
                  e.preventDefault();
                  void pasteComments(value);
                }
              }}
              onChange={(e) => setText(e.target.value)}
            />
            <details className="s-comment-layout">
              <summary>Import settings</summary>
              <label className="s-auto-report">
                <input
                  type="checkbox"
                  checked={autoReport}
                  onChange={(e) => setAutoReport(e.target.checked)}
                />
                Generate a report when I paste
              </label>
              <label>
                Comment layout
                <select value={layout} onChange={(e) => setLayout(e.target.value as CommentLayout)}>
                  <option value="auto">Detect automatically</option>
                  <option value="lines">One comment per line</option>
                  <option value="blocks">Blank lines between comments</option>
                  <option value="single">Keep as one multiline comment</option>
                </select>
              </label>
              <p>
                Original wording stays intact. Counts describe the pasted sample, not unique viewers or every
                comment on the platform.
              </p>
            </details>
            {preview.length > 0 && (
              <p className="s-paste-preview">
                {preview.length} <span>comments ready to analyze</span>
              </p>
            )}
            {aiAvailable ? (
              <label className="s-auto-report">
                <input type="checkbox" checked={useAI} onChange={(e) => setUseAI(e.target.checked)} />
                Use connected AI for personalized advice
                <small>
                  Up to 30 comments will be sent to the connected model. The full sample remains in your local
                  report.
                </small>
              </label>
            ) : (
              <p className="s-analysis-disclosure">
                Instant reports use local rules. Generative AI is not connected on this deployment.
              </p>
            )}
            <details>
              <summary>Or upload a TXT / CSV file</summary>
              <FeedbackUploadFields key={fileKey} onRecordsChange={setRows} onReadingChange={setReading} />
            </details>
          </div>
        )}
        <details className="s-intake-focus">
          <summary>
            Give the study a focus <span>Optional</span>
          </summary>
          <div className="s-focus-fields">
            <label>
              Product, creator or competitor
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                maxLength={100}
                placeholder="e.g. a coding tutorial or a cooking channel"
              />
            </label>
            <label>
              What do you want to understand?
              <input
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                maxLength={160}
                placeholder="e.g. Which steps should my next video explain?"
              />
            </label>
          </div>
        </details>
        {mode === "upload" && (
          <div className="s-upload-submit">
            <button
              className="s-primary"
              type="submit"
              disabled={busy || reading || !url.trim() || (!rows.length && !text.trim())}
            >
              {reading ? "Reading file…" : "Analyze these comments"}
              <span aria-hidden="true">↗</span>
            </button>
            <small>Read locally. No social account connection required.</small>
          </div>
        )}
      </form>
      <details className="s-access-directory">
        <summary>
          What can each platform do? <span>Access status</span>
        </summary>
        <div className="s-access-groups">
          {[
            { id: "collection", title: "API comment collection" },
            { id: "upload", title: "Upload comments now" },
            { id: "optimizing", title: "Being optimized" },
            { id: "planned", title: "Connections planned" },
          ].map((group) => (
            <section key={group.id}>
              <h3>{group.title}</h3>
              {PLATFORMS.filter((p) => platformAccess(p, connections).group === group.id).map((p) => (
                <button
                  type="button"
                  key={p}
                  onClick={() => {
                    select(p);
                    document.getElementById("research-link")?.focus();
                  }}
                >
                  <strong>{platformName(p)}</strong>
                  <small>{platformAccess(p, connections).label}</small>
                </button>
              ))}
            </section>
          ))}
        </div>
        <p>
          Comment uploads work for all listed platforms. Previews are separate from comments. Planned access
          has no promised launch date.
        </p>
      </details>
    </div>,
  );
}
