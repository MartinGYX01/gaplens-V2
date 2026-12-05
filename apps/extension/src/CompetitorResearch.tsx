import type {ReactNode} from 'react';
import {ProductAdvice} from './ProductAdvice';
import { useLocale } from './i18n';
import { EvidenceCitations } from './CommentSpecimen';
import platformTests from '../../../docs/platform-live-results.json';
import { useState, useEffect, useRef } from 'react';
import type { Workspace, EvidenceSignal, SignalType, Source } from '@gaplens/types';
import { competitorResearch, buildRecommendations, dedupeSignals } from '@gaplens/core';
import { IMPORT_PLATFORMS, normalizePlatformRecords, recordsToSignals, type ImportedRecord } from '@gaplens/adapters';
const typeLabels: Record<SignalType, string> = { pain: '用户不满', switching: '离开 / 迁移', workaround: '替代办法', money: '付费表达' };
interface Props { advice?:ReactNode; toolsOnly?: boolean; workspace: Workspace; commit: (next: Workspace) => string; onEvidence: (id: string) => void; onSignals: (id: string) => void }
type Capability = { providers: { id: string; configured: boolean; model: string; region: string }[]; platforms: { source: string; mode: string; note: string }[] };
const fallbackPlatforms = IMPORT_PLATFORMS.filter(s => s !== 'Other').map(source => ({ source, mode: 'JSON / 手动导入', note: '在线收集需要本机服务；不代表所有平台均已自动接入。' }));
function EvidenceQuote({ text }: { text: string }) {
  const match = text.match(/(?:stopped using|cancelled|moved away|export loses relationships|would pay|would buy|(?:wrote|written) a small script|spreadsheet|by hand|manually|recreate the links|task history|recurring cost|subscription|付费|迁移|手动|换成|丢失)/i);
  if (!match || match.index === undefined) return <p data-original>“{text}”</p>;
  const index = match.index;
  return <p data-original>“{text.slice(0,index)}<mark>{match[0]}</mark>{text.slice(index+match[0].length)}”</p>;
}
function CompetitorMatrix({ workspace, onEvidence }: { workspace: Workspace; onEvidence: (id: string) => void }) {
  const { language, t } = useLocale();
  const tr = (en: string, zh: string) => language === 'zh' ? zh : en;
  const columns = workspace.competitors.map(c => competitorResearch(workspace, c));
  const patterns: {type: SignalType; en: string; zh: string}[] = [
    {type:'pain', en:'Pain points', zh:'痛点'},
    {type:'switching', en:'Switching intent', zh:'迁移意向'},
    {type:'workaround', en:'Workarounds', zh:'替代办法'},
    {type:'money', en:'Payment expressions', zh:'付费表达'},
  ];
  if (!columns.length) return null;
  return <section className="research-comparison" aria-label={tr('Competitor comparison matrix','竞品对照矩阵')}>
    <div className="report-section-heading"><div><span className="eyebrow">{tr('SIDE-BY-SIDE EVIDENCE','并排核对证据')}</span><h3>{tr('Where the gaps differ','对照竞品缺口')}</h3></div><p>{tr('Compare the same dimensions. Counts describe this sample; they do not rank product quality or market size.','使用同一维度对照。数量只描述当前样本，不代表产品质量排名或市场规模。')}</p></div>
    <div className="research-matrix-scroll" tabIndex={0} role="region" aria-label={tr('Scrollable competitor comparison','可横向滚动的竞品对照')}>
      <table className="research-matrix">
        <caption>{tr('Source coverage, reviewed behaviors and evidence-linked gaps by competitor','各竞品的来源覆盖、已复核行为与证据关联缺口')}</caption>
        <thead><tr><th scope="col">{tr('Research dimension','研究维度')}</th>{columns.map(r=><th scope="col" key={r.competitor.id}><strong data-original>{r.competitor.name}</strong><span className={'research-kind'+(r.sample?' is-sample':'')}>{r.sample?tr('Illustrative sample','虚构演示样本'):tr('Source records','来源记录')}</span></th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">{tr('Originals / reviewed','原文 / 已复核')}</th>{columns.map(r=><td key={r.competitor.id}><strong className="research-matrix-count">{r.records.length} <small>/ {r.reviewed.length}</small></strong><span className="research-matrix-note">{r.pending} {tr('unreviewed','待复核')}</span></td>)}</tr>
          <tr><th scope="row">{tr('Source coverage','来源覆盖')}</th>{columns.map(r=><td key={r.competitor.id}>{r.sources.map(t).join(' · ')||tr('No sources','无来源')}<small className="research-matrix-note">{r.oldest?`${r.oldest.slice(0,10)} → ${r.newest?.slice(0,10)}`:tr('No date coverage','无时间覆盖')}</small></td>)}</tr>
          {patterns.map(pattern=><tr key={pattern.type}><th scope="row">{tr(pattern.en,pattern.zh)}<small>{tr('Reviewed records','已复核记录')}</small></th>{columns.map(r=>{const records=r.reviewed.filter(s=>s.signal_type===pattern.type);return <td key={r.competitor.id}><strong className="research-matrix-count">{records.length}</strong>{records.length?<EvidenceCitations records={records} onEvidence={onEvidence} limit={1}/>:<span className="research-matrix-note">{tr('No reviewed evidence','无已复核证据')}</span>}</td>;})}</tr>)}
          <tr className="research-gap-row"><th scope="row">{tr('Leading gap to validate','优先验证的缺口')}</th>{columns.map(r=>{const gap=r.gaps[0];return <td key={r.competitor.id}>{gap?<><strong>{t(gap.title)}</strong><p>{t(r.angle?.action||gap.hypothesis)}</p><EvidenceCitations records={gap.evidence} onEvidence={onEvidence} limit={1}/></>:<span className="research-matrix-note">{r.pending?tr('Review and link originals first','先复核并关联原文'):tr('Collect evidence first','先补充证据')}</span>}</td>;})}</tr>
        </tbody>
      </table>
    </div>
  </section>;
}
export function CompetitorResearch({ workspace, commit, onEvidence, onSignals, toolsOnly = false, advice }: Props) {
  const workspaceRef = useRef(workspace); workspaceRef.current = workspace;
  const { language, localize } = useLocale();
  const tr = (en: string, zh: string) => language === 'zh' ? zh : en;
  const [view, setView] = useState<'research' | 'recommendations'>('research');
  const [tools, setTools] = useState(toolsOnly);
  const [capabilities, setCapabilities] = useState<Capability>({ providers: [], platforms: fallbackPlatforms });
  const [platform, setPlatform] = useState<Source>('GitHub');
  const [product, setProduct] = useState(workspace.competitors[0]?.id || '');
  const [url, setUrl] = useState('');
  const [json, setJson] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [provider, setProvider] = useState('qwen');
  const [modelSuggestions, setModelSuggestions] = useState<{ title: string; rationale: string; next_step: string; evidence_ids: string[] }[]>([]);
  const [modelSignature, setModelSignature] = useState('');
  const [coverage, setCoverage] = useState('');
  const [preview, setPreview] = useState<ImportedRecord[]>([]);
  const [previewProduct, setPreviewProduct] = useState('');
  const [previewPlatform, setPreviewPlatform] = useState<Source>('GitHub');
  const [previewSource, setPreviewSource] = useState<'manual' | 'connector'>('manual');
  useEffect(() => { let live = true; fetch('/api/capabilities').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(data => { if (live && Array.isArray(data.providers) && Array.isArray(data.platforms)) setCapabilities(data); }).catch(() => { if (live) setStatus('当前未连接本机 API；JSON 导入可用，模型与 URL 收集需要 npm run dev。'); }); return () => { live = false; }; }, []);
  const profile = workspace.builder_profile || { audience: language === 'en' ? 'Independent developers and freelancers' : '独立开发者与自由职业者', focus: '', constraints: language === 'en' ? 'Solo builder · validate a prototype within two weeks' : '单人 · 两周内验证原型' };
  const recommendations = buildRecommendations({ ...workspace, builder_profile: profile });
  const actual = workspace.signals.filter(s => s.provenance !== 'sample');
  const signature = JSON.stringify({ evidence: actual, profile, language });
  const modelCurrent = modelSignature === signature;
  async function api(path: string, payload: unknown) { const response = await fetch(`/api/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); const body = await response.json(); if (!response.ok) throw new Error(body.error || '请求失败。'); return body; }
  function previewJson() { try { setPreview(normalizePlatformRecords(platform, JSON.parse(json))); setPreviewProduct(product); setPreviewPlatform(platform); setPreviewSource('manual'); setCoverage('你提供的 JSON；真实性与采集范围需要核对。'); setStatus('已解析，检查原文后再导入。'); } catch (e) { setPreview([]); setStatus(e instanceof SyntaxError ? 'JSON 格式错误。' : e instanceof Error ? e.message : 'JSON 格式错误。'); } }
  async function collect() { setBusy(true); setPreview([]); try { const body = await api('collect', { source: platform, url }); setPreview(body.records); setPreviewProduct(product); setPreviewPlatform(platform); setPreviewSource('connector'); setCoverage(body.coverage); setStatus('已取得原文，预览并确认竞争产品归属后再导入。'); } catch (e) { setStatus(e instanceof Error ? e.message : '收集失败。'); } finally { setBusy(false); } }
  function confirmImport() { if (!workspace.competitors.some(c => c.id === previewProduct)) { setStatus('请选择有效的竞争产品。'); return; } const next = dedupeSignals([...workspace.signals, ...recordsToSignals(previewPlatform, preview, previewProduct, previewSource)]); const count = next.length - dedupeSignals(workspace.signals).length; const warning = commit({ ...workspace, signals: next }); setPreview([]); setStatus(warning || `新增 ${count} 条，去重 ${preview.length - count} 条；分类仍待复核，尚未生成 Gap 结论。`); }
  async function analyze() { setBusy(true); setModelSuggestions([]); try { const selectedEvidence = actual.filter(s => s.competitor_id === product).slice(0,30); if (!selectedEvidence.length) throw new Error('当前分析需要 1–30 条真实证据；样本不会发送给模型。'); const body = await api('analyze', { provider, signals: selectedEvidence, profile, language }); if (workspaceRef.current !== workspace) throw new Error('分析期间工作区已改变；结果未应用，请重新生成。'); const byId = new Map<string, any>(body.result.classifications.map((c: any) => [c.id, c])); const next = { ...workspace, signals: workspace.signals.map(s => { const c = byId.get(s.id); return c ? { ...s, signal_type: c.type, confidence: c.confidence, classification_reason: `${body.provider}/${body.model}：${c.reason}（引用：${c.quote}）`, review_status: 'pending' as const } : s; }) }; const warning = commit(next); setModelSignature(JSON.stringify({ evidence: next.signals.filter(s => s.provenance !== 'sample'), profile, language })); setModelSuggestions(body.result.recommendations); setView('recommendations'); setStatus(warning || '模型建议已生成；引用已校验，分类仍需人工复核。'); } catch (e) { setStatus(e instanceof Error ? e.message : '分析失败。'); } finally { setBusy(false); } }
  return localize(<div className="competitor-research">
    {<><section className="research-hero"><div><p className="eyebrow">RESEARCH COVERAGE</p><h2>研究概览</h2><p>先核对证据覆盖，再决定哪些问题值得验证。</p></div><div className="hero-index"><strong>{actual.length}</strong><span>条真实记录</span><small>{actual.filter(s => s.review_status === 'pending').length} 待复核 · {workspace.competitors.length} 个竞争产品</small><button onClick={() => { setTools(!tools); setStatus(''); }}>{tools ? '收起导入与模型' : '多平台导入 / 国内模型'} ↗</button></div></section>
    <div className="research-tabs" role="tablist" aria-label="竞争研究视图"><button role="tab" aria-selected={view === 'research'} onClick={() => setView('research')}>竞品研究 <span>01</span></button><button role="tab" aria-selected={view === 'recommendations'} onClick={() => setView('recommendations')}>下一步开发建议 <span>02</span></button><small>原文优先 · 待复核记录不用于开发建议</small></div>
    <div className="s-executive-kpis research-kpis" aria-label={tr('Research coverage summary','研究覆盖摘要')}>
      <div><strong>{workspace.competitors.length}</strong><span>{tr('Competitors','竞争产品')}</span></div>
      <div><strong>{dedupeSignals(actual).length}</strong><span>{tr('Source records','来源记录')}</span></div>
      <div><strong>{dedupeSignals(actual).filter(s=>s.review_status!=='pending').length}</strong><span>{tr('Reviewed source records','已复核来源记录')}</span></div>
      <div><strong>{dedupeSignals(workspace.signals).filter(s=>s.provenance==='sample').length}</strong><span>{tr('Illustrative records','虚构演示记录')}</span></div>
    </div></>}
    {status && <div className="message" role="status">{status}</div>}
    {tools && <section className="source-tools"><div className="section-heading"><h2>导入真实原文，选择分析模型</h2><span className="editorial-label">LOCAL PIPELINE</span></div><div className="source-form"><label>竞争产品归属<select disabled={busy} aria-label="导入竞争产品" value={product} onChange={e => { setProduct(e.target.value); setPreview([]); }}>{workspace.competitors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>来源平台<select disabled={busy} aria-label="导入平台" value={platform} onChange={e => { setPlatform(e.target.value as Source); setPreview([]); }}>{IMPORT_PLATFORMS.map(s => <option key={s} value={s}>{s}</option>)}</select></label></div>
      <div className="source-form"><label>公开来源链接<input aria-label="来源链接" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://github.com/owner/repo/issues"/></label><button disabled={busy} onClick={() => void collect()}>{busy ? '处理中…' : '获取原文并预览'}</button></div>
      <label>原生平台 JSON 或统一 records JSON<textarea aria-label="平台 JSON" value={json} onChange={e => setJson(e.target.value)} rows={4} placeholder={'{"records":[{"id":"原文ID","text":"完整反馈","url":"https://原帖","timestamp":"2026-10-09T00:00:00Z","author_id":"来源内作者ID"}]}'}/></label><button disabled={busy || !json.trim()} onClick={previewJson}>解析 JSON 并预览</button>
      {!!preview.length && <div className="import-preview"><h3>{preview.length} 条待导入原文</h3><p>{coverage}</p>{preview.slice(0,3).map(r => <blockquote key={r.id}><span data-original>{r.text.slice(0,450)}</span><small>{r.timestamp} · <a href={r.url} target="_blank" rel="noreferrer">核对来源 ↗</a></small></blockquote>)}<p>请确认这些内容属于所选竞品；抓取成功不代表相关性成立。分类先标为待复核。</p><button className="primary" onClick={confirmImport}>确认归属并导入</button></div>}
      <p className="platform-test-note">{language === 'en' ? `Tested ${platformTests.checked_at.slice(0,10)} on this local network, not a mainland China network. A single test does not guarantee ongoing availability.` : `测试日期 ${platformTests.checked_at.slice(0,10)}，使用本机网络，并非中国大陆网络。单次通过不代表持续可用。`}</p><div className="platform-matrix">{capabilities.platforms.map(p => { const test = platformTests.results.find(t => t.source === p.source); return <div key={p.source}><strong>{p.source}</strong><span>{p.mode}</span><p>{p.note}</p><small className="live-result">{test ? (language === 'en' ? (test.status.includes('passed') ? `Live test: ${'records' in test ? test.records : 0} records parsed` : test.status === 'key_missing' ? 'Live test: key missing' : 'Live test: no import completed') : (test.status.includes('passed') ? `实测：${'records' in test ? test.records : 0} 条解析通过` : test.status === 'key_missing' ? '实测：缺少 Key' : '实测：未完成导入')) : ''}</small></div>; })}</div>
      <section className="model-settings"><div><h3>国内模型服务</h3><p>只发送真实原文与开发目标；密钥保留在本机服务端。切换模型不会获得额外平台访问权限。</p></div><label>模型供应商<select aria-label="国内模型" value={provider} onChange={e => { setProvider(e.target.value); setModelSuggestions([]); }}><option value="qwen">千问 · 阿里云北京</option><option value="deepseek">DeepSeek · 官方 API</option></select></label><p className="provider-state">{capabilities.providers.find(p => p.id === provider)?.configured ? `已配置 · ${capabilities.providers.find(p => p.id === provider)?.model}` : '未配置服务端 Key / API Host · 未完成真实模型调用'}</p><button disabled={busy || !capabilities.providers.find(p => p.id === provider)?.configured} className="primary" onClick={() => void analyze()}>发送真实证据并生成建议</button></section>
    </section>}
    {view === 'research' && advice}
    {toolsOnly && <p>{language === 'zh' ? '模型分析最多发送所选产品的前 30 条真实反馈；报告保留全部原文。' : 'Model analysis sends up to 30 source records for the selected product; the report retains all originals.'}</p>}
    {toolsOnly && modelSuggestions.length > 0 && <section className="model-recommendations"><h3>{language === 'zh' ? '模型补充建议' : 'Additional model recommendations'}</h3>{!modelCurrent ? <p>{language === 'zh' ? '输入已改变，请重新生成。' : 'Inputs changed. Generate again.'}</p> : modelSuggestions.map((r,i)=><article key={i}><h4 data-original>{r.title}</h4><p data-original>{r.rationale}</p><p data-original>{r.next_step}</p><EvidenceCitations records={r.evidence_ids.map(id=>workspace.signals.find(s=>s.id===id)).filter((s):s is EvidenceSignal=>!!s)} onEvidence={onEvidence}/><div className="citation-buttons">{r.evidence_ids.map(id=><button key={id} onClick={()=>onEvidence(id)}>{language === 'zh' ? '查看引用原文' : 'View cited original'} ↗</button>)}</div></article>)}</section>}
    {(view === 'research' ? <><CompetitorMatrix workspace={workspace} onEvidence={onEvidence}/><details className="research-record-details"><summary>{tr('Inspect competitor briefs and original excerpts','核对各竞品简报与原文摘录')}</summary><div className="research-grid">{workspace.competitors.map((c,i) => { const r = competitorResearch(workspace,c); const top = r.gaps[0]; return <article className="research-card competitor-card" key={c.id}>
      <div className="research-card-header"><span className={`product-icon color-${i%4}`}>{c.name[0]}</span><div><h3>{c.name}</h3><p data-original>{c.category}</p></div><span className="research-kind">{r.sample ? '演示研究' : '真实记录'}</span></div>
      <div className="research-body"><div className="research-left"><div className="research-summary"><small>当前记录反映的竞争切入点</small><h4>{top?.title || (r.pending ? '原文已导入，等待分类与关联' : '证据尚不足，先补齐原文')}</h4><p>{top ? (language === 'en' ? `${top.evidence.length} of ${r.reviewed.length} ${r.sample ? 'sample' : 'reviewed'} records concern this gap (${r.gap_share}%). ${top.counts.switching} switching signals; ${top.counts.money} willingness-to-pay signals.` : `${top.evidence.length}/${r.reviewed.length} 条${r.sample ? '样本' : '已分类记录'}关联此问题（${r.gap_share}%），${top.counts.switching} 条迁移、${top.counts.money} 条付费表达。`) : '不会为没有证据的品牌生成通用建议。'}</p></div>
      <EvidenceCitations records={top?.evidence||[]} onEvidence={onEvidence}/><div className="research-facts"><span><strong>{r.records.length}</strong>{r.sample ? '样本原文' : '真实原文'}</span><span><strong>{r.sources.length}</strong>来源平台</span><span><strong>{r.pending}</strong>待复核</span><span><strong>{r.gaps.length}</strong>关联问题</span></div>
      </div><div className="research-right"><div className="evidence-excerpts"><small>原文 · 已突出相关表述</small>{r.excerpts.length ? r.excerpts.map(s => <button key={s.id} className="excerpt-button" onClick={() => onEvidence(s.id)}><span className={`signal-badge ${s.signal_type}`}>{typeLabels[s.signal_type]}{s.review_status === 'pending' ? ' · 候选' : ''}</span><EvidenceQuote text={s.raw_evidence}/><small>{s.source} · {s.timestamp.slice(0,10)||(language==='zh'?'发布日期未知':'Publication date unknown')} · {s.provenance === 'sample' ? '虚构原文' : '查看原文'} ↗</small></button>) : <p className="no-evidence">没有记录。先添加来源，不自动编造评价。</p>}</div>
      {top && <div className="competitor-action"><small>这个品牌旁边，你可以验证什么</small><p>{r.angle?.action || top.hypothesis}</p><span>先问：{r.angle?.question || top.validation_question}</span></div>}
      </div></div><div className="research-coverage"><span>{r.oldest ? `${r.oldest.slice(0,10)} → ${r.newest?.slice(0,10)}` : '无时间覆盖'}</span><span>{r.sources.join(' / ') || '无来源'}</span></div>
      <div className="card-actions"><button onClick={() => onSignals(c.id)}>查看信号 ↗</button><a href={c.website} target="_blank" rel="noreferrer">产品官网 ↗</a><button onClick={() => commit({ ...workspace, competitors: workspace.competitors.map(item => item.id === c.id ? { ...item, tracking: !item.tracking } : item) })}>{c.tracking ? '暂停追踪' : '恢复追踪'}</button></div>
    </article>; })}</div></details></> : <section className="recommendations-pane"><div className="recommendation-heading"><p className="eyebrow">A DECISION BRIEF, BUILT AROUND YOU</p><h2>你的下一步开发建议</h2><p>结合开发目标排列研究方向。产品假设与 AI 建议依据已捕获原文生成，并保留来源引用。</p></div>
      <div className="builder-profile"><label>你服务的用户<input aria-label="目标用户" value={profile.audience} onChange={e => commit({ ...workspace, builder_profile: { ...profile, audience: e.target.value } })}/></label><label>优先开发方向<select aria-label="开发方向" value={profile.focus} onChange={e => commit({ ...workspace, builder_profile: { ...profile, focus: e.target.value } })}><option value="">先按证据覆盖排列</option>{workspace.gaps.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label><label>开发约束<input aria-label="开发约束" value={profile.constraints} onChange={e => commit({ ...workspace, builder_profile: { ...profile, constraints: e.target.value } })}/></label></div>
      {advice}
      {modelSuggestions.length > 0 && <section className="model-recommendations"><h3>{provider === 'qwen' ? '千问' : 'DeepSeek'} 模型建议{!modelCurrent && ' · 输入已改变，需重新生成'}</h3>{modelCurrent && modelSuggestions.map((r,i) => <article key={i}><h4>{r.title}</h4><p>{r.rationale}</p><p>{r.next_step}</p><EvidenceCitations records={r.evidence_ids.map(id=>workspace.signals.find(s=>s.id===id)).filter((s):s is EvidenceSignal=>!!s)} onEvidence={onEvidence}/><div className="citation-buttons">{r.evidence_ids.map(id => <button key={id} onClick={() => onEvidence(id)}>证据 {id.slice(0,8)} ↗</button>)}</div></article>)}</section>}
      {!recommendations.length && !advice && <ProductAdvice workspace={workspace} activeId={product} onEvidence={onEvidence}/>}
      {recommendations.map(r => <article className="recommendation-card" key={r.id}><div className="recommendation-number">0{r.priority}</div><div className="recommendation-body"><div className="recommendation-labels"><span>{r.sample ? '演示建议 · 需真实验证' : '规则建议 · 基于已分类记录'}</span>{r.matches_focus && <span>匹配你的优先方向</span>}</div><h3>{r.title}</h3><p className="proposed-feature">{r.hypothesis}</p><div className="recommendation-metrics"><span>{r.evidence.length} 条{r.sample ? '样本' : '证据'}</span><span>{r.sources} 个来源</span><span>{r.competitor_names.join(' / ')}</span></div><dl><dt>为什么先看这个</dt><dd>{language === 'en' ? `${r.evidence.length} ${r.sample ? 'fictional sample' : 'classified'} records: ${r.counts.switching} switching statements, ${r.counts.workaround} workarounds and ${r.counts.money} willingness-to-pay statements. ${r.matches_focus ? 'Matches your preferred direction.' : 'An alternative hypothesis; target-audience fit is not validated.'}` : r.reasoning}</dd><dt>适合你的最小验证</dt><dd>{language === 'en' ? `For ${profile.audience}, validate this workflow with interviews and a clickable prototype. Constraints: ${profile.constraints || 'not specified'}.` : r.next_step}</dd><dt>下一次用户访谈</dt><dd>{r.validation_question}</dd><dt>现在还缺什么</dt><dd>{language === 'en' ? `${r.sample ? 'Replace fictional samples with source records. ' : ''}Missing target-user interviews, recurrence data and actual payment validation.` : r.missing}</dd></dl><EvidenceCitations records={r.evidence} onEvidence={onEvidence}/><div className="citation-buttons">{r.evidence.slice(0,3).map(s => <button key={s.id} onClick={() => onEvidence(s.id)}>{workspace.competitors.find(c => c.id === s.competitor_id)?.name} · {typeLabels[s.signal_type]} ↗</button>)}</div></div></article>)}
      <p className="recommendation-footnote">按你的优先方向、直接证据数与迁移 / 替代行为排列，不是市场规模或成功概率评分。改变开发目标会重新排列；样本永远只用于演示。</p>
    </section>)}
  </div>);
}
