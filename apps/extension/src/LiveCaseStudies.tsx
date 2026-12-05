import { createSampleWorkspace } from "@gaplens/core";
import { useLocale } from "./i18n";
import { CREATOR_EXAMPLES, EXAMPLES, exampleStudy } from "./studio-examples";
import { ExampleSpecimen } from "./CommentSpecimen";
import { referencesFor } from "./reference-catalog";
import { verifiedReview } from "./verified-review";
import youtubeSnapshot from "./youtube-snapshot.json";

/** Counts and reference previews come from the same evidence used to open the report. */
export function LiveCaseStudies({ workflow, onOpen }: {
  workflow: "product" | "creator";
  onOpen: (id: string) => void;
}) {
  const { t, localize } = useLocale();
  const examples = workflow === "product"
    ? EXAMPLES.filter((e) => ["subscription"].includes(e.id))
    : [CREATOR_EXAMPLES[0]!];
  return localize(<>
    <div className="s-section-title s-case-heading">
      <div><p className="s-kicker">OPEN THE EVIDENCE. EXPLORE THE DECISION.</p><h2>1-click case studies.</h2></div>
      <p>Open a complete, interactive report. No setup or API key. Every sample is labeled.</p>
    </div>
    <div className="s-example-grid s-case-grid">
      {workflow === "product" && <button type="button" className="s-example s-case" onClick={() => onOpen("competitors")}>
        <div className="s-case-top"><span className="s-platform-badge">Reddit · GitHub · App Store</span><span className="s-case-provenance">Illustrative demo</span></div>
        <div className="s-example-copy"><span className="s-case-workflow">Competitor research</span><h3>Planning tools. Where users switch.</h3><p>Compare Motion, Sunsama, Todoist and Notion across the same evidence dimensions.</p></div>
        <div className="s-case-snapshot"><p>Switching intent · workarounds · payment expressions</p></div>
        <div className="s-case-bottom"><span className="s-case-count"><strong>{createSampleWorkspace().signals.length}</strong><span>sample comments</span></span><span className="s-preview-tags"><span>4 competitors</span><span>Comparison matrix</span></span><span className="s-case-open">Open competitor report <span aria-hidden="true">↗</span></span></div>
      </button>}
      {examples.map((e) => {
        const d = exampleStudy(e.id);
        const references = referencesFor({ id: d.product.id, name: d.product.name, post: d.study.post, signals: d.signals, coverage: d.study.coverage, sample: true });
        return <button type="button" key={e.id} className="s-example s-case" onClick={() => onOpen(e.id)}>
          <div className="s-case-top"><span className="s-platform-badge" data-platform={e.platform}>{e.platform}</span><span className="s-case-provenance">Illustrative demo</span></div>
          <div className="s-example-copy"><span className="s-case-workflow">{workflow === "product" ? "Product intelligence" : "Creator intelligence"}</span><h3>{e.name}</h3><p>{e.caption}</p></div>
          <div className="s-example-art"><ExampleSpecimen id={e.id} /></div>
          <div className="s-case-bottom"><span className="s-case-count"><strong>{d.signals.length}</strong> <span>sample comments</span></span>
            <span className="s-preview-tags"><span>{workflow === "product" ? "Unmet needs" : "Content hooks"}</span><span>{workflow === "product" ? "Pain points" : "Next-video brief"}</span>
              {references.length > 0 && <span title={references.map((r) => r.title).join(" · ")}>{references.length} {t("reference videos")}</span>}</span>
            <span className="s-case-open">Open full report <span aria-hidden="true">↗</span></span></div>
        </button>;
      })}
      {workflow === "creator" ? <>
        <button type="button" className="s-example s-case s-case-comparison" onClick={() => onOpen("comparison")}>
          <div className="s-case-top"><span className="s-platform-badge" data-platform="YouTube">YouTube</span><span className="s-case-provenance">Illustrative demo</span></div>
          <div className="s-example-copy"><span className="s-case-workflow">Video comparison</span><h3>Two videos. Different audience needs.</h3><p>Compare a full tutorial with a quick walkthrough. See which requests repeat in each sample.</p></div>
          <div className="s-case-versus"><span><b>{CREATOR_EXAMPLES[0]!.comments.length}</b><small>Video A</small></span><i>↔</i><span><b>{CREATOR_EXAMPLES[1]!.comments.length}</b><small>Video B</small></span></div>
          <div className="s-case-bottom"><span className="s-case-count"><strong>2</strong> <span>separate samples</span></span><span className="s-preview-tags"><span>Comparison matrix</span><span>Evidence by video</span></span><span className="s-case-open">Open comparison <span aria-hidden="true">↗</span></span></div>
        </button>
        <button type="button" className="s-example s-case" onClick={() => onOpen("youtube")}>
          <div className="s-case-top"><span className="s-platform-badge" data-platform="YouTube">YouTube</span><span className="s-case-provenance is-captured">Saved snapshot</span></div>
          <div className="s-example-copy"><span className="s-case-workflow">Captured public feedback</span><h3 data-original>Learn Python · freeCodeCamp</h3><p>A curated public discussion with native comment links. One creator comment is excluded from audience metrics.</p></div>
          <div className="s-case-snapshot"><span aria-hidden="true">↳</span><p data-original>{youtubeSnapshot.records.find((r) => r.author_role !== "creator")?.text}</p></div>
          <div className="s-case-bottom"><span className="s-case-count"><strong>{youtubeSnapshot.records.length}</strong> <span>captured originals</span></span><span className="s-preview-tags"><span>Source permalinks</span><span>Python references</span></span><span className="s-case-open">Open captured study <span aria-hidden="true">↗</span></span></div>
        </button>
      </> : <button type="button" className="s-example s-case" onClick={() => onOpen("airpods")}>
        <div className="s-case-top"><span className="s-platform-badge" data-platform="Bilibili">Bilibili</span><span className="s-case-provenance is-captured">Saved snapshot</span></div>
        <div className="s-example-copy"><span className="s-case-workflow">Product intelligence</span><h3 data-original>AirPods 4 vs AirPods Pro 3</h3><p>Explore fit, comfort and noise cancellation through captured customer feedback.</p></div>
        <div className="s-case-snapshot"><span aria-hidden="true">↳</span><p>Source-linked originals, with a clear boundary between observation and a product hypothesis.</p></div>
        <div className="s-case-bottom"><span className="s-case-count"><strong>{verifiedReview.records.length}</strong> <span>captured originals</span></span><span className="s-preview-tags"><span>Comfort & fit</span><span>Product gaps</span></span><span className="s-case-open">Open product report <span aria-hidden="true">↗</span></span></div>
      </button>}
    </div>
    <p className="s-case-disclosure">Interactive reports use bundled evidence. Saved snapshots are not a fresh live collection; illustrative comments are invented.</p>
  </>);
}
