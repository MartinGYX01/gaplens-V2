import type { VideoStudyInput } from "@gaplens/core";
import { isMarketResearch } from "../../../backend/intelligence/market-research";
import positions from "./competitor-positioning.json";
import { referencesFor } from "./reference-catalog";

const cell = (value: string | number) => String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const link = (label: string, url: string) => `[${label.replace(/[\[\]\\]/g, "\\$&").replace(/\r?\n/g, " ")}](<${url}>)`;

export function researchAppendix(input: VideoStudyInput, language: "zh" | "en") {
  const c = (zh: string, en: string) => language === "zh" ? zh : en;
  const refs = referencesFor(input);
  const parts = [
    "## " + c("参考视频", "Reference videos"),
    ...(refs.length ? [
      `| ${c("参考视频", "Reference video")} | ${c("创作者", "Creator")} | ${c("标题核对日期", "Title verified")} |\n` +
      "| --- | --- | --- |\n" +
      refs.map(video => `| ${cell(link(video.title, video.url))} | ${cell(video.creator)} | ${video.verified_at.slice(0, 10)} |`).join("\n"),
    ] : [c("暂无与本研究主题匹配的参考视频。", "No topic-matched reference videos are attached to this study.")]),
    c("已核对公开标题，未分析其评论或画面。", "Public titles verified; reference comments and footage were not analyzed."),
  ];
  let result: unknown;
  try {
    result = JSON.parse(localStorage.getItem("gaplens:market:" + input.id) || "null");
  } catch {
    parts.push(c("已保存的公开来源研究暂时无法读取，未将其作为证据导出。", "Saved public-source research could not be read and is not included as evidence."));
    return "\n" + parts.join("\n\n") + "\n";
  }
  if (!isMarketResearch(result)) {
    parts.push(c("未附上有效的已保存公开来源研究。", "No valid saved public-source research is attached."));
    return "\n" + parts.join("\n\n") + "\n";
  }

  parts.push(
    "## " + c("行业与竞品研究", "Industry and competitor research"),
    "**" + c("研究问题：", "Research question: ") + "** " + result.query,
    "**" + c("采集日期：", "Retrieved: ") + "** " + result.fetched_at,
    "**" + c("模式：", "Mode: ") + "** " + (result.mode === "snapshot" ? c("已保存快照", "saved snapshot") : c("公开来源查询", "public-source query")),
    "**" + c("保留的来源摘录：", "Source excerpts retained: ") + "** " + result.evidence.length + " · " +
      c("与视频评论分开统计。", "Counted separately from video comments."),
    `| ${c("来源覆盖", "Source coverage")} | ${c("状态", "Status")} | ${c("返回摘录", "Returned excerpts")} |\n` +
      "| --- | --- | ---: |\n" +
      result.coverage.map(source => `| ${cell(source.source)} | ${source.status === "collected" ? c("已获取", "collected") : c("暂不可用", "unavailable")} | ${source.count} |`).join("\n"),
    c("每条摘录均保留原文、作者、日期和公开来源链接；仅为短摘录，并非完整讨论。", "Each excerpt retains its wording, author, date and public source link. These are short excerpts, not complete discussions."),
    ...result.evidence.flatMap((record, index) => [
      "### R" + String(index + 1).padStart(2, "0") + " · " + record.source,
      "> " + record.text.replace(/\r?\n/g, "\n> "),
      record.url,
      (record.author || c("作者未知", "Unknown author")) + " · " + (record.timestamp || c("日期未知", "Date unknown")),
    ]),
    "## " + c("竞品公开定位", "Published competitive positioning"),
  );
  const curated = (input.sample || input.post.url.includes("rfscVS0vtbw")) && /tutorial|coding|code|programming|教程|编程/i.test(result.query);
  parts.push(
    `| ${c("竞品", "Competitor")} | ${c("定位与核对状态", "Positioning and verification")} | ${c("公开来源", "Public source")} |\n` +
      "| --- | --- | --- |\n" +
      (curated ? positions.map(position => `| ${cell(position.name)} | ${cell(c(position.zh, position.en))} | ${cell(link(c("定位来源", "Positioning source"), position.url))} |`) :
        result.competitors.map(competitor => `| ${cell(competitor.name)} | ${competitor.status === "published" ? c("已核对仓库归属；Issue 不代表完整产品审计。", "Verified repository mapping; issues are not a complete product audit.") : c("待核对：尚未确认官网及功能归属。", "Needs verification: official ownership and features are unconfirmed.")} | ${cell(link(competitor.status === "research_link" ? c("核对链接", "Verification link") : c("公开仓库", "Public repository"), competitor.source_url))} |`)).join("\n"),
    c("范围仅包含本次返回的公开来源，不代表全网覆盖；未找到某功能不能证明竞品从未考虑过。", "Coverage is limited to returned public sources. A missing feature result does not prove a competitor never considered it."),
  );
  return "\n" + parts.join("\n\n") + "\n";
}
