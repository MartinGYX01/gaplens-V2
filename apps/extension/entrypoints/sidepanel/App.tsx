import {SocialStudio} from '../../src/SocialStudio';
import { useState, useEffect, type FormEvent } from 'react';
import { createSampleWorkspace, filterSignals, summarizeGap, safeSourceUrl, SOURCES, parseWorkspace, dedupeSignals, mergePastedFeedback, identifyFeedbackLink } from '@gaplens/core';
import { SIGNAL_TYPES, type Workspace, type SignalType, type EvidenceSignal, type Source } from '@gaplens/types';
import { LocaleProvider, LanguagePicker, useLocale } from '../../src/i18n';
import { createPastedRecord, recordsToSignals, uploadedFeedbackRecords, type FeedbackUploadRow } from '@gaplens/adapters';
import { FeedbackPasteFields } from '../../src/FeedbackPasteFields';
import { ProductReport } from '../../src/ProductReport';
import { CompetitorResearch } from '../../src/CompetitorResearch';
import { importWorkspace, loadWorkspace, saveWorkspace } from '../../src/workspace-storage';
const PAGES = ['Competitors', 'Signals', 'Gaps', 'Evidence'] as const;
type Page = typeof PAGES[number];
const labels: Record<SignalType, string> = { pain: 'Pain · 不满', switching: 'Switching · 迁移', workaround: 'Workaround · 替代办法', money: 'Money · 付费表达' };
const pageCopy: Record<Page, [string, string]> = {
  Competitors: ['竞争产品研究', '添加产品与反馈来源，在同一份报告查看数据、原文与开发建议。'],
  Signals: ['用户的行为，比热度更有用', '追踪不满、迁移、替代办法与付费表达，保留每一条原始证据。'],
  Gaps: ['把重复痛点，变成待验证的方向', '从有证据的问题出发。这里的开发假设需要访谈验证，不能直接证明需求成立。'],
  Evidence: ['每个判断，都能回到原文', '核对来源、时间与分类，让证据和你的判断保持可追溯。'],
};
export function App() { return <LocaleProvider defaultLanguage="en"><SocialStudio /></LocaleProvider>; }
export function LegacyApp() { return <LocaleProvider defaultLanguage="zh"><WorkspaceApp /></LocaleProvider>; }
function WorkspaceApp() {
  const { localize, t, language } = useLocale();
  const copy = (zh:string,en:string) => language === 'zh' ? zh : en;
  const [initial] = useState(loadWorkspace);
  const [workspace, setWorkspace] = useState(initial.workspace);
  const [activeReport, setActiveReport] = useState(() => { let saved='';try { saved=localStorage.getItem('gaplens:active-report')||''; } catch {} return initial.workspace.competitors.some(c=>c.id===saved)?saved:initial.workspace.competitors.find(c => !initial.workspace.signals.some(s => s.competitor_id === c.id && s.provenance === 'sample'))?.id || initial.workspace.competitors[0]?.id || ''; });
  useEffect(() => { try { localStorage.setItem('gaplens:active-report',activeReport); } catch {} },[activeReport]);
  const [reportSource, setReportSource] = useState({id:'',url:''});
  const [message, setMessage] = useState(initial.warning);
  const [page, setPage] = useState<Page>('Competitors');
  const [competitor, setCompetitor] = useState('');
  const [type, setType] = useState('');
  const [source, setSource] = useState('');
  const [query, setQuery] = useState('');
  const [days, setDays] = useState('');
  const [provenance, setProvenance] = useState('sample');
  const [gap, setGap] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [entryUrl,setEntryUrl] = useState('');
  const [entryFeedbackUrl,setEntryFeedbackUrl] = useState('');
  const [entryRaw,setEntryRaw] = useState('');
  const [entryRows,setEntryRows] = useState<FeedbackUploadRow[]>([]);
  const [entryReading,setEntryReading] = useState(false);
  const entrySource=identifyFeedbackLink(entryFeedbackUrl||entryUrl);
  const [form, setForm] = useState<'competitor' | 'signal' | 'gap' | null>(null);
  const commit = (next: Workspace) => { const checked = parseWorkspace(next); setWorkspace(checked); const warning = saveWorkspace(checked); setMessage(warning); return warning; };
  const filters = { competitor_id: competitor || undefined, signal_type: (type || undefined) as SignalType | undefined,
    source: (source || undefined) as Source | undefined, query, days: days ? Number(days) : undefined,
    provenance: (provenance || undefined) as EvidenceSignal['provenance'] | undefined, gap_id: gap || undefined };
  const filtered = filterSignals(workspace.signals, filters);
  const picked = selected ? workspace.signals.find(s => s.id === selected) : undefined;
  const name = (id: string) => workspace.competitors.find(c => c.id === id)?.name ?? id;
  const gapName = (id: string | null) => workspace.gaps.find(g => g.id === id)?.title ?? '待归类';
  const allUnique = dedupeSignals(workspace.signals);
  useEffect(() => { if(page==='Evidence' && selected) requestAnimationFrame(() => document.querySelector('.evidence-detail')?.scrollIntoView?.({block:'start',behavior:'smooth'})); },[selected,page]);
  const showEvidence = (id: string) => { setSelected(id); setPage('Evidence'); };
  const openGap = (id: string) => { setGap(id); setSelected(null); setPage('Evidence'); };
  function exportData() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(workspace, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'gaplens-workspace-v1.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importData(file?: File) {
    if (!file) return;
    try { if (file.size > 5_000_000) throw new Error('导入文件不能超过 5 MB。'); const imported=importWorkspace(await file.text()); const warning = commit(imported); setSelected(null); setActiveReport(imported.competitors[0]?.id||''); clearFilters(); setMessage(warning || '工作区已导入并替换当前数据。'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '导入失败。'); }
  }
  function clearFilters() { setCompetitor(''); setType(''); setSource(''); setQuery(''); setDays(''); setGap(''); setProvenance('sample'); }
  function addCompetitor(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const website = String(data.get('website')).trim(); const title = String(data.get('name')).trim();
    if (!safeSourceUrl(website)) { setMessage('请填写有效的 HTTPS 产品网址。'); return; }
    const raw=String(data.get('raw_feedback')||'').trim();
    const explicitSource=String(data.get('feedback_url')||'').trim();
    const link=identifyFeedbackLink(explicitSource||website);
    const effectiveSource=explicitSource||(link.mode!=='website'?website:'');
    if(entryReading)return;
    if(link.mode==='paste'&&!raw&&!entryRows.length){setMessage(copy(`${t(link.source)} 尚未接入链接评论采集。请上传评论文件或粘贴原文后生成报告。`,`${link.source} URL collection is not connected. Upload comments or paste original feedback here to generate a report.`));return;}
    const existing=workspace.competitors.find(c=>c.name.toLowerCase()===title.toLowerCase());
    if(existing&&!raw&&!entryRows.length){setMessage('该竞争产品已在工作区中。');setActiveReport(existing.id);return;}
    try {
      const id=existing?.id||crypto.randomUUID();
      const originals=[...uploadedFeedbackRecords(entryRows,explicitSource||website),...(raw?[createPastedRecord(raw,explicitSource||website,String(data.get('published_date')||''),String(data.get('feedback_author')||''))]:[])];
      const pasted=originals.flatMap(record=>recordsToSignals(identifyFeedbackLink(record.url).source,[record],id,'manual'));
      const signals=mergePastedFeedback(workspace.signals,pasted);
      if(pasted.length&&signals.length===workspace.signals.length){setMessage(copy('这条原文已保存，已打开对应报告。','This original is already saved. The corresponding report is open.'));setActiveReport(id);setForm(null);return;}
      const competitors=existing?workspace.competitors.map(c=>c.id===id?{...c,feedback_url:effectiveSource||c.feedback_url}:c):[{id,name:title,website,category:String(data.get('category')).trim(),feedback_url:effectiveSource,tracking:true},...workspace.competitors];
      commit({...workspace,competitors,signals});setReportSource({id,url:effectiveSource});setActiveReport(id);setForm(null);setEntryRaw('');setEntryRows([]);setEntryReading(false);
      requestAnimationFrame(()=>document.querySelector('.product-report')?.scrollIntoView?.({block:'start',behavior:'smooth'}));
    } catch(error){setMessage(error instanceof Error?error.message:'保存失败。');}
  }

  function addSignal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const url = String(data.get('source_url')).trim();
    if (!safeSourceUrl(url)) { setMessage('原文链接必须为有效的 HTTPS 地址。'); return; }
    const published = String(data.get('timestamp'));
    if (!Number.isFinite(Date.parse(published)) || Date.parse(published) > Date.now()) { setMessage('证据时间必须有效，且不能在未来。'); return; }
    const newSignal: EvidenceSignal = { id: crypto.randomUUID(), competitor_id: String(data.get('competitor_id')),
      source: String(data.get('source')) as Source, source_record_id: String(data.get('source_record_id')).trim(),
      author_id: String(data.get('author_id')).trim() || null, signal_type: String(data.get('signal_type')) as SignalType,
      raw_evidence: String(data.get('raw_evidence')).trim(), source_url: url, timestamp: new Date(published).toISOString(),
      captured_at: new Date().toISOString(), gap_id: String(data.get('gap_id')) || null,
      evidence_strength: String(data.get('evidence_strength')) as 'direct' | 'indirect', confidence: Number(data.get('confidence')), provenance: 'manual', review_status: 'reviewed' };
    if (dedupeSignals([...workspace.signals, newSignal]).length === dedupeSignals(workspace.signals).length) { setMessage('这个来源记录已经录入，请避免重复。'); return; }
    try { commit({ ...workspace, signals: [...workspace.signals, newSignal] }); setForm(null); clearFilters(); setProvenance('manual'); setSelected(newSignal.id); setPage('Evidence'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '录入失败。'); }
  }
  function addGap(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const newGap = { id: crypto.randomUUID(), title: String(data.get('title')).trim(), problem: String(data.get('problem')).trim(),
      audience: String(data.get('audience')).trim(), hypothesis: String(data.get('hypothesis')).trim(), validation_question: String(data.get('validation_question')).trim() };
    try { const warning = commit({ ...workspace, gaps: [...workspace.gaps, newGap] }); setForm(null); setMessage(warning || 'Gap 已保存；关联证据后会出现在方向列表中。'); }
    catch (error) { setMessage(error instanceof Error ? error.message : '保存失败。'); }
  }
  function resetDemo() { commit(createSampleWorkspace()); setActiveReport('motion'); clearFilters(); setSelected(null); setPage('Competitors'); setForm(null); }
  const publishedLabel=(s:EvidenceSignal)=>s.timestamp?s.timestamp.slice(0,10):copy('发布日期未知','Publication date unknown');
  const badge = (s: EvidenceSignal) => <span className={`signal-badge ${s.signal_type}`}>{labels[s.signal_type]}</span>;
  return localize(<div className="shell">
    <aside className="sidebar">
      <a className="brand" href="#" onClick={event => { event.preventDefault(); setPage('Competitors'); }}><span className="brand-icon">g<span>↗</span></span><span>GapLens<small>FOR SOFTWARE BUILDERS</small></span></a>
      <div className="workspace-label"><span className="workspace-icon">P</span><div>Product discovery<small>Local workspace · V1</small></div></div>
      <p className="nav-label">WORKSPACE</p>
      <nav aria-label={copy('报告导航','Report navigation')}><button data-page="Competitors" className={page==='Competitors'?'nav-item active':'nav-item'} onClick={()=>{setPage('Competitors');setForm(null);}}><span className="nav-icon">▤</span>{copy('研究报告','Research report')}</button><details className="data-tools-nav"><summary>{copy('数据管理工具','Data management tools')}</summary>{PAGES.slice(1).map(item=><button key={item} data-page={item} className="nav-item" onClick={()=>{setPage(item);setForm(null);}}>{item}</button>)}</details></nav>
      <div className="sidebar-bottom"><div className="local-status"><span className="dot"/>本地工作区<small>{copy('手动更新反馈 · 数据保存在此浏览器','Refresh feedback manually · Stored in this browser')}</small></div><button onClick={exportData}>导出工作区 ↗</button><label className="import-label">导入 JSON<input type="file" accept="application/json,.json" aria-label="导入工作区 JSON（替换当前数据）" onChange={e => { void importData(e.target.files?.[0]); e.target.value = ''; }}/></label><p>导入会替换当前工作区，请先导出备份。</p><button className="reset" onClick={() => { if (window.confirm(t('重置将删除当前本地修改。请先导出备份。继续重置演示？'))) resetDemo(); }}>重置演示数据</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><span>Workspace <span className="slash">/</span> <strong>{page==='Competitors'?copy('研究报告','Research report'):page}</strong></span><div className="topbar-actions"><LanguagePicker /><button className="mobile-export" onClick={exportData}>导出 JSON</button><span className="demo-pill">LOCAL · V1</span></div></header>
      <div className="content">
        <div className="page-heading"><div><p className="eyebrow">COMPETITIVE PAIN INTELLIGENCE</p><h1>{page==='Competitors'?copy('下一个产品决策，从这里开始','Your next product decision starts here'):pageCopy[page][0]}</h1><p className="subtitle">{pageCopy[page][1]}</p></div><div className="heading-actions">{page === 'Gaps' && <button onClick={() => setForm('gap')}>+ 新建 Gap</button>}<button className="primary" onClick={() => {setEntryUrl('');setEntryFeedbackUrl('');setEntryRaw('');setEntryRows([]);setEntryReading(false);setForm(page === 'Competitors' ? 'competitor' : 'signal');}}>{page === 'Competitors' ? '+ 添加竞争产品' : '+ 录入真实证据'}</button></div></div>
        {(page !== 'Competitors' || workspace.signals.some(s => s.competitor_id===activeReport && s.provenance==='sample') && !workspace.signals.some(s => s.competitor_id===activeReport && s.provenance!=='sample')) && <div className="sample-notice"><span>◈</span><div><strong>演示模式 · 样本不代表市场事实</strong><p>内置反馈为虚构示例，链接仅指向产品官网。真实证据单独筛选；持续追踪尚未接入自动采集。</p></div></div>}
        {message && <div className="message" role="status">{message}<button aria-label="关闭提示" onClick={() => setMessage('')}>×</button></div>}
        {form && <section className="form-panel"><div className="section-heading"><h2>{form === 'competitor' ? '添加竞争产品' : form === 'gap' ? '新建待验证方向' : '录入一条真实证据'}</h2><button onClick={() => setForm(null)}>取消</button></div>
          {form === 'competitor' ? <form onSubmit={addCompetitor} className="form-grid"><label>产品名称<input name="name" required maxLength={100}/></label><label>{copy('产品官网或反馈链接','Product website or feedback URL')}<input name="website" type="url" placeholder="https://" required onChange={e=>setEntryUrl(e.target.value)}/></label><label>产品类别<input name="category" required placeholder="例如 Task management"/></label><label>反馈来源链接（可选）<input name="feedback_url" type="url" placeholder="https://…" onChange={e=>setEntryFeedbackUrl(e.target.value)}/></label>
            <div className="entry-source-note wide" role="status">{entrySource.mode==='paste'?<><strong>{copy('已识别：','Detected: ')}{t(entrySource.source)}</strong><p>{copy('该平台暂不支持自动获取评论。打开原帖或视频，将评论保存为文本或表格，在下面上传后生成报告。也可以直接粘贴。','Automatic comment collection is not connected for this platform. Open the post or video, save the comments as text or a table, and upload below to generate a report. Pasting is also available.')}</p></>:entrySource.mode==='automatic'?<><strong>{copy('已识别可采集来源：','Detected collection source: ')}{t(entrySource.source)}</strong><p>{copy('提交后获取该链接范围内的原文。','Submission collects originals within this link’s scope.')}</p></>:entrySource.mode==='key_required'?<p>{copy('YouTube 采集需要服务端 API Key；也可以直接粘贴原文生成报告。','YouTube collection requires a server API key. You can also paste originals to generate a report.')}</p>:<p>{copy('填写帖子或视频链接，可在下面上传评论。仅填写官网时，系统会尝试匹配公开反馈来源。','Enter a post or video URL to upload comments below. With a product website, the system will try to match public feedback sources.')}</p>}</div>
            <details className="entry-paste wide" open={entrySource.mode!=='automatic'||undefined}><summary>{copy('上传或粘贴评论，直接生成报告','Upload or paste comments to generate a report')}</summary><FeedbackPasteFields onTextChange={setEntryRaw} onRecordsChange={setEntryRows} onReadingChange={setEntryReading}/></details>
            <button className="primary" type="submit" disabled={entryReading||(entrySource.mode==='paste'&&!entryRaw.trim()&&!entryRows.length)}>{copy('生成研究报告','Generate research report')}</button></form> : form === 'gap' ? <form onSubmit={addGap} className="form-grid">
            <label>方向标题<input name="title" required maxLength={160}/></label><label>受影响的人<input name="audience" required/></label>
            <label className="wide">具体问题<textarea name="problem" required rows={2}/></label>
            <label className="wide">值得验证的开发假设<textarea name="hypothesis" required rows={2}/></label>
            <label className="wide">访谈验证问题<textarea name="validation_question" required rows={2}/></label>
            <p className="form-note wide">新建方向是研究假设；到 Evidence 关联原文后才会显示证据统计。</p><button className="primary" type="submit">保存 Gap</button>
          </form> : <form onSubmit={addSignal} className="form-grid">
            <label>竞争产品<select name="competitor_id" required>{workspace.competitors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>来源<select name="source">{SOURCES.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
            <label>信号分类<select name="signal_type">{SIGNAL_TYPES.map(t => <option key={t} value={t}>{labels[t]}</option>)}</select></label>
            <label>原文发布时间（含时区）<input name="timestamp" required placeholder="2026-10-09T08:00:00+08:00"/></label>
            <label>原文链接<input name="source_url" type="url" required placeholder="https://…/原帖"/></label>
            <label>来源记录 ID（带 repo / 产品范围）<input name="source_record_id" required placeholder="owner/repo#123 / full-comment-id"/></label>
            <label>来源内作者 ID（可选）<input name="author_id" placeholder="用于同一来源内去重作者"/></label>
            <label>关联 Gap<select name="gap_id"><option value="">待归类</option>{workspace.gaps.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
            <label>证据直接性<select name="evidence_strength"><option value="direct">Direct · 原文明确表达</option><option value="indirect">Indirect · 需要推断</option></select></label>
            <label>分类 confidence（人工标注 0–1）<input name="confidence" type="number" min="0" max="1" step="0.01" defaultValue="0.8" required/></label>
            <label className="wide">完整原文<textarea name="raw_evidence" required rows={4} maxLength={20000}/></label><p className="form-note wide">请保留作者原意。Money signal 表示付费表达，不代表已付费；confidence 表示分类把握，不是需求成立的概率。</p><button className="primary" type="submit">保存并查看证据</button>
          </form>}
        </section>}
        {page === 'Competitors' ? <>
          <ProductReport workspace={workspace} commit={commit} activeId={activeReport} setActiveId={setActiveReport} sourceUrl={reportSource.id===activeReport?reportSource.url:''} onEvidence={id => { const record=workspace.signals.find(s=>s.id===id);clearFilters();setProvenance(record?.provenance||'');showEvidence(id); }} />
          <details className="advanced-research"><summary>{copy('导入数据与模型设置','Data import and model settings')}</summary><CompetitorResearch toolsOnly workspace={workspace} commit={commit}
            onEvidence={id => { const record = workspace.signals.find(s => s.id === id); clearFilters(); if (record) setProvenance(record.provenance); setSelected(id); setPage('Evidence'); }}
            onSignals={id => { clearFilters(); setCompetitor(id); const hasReal = workspace.signals.some(s => s.competitor_id === id && s.provenance !== 'sample'); if (hasReal) setProvenance(''); setPage('Signals'); }}/></details>

        </> : <>
          <section className="filters" aria-label="证据筛选"><label>竞争产品<select aria-label="筛选竞争产品" value={competitor} onChange={e => { setCompetitor(e.target.value); setSelected(null); }}><option value="">全部产品</option>{workspace.competitors.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
            <label>信号类型<select aria-label="筛选信号类型" value={type} onChange={e => { setType(e.target.value); setSelected(null); }}><option value="">全部类型</option>{SIGNAL_TYPES.map(t => <option key={t} value={t}>{labels[t]}</option>)}</select></label>
            <label>来源<select aria-label="筛选来源" value={source} onChange={e => { setSource(e.target.value); setSelected(null); }}><option value="">全部来源</option>{SOURCES.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
            <label>时间<select aria-label="筛选时间" value={days} onChange={e => { setDays(e.target.value); setSelected(null); }}><option value="">全部时间</option><option value="30">最近 30 天</option><option value="90">最近 90 天</option></select></label>
            <label>数据性质<select aria-label="筛选数据性质" value={provenance} onChange={e => { setProvenance(e.target.value); setSelected(null); }}><option value="sample">虚构样本</option><option value="manual">真实手动录入</option><option value="connector">真实来源接入</option><option value="">全部（含样本）</option></select></label>
            <label>关键词<input aria-label="搜索证据原文" placeholder="搜索原文…" value={query} onChange={e => { setQuery(e.target.value); setSelected(null); }}/></label>
            <label>Gap<select aria-label="筛选 Gap" value={gap} onChange={e => { setGap(e.target.value); setSelected(null); }}><option value="">全部方向</option>{workspace.gaps.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label><button className="clear" onClick={() => { clearFilters(); setSelected(null); }}>重置筛选</button>
          </section>
          <div className="section-heading"><h2>{page === 'Gaps' ? '有证据的问题方向' : '原始信号'} <span>{page === 'Gaps' ? workspace.gaps.filter(g => filtered.some(s => s.gap_id === g.id && s.review_status !== 'pending')).length : filtered.length}</span></h2><p>{provenance === 'sample' ? '虚构示例 · 不用于市场结论' : provenance === '' ? '混合数据 · 含虚构样本' : '真实证据 · 请核对原文'}</p></div>
          {page === 'Gaps' ? <div className="gap-list">{workspace.gaps.map(g => summarizeGap(g, filtered)).filter(g => g.evidence.length).map(g => <article className="gap-card" key={g.id}><div className="gap-header"><span className="gap-symbol">◇</span><div><span className="eyebrow">BUILD HYPOTHESIS · {g.sample ? '含虚构样本' : '基于录入证据'}</span><h2>{g.title}</h2></div><button onClick={() => openGap(g.id)}>查看 {g.evidence.length} 条证据 ↗</button></div><p className="problem">{g.problem}</p><div className="gap-metrics"><span><strong>{g.evidence.length}</strong>证据</span><span><strong>{g.sources}</strong>来源</span><span><strong>{g.competitors}</strong>竞争产品</span><span><strong>{g.identifiable_users}</strong>来源内作者</span>{SIGNAL_TYPES.map(t => <span key={t}><strong className={`text-${t}`}>{g.counts[t]}</strong>{t}</span>)}</div><div className="gap-detail"><div><small>受影响的人</small><p>{g.audience}</p><small>值得验证的开发假设</small><p>{g.hypothesis}</p></div><div><small>下一次访谈，先问这个</small><p>{g.validation_question}</p><div className="strength-note">{g.direct}/{g.evidence.length} 条明确表达 · {g.unknown_authors} 条作者未知<br/>来源内作者不能视为跨平台独立用户。{g.sample > 0 && '样本统计不代表真实需求规模。'}</div></div></div><blockquote data-original>“{g.evidence[0]?.raw_evidence}”<small>{name(g.evidence[0]!.competitor_id)} · {g.evidence[0]!.source} · {g.evidence[0]!.provenance === 'sample' ? '虚构样本' : '录入证据'}</small></blockquote></article>)}</div> : <div className={page === 'Evidence' ? 'evidence-layout' : ''}><div className="signal-list">{filtered.map(s => <article key={s.id} className={`signal-card ${selected === s.id ? 'selected' : ''}`}><div className="signal-meta"><span className="product-dot">{name(s.competitor_id)[0]}</span><strong>{name(s.competitor_id)}</strong><span>{s.source}</span><time dateTime={s.timestamp||undefined}>{publishedLabel(s)}</time>{badge(s)}</div><p className="quote" data-original>“{s.raw_evidence}”</p><div className="signal-footer"><span>◇ {gapName(s.gap_id)}<small>{s.provenance === 'sample' ? '虚构样本' : '真实证据'} · {s.evidence_strength === 'direct' ? '明确表达' : '推断分类'}</small></span><button onClick={() => showEvidence(s.id)}>核对证据 ↗</button></div></article>)}</div>{page === 'Evidence' && <aside className={picked ? "evidence-detail has-selection" : "evidence-detail"} aria-label="证据详情">{picked ? <><div className="section-heading"><h2>证据详情</h2><button onClick={() => setSelected(null)} aria-label="关闭证据详情">×</button></div>{badge(picked)}<blockquote data-original>{picked.raw_evidence}</blockquote><dl><dt>竞争产品</dt><dd>{name(picked.competitor_id)}</dd><dt>来源 / 记录 ID</dt><dd>{picked.source} / {picked.source_record_id}</dd><dt>作者 ID</dt><dd>{picked.author_id ?? '未知'}</dd><dt>发布时间</dt><dd>{picked.timestamp||copy('发布日期未知','Publication date unknown')}</dd><dt>录入时间</dt><dd>{picked.captured_at}</dd><dt>关联 Gap</dt><dd>{gapName(picked.gap_id)}</dd><dt>Evidence strength</dt><dd>{picked.evidence_strength === 'direct' ? 'Direct · 原文明确表达' : 'Indirect · 需要推断'}</dd><dt>Classification confidence</dt><dd>{picked.confidence.toFixed(2)} · {picked.provenance === 'sample' ? '演示标注' : '录入标注'}，非需求成功概率</dd><dt>分类状态 / 依据</dt><dd>{picked.review_status === 'pending' ? '待人工复核' : '人工标注 / 示例'}<br/>{picked.classification_reason || '人工录入或演示标注；请对照原文核对。'}</dd><dt>数据性质</dt><dd>{picked.provenance}</dd></dl>{picked.provenance === 'sample' ? <div className="sample-explanation"><strong>这是虚构演示原文。</strong><p>没有对应真实帖子。下方仅为产品官网，不是原始证据链接。</p><a href={picked.source_url} target="_blank" rel="noreferrer">查看产品官网 ↗</a></div> : <a className="primary link-button" href={picked.source_url} target="_blank" rel="noreferrer">打开原始证据 ↗</a>}<p className="detail-url">{picked.source_url}</p><label>调整信号分类<select aria-label="调整信号分类" value={picked.signal_type} onChange={e => commit({ ...workspace, signals: workspace.signals.map(s => s.id === picked.id ? { ...s, signal_type: e.target.value as SignalType, review_status: 'pending' } : s) })}>{SIGNAL_TYPES.map(t => <option key={t} value={t}>{labels[t]}</option>)}</select></label>
                <button className="review-button" onClick={() => commit({ ...workspace, signals: workspace.signals.map(s => s.id === picked.id ? { ...s, review_status: 'reviewed', classification_reason: `${s.classification_reason || ''} · 用户已核对原文分类` } : s) })}>确认分类已复核</button><label>调整关联 Gap<select value={picked.gap_id ?? ''} onChange={e => commit({ ...workspace, signals: workspace.signals.map(s => s.id === picked.id ? { ...s, gap_id: e.target.value || null } : s) })}><option value="">待归类</option>{workspace.gaps.map(g => <option key={g.id} value={g.id}>{g.title}</option>)}</select></label></> : <div className="detail-empty"><span>▤</span><h3>先选一条证据</h3><p>查看完整原文、来源链接与分类依据。</p></div>}</aside>}</div>}
          {(filtered.length === 0 || (page === 'Gaps' && !workspace.gaps.some(g => filtered.some(s => s.gap_id === g.id && s.review_status !== 'pending')))) && <div className="empty"><h3>{page === 'Gaps' && filtered.length ? '证据尚未关联 Gap' : '当前条件下没有证据'}</h3><p>调整筛选，或录入真实反馈并关联 Gap。空结果不会生成结论。</p><button onClick={() => setForm('signal')}>录入证据</button></div>}
        </>}
        <footer>GapLens V1 <span>{copy('原文、分析与开发建议，在同一份报告中','Originals, analysis and build recommendations in one report')}</span><small>先验证问题，再决定开发什么。</small></footer>
      </div>
    </main>
  </div>);
}
