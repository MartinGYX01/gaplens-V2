import { summarizeVideo, type VideoStudyInput } from "@gaplens/core";

/** Escape metadata in Markdown tables without changing the original evidence. */
const cell = (value: string | number) => String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const heading = (value: string) => value.replace(/\r?\n/g, " ");

export function creatorMarkdown(
  input: VideoStudyInput,
  t: (s: string) => string,
  translations: Record<string, string> = {},
  context = "",
) {
  const report = summarizeVideo(input);
  // Include the study identity so two exported comparison reports never share anchors.
  const scope = "study-" + encodeURIComponent(input.id).replace(/%/g, "");
  const evidence = new Map(input.signals.map((record, index) => [record.id, index + 1]));
  const label = (index: number) => "E" + String(index).padStart(2, "0");
  const citation = (id: string) => {
    const index = evidence.get(id);
    return index ? `[${label(index)}](#${scope}-e${index})` : "";
  };
  const source = (url: string) => input.sample ? t("Illustrative comment") : url;
  const total = report.audience.length;
  const summary: [string, number][] = [
    ["Audience comments", total],
    ["Viewer questions", report.insight.behaviors.questions.length],
    ["Content requests", report.insight.behaviors.requests.length],
    ["Video friction", report.insight.pain.length],
    ["Positive wording", report.positive.length],
  ];
  const share = (count: number) => total ? Math.round(count / total * 100) + "%" : "—";

  return [
    "# " + heading(input.name),
    input.sample ? t("Contains illustrative comments. These are not market findings.") : t("Source-backed research draft"),
    t("Comments describe audience experience; video visuals and audio were not analyzed."),
    "**" + t("Sources") + ":** " + (input.sample ? t("Illustrative demo — no real source post") : input.post.url),
    "**" + t("Sample coverage") + ":** " + t(input.coverage),
    "**" + t("Original records retained") + ":** " + input.signals.length + " · " +
      t("Creator comments excluded from audience metrics") + ": " + report.insight.creatorComments,
    `- [${t("Automatic comment summary")}](#${scope}-summary)\n` +
      `- [${t("Content gaps & smaller issues")}](#${scope}-findings)\n` +
      `- [${t("All original comments")}](#${scope}-originals)\n` +
      `- [${t("Your next video")}](#${scope}-next)`,
    `<a id="${scope}-summary"></a>`,
    "## " + t("Automatic comment summary"),
    `| ${t("Signal")} | ${t("Comments in sample")} | ${t("Share of audience sample")} |\n` +
      "| --- | ---: | ---: |\n" +
      summary.map(([name, count]) => `| ${cell(t(name))} | ${count} / ${total} | ${share(count)} |`).join("\n"),
    t("Positive and friction counts may overlap in mixed comments. Creator statements are excluded. Text matches are a research draft, not a complete sentiment model."),
    `<a id="${scope}-findings"></a>`,
    "## " + t("Content gaps & smaller issues"),
    ...(report.problems.length ? report.problems.flatMap(problem => [
      "### " + t(problem.title),
      "**" + t("Supporting comments") + ":** " + problem.evidence.length + " / " + total + " · " + share(problem.evidence.length),
      ...problem.children.flatMap(child => [
        "#### " + t(child.title),
        child.evidence.map(record => citation(record.id)).filter(Boolean).join(" · "),
        ...child.evidence.map(record => "> " + record.raw_evidence.replace(/\r?\n/g, "\n> ") + "\n\n" + source(record.source_url)),
      ]),
    ]) : [t("No actionable theme was detected in this sample.")]),
    `<a id="${scope}-originals"></a>`,
    "## " + t("All original comments"),
    ...input.signals.flatMap((record, index) => [
      `<a id="${scope}-e${index + 1}"></a>`,
      "### " + label(index + 1) + " · " + heading(record.author_id || t("Unknown author")) + " · " +
        (record.timestamp.slice(0, 10) || t("Date unknown")),
      "**" + t("Source record") + ":** " + heading(record.source_record_id) + " · " +
        heading(record.source) + (record.author_role === "creator" ? " · " + t("Creator comment") : ""),
      ...(translations[record.source_record_id] ? [
        t("CURATED ENGLISH TRANSLATION") + ": " + translations[record.source_record_id],
        t("ORIGINAL SOURCE TEXT") + ":",
      ] : []),
      // Preserve every original verbatim, including creator statements and unclassified comments.
      record.raw_evidence,
      source(record.source_url),
    ]),
    context,
    `<a id="${scope}-next"></a>`,
    "## " + t("Your next video"),
    ...report.insight.clusters.slice(0, 3).flatMap(cluster => [
      "### " + t(cluster.nextTitle),
      "**" + t("Supporting comments") + ":** " + cluster.pain.map(record => citation(record.id)).filter(Boolean).join(" · "),
      t(cluster.action),
      "**" + t("Suggested opening · first 10 seconds") + ":** " + t(cluster.hook),
      cluster.outline.map((line, index) => (index + 1) + ". " + t(line)).join("\n"),
      "**" + t("HOW TO CHECK IT") + ":** " + t(cluster.test),
    ]),
    t("Questions are not confirmed unanswered until you check the video. No retention or market-size inference is made."),
  ].filter(Boolean).join("\n\n");
}
