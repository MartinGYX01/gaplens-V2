import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { LocaleProvider } from "../apps/extension/src/i18n";
import { CreatorWorkbench } from "../apps/extension/src/CreatorWorkbench";
import { VideoComparison } from "../apps/extension/src/VideoComparison";
import { exampleStudy } from "../apps/extension/src/studio-examples";
import { compareVideos, creatorTopics, type VideoStudyInput } from "@gaplens/core";

let root: Root, host: HTMLDivElement;
function example(id: string): VideoStudyInput {
  const value = exampleStudy(id);
  return { id: value.product.id, name: value.product.name, post: value.study.post, signals: value.signals, sample: true, coverage: value.study.coverage };
}
beforeEach(() => {
  localStorage.clear();
  history.replaceState({}, "", "/");
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network unavailable"));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it("each comparison cell cites only its own matching originals and uses its own denominator", async () => {
  history.replaceState({}, "", "/?compare=demo");
  await act(async () => root.render(createElement(LocaleProvider, null, createElement(VideoComparison, { studies: [], active: "", onSave: (studies) => studies }))));
  const comparison = compareVideos(example("creator-tutorial"), example("recipe-short"));
  const rows = [...host.querySelectorAll(".v-matrix tbody tr")];
  expect(rows).toHaveLength(comparison.rows.length);
  comparison.rows.forEach((row, index) => {
    const cells = rows[index]!.querySelectorAll("td");
    [row.left, row.right].forEach((records, side) => {
      const total = side === 0 ? comparison.left.audience.length : comparison.right.audience.length;
      expect(cells[side]!.querySelector(".r-metric-value")!.textContent).toBe(`${records.length} / ${total}`);
      const citations = [...cells[side]!.querySelectorAll<HTMLDetailsElement>(".s-citation")];
      expect(citations.map((citation) => citation.dataset.evidenceId)).toEqual(records.map((record) => record.id));
      citations.forEach((citation, evidenceIndex) => expect(citation.querySelector(".s-record-quote")!.textContent).toBe(records[evidenceIndex]!.raw_evidence));
    });
  });
  const ids = [...host.querySelectorAll("[id]")].map((node) => node.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it("a request card opens its selected production brief and sends the exact evidence ID to inspection", async () => {
  const input = example("creator-tutorial"), onEvidence = vi.fn();
  await act(async () => root.render(createElement(LocaleProvider, null, createElement(CreatorWorkbench, { input, studies: [input], aiAvailable: false, onEvidence, onOpenStudy: vi.fn(), hasAIReport: true }))));
  const topic = creatorTopics(input)[1]!;
  const card = host.querySelectorAll<HTMLElement>(".cw-insight-grid > article")[1]!;
  const drawer = host.querySelector<HTMLDetailsElement>(".cw-alternative-plan")!;
  expect(drawer.open).toBe(false);
  await act(async () => card.querySelector<HTMLButtonElement>(".r-card-action")!.click());
  expect(drawer.open).toBe(true);
  expect(host.querySelector<HTMLSelectElement>(".cw-production-brief select")!.value).toBe(topic.id);
  expect(host.querySelector(".cw-production-brief h4")!.textContent).toBe(topic.nextTitle);
  expect(document.activeElement).toBe(host.querySelector(".cw-production-brief"));
  await act(async () => card.querySelector<HTMLButtonElement>(".s-citation-preview button")!.click());
  expect(onEvidence).toHaveBeenCalledWith(topic.pain[0]!.id);
});

it("creator briefing labels translate while the cited original remains unchanged", async () => {
  localStorage.setItem("gaplens:language", "zh");
  const input = example("creator-tutorial");
  await act(async () => root.render(createElement(LocaleProvider, null, createElement(CreatorWorkbench, { input, studies: [input], aiAvailable: false, onEvidence: vi.fn(), onOpenStudy: vi.fn() }))));
  expect(host.querySelector(".r-kpi-strip")!.textContent).toContain("观众样本");
  expect(host.querySelector(".cw-insights")!.textContent).toContain("待验证的内容切入点");
  expect(host.querySelector(".cw-insights")!.textContent).not.toContain("Content hook to test");
  expect(host.querySelector(".cw-insights .s-record-quote")!.textContent).toBe(creatorTopics(input)[0]!.pain[0]!.raw_evidence);
});
