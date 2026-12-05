/** A code-native research canvas: originals become traceable signals and a decision. */
export function StudioIllustration({ kind }: { kind: string }) {
  return <svg viewBox="0 0 520 210" aria-hidden="true" className={`studio-illustration ${kind}`} fill="none">
    <rect x=".5" y=".5" width="519" height="209" rx="14" fill="var(--sheet)" stroke="var(--rule)" />
    <path d="M20 37H500M186 37V190M337 37V190" stroke="var(--rule)" />
    <circle cx="20" cy="19" r="3" fill="var(--forest)"/><circle cx="31" cy="19" r="3" fill="var(--rule-strong)"/><circle cx="42" cy="19" r="3" fill="var(--rule-strong)"/>
    <path d="M65 19H138M443 19H496" stroke="var(--rule-strong)" strokeWidth="4" strokeLinecap="round"/>
    {[57, 99, 141].map((y, i) => <g key={y}>
      <rect x="20" y={y} width="148" height="32" rx="5" fill="var(--sheet-sunk)"/>
      <rect x="20" y={y} width="3" height="32" rx="1.5" fill={i === 1 ? "var(--pencil)" : "var(--forest)"}/>
      <path d={`M33 ${y + 11}h${i === 1 ? 97 : 114}M33 ${y + 21}h${i === 2 ? 78 : 101}`} stroke="var(--rule-strong)" strokeWidth="3" strokeLinecap="round"/>
      <rect className="s-flow-highlight" x="57" y={y + 17} width={i === 0 ? 45 : 37} height="8" rx="2" fill="var(--marker)"/>
    </g>)}
    <path className="s-flow-connector" d="M169 73H193L211 105M169 115H211M169 157H193L211 125M311 115H350" stroke="var(--pencil)" strokeOpacity=".5" strokeDasharray="3 4"/>
    <rect x="211" y="74" width="102" height="82" rx="9" fill="var(--forest)"/>
    <path d="M230 132V112M246 132V99M262 132V110M278 132V91M294 132V104" stroke="var(--marker)" strokeWidth="7"/>
    <path d="M230 143H294" stroke="white" strokeOpacity=".3" strokeWidth="2"/>
    <rect x="354" y="57" width="146" height="116" rx="7" stroke="var(--rule-strong)"/>
    <rect x="367" y="70" width="54" height="13" rx="3" fill="var(--marker)"/>
    <path d="M367 97H485M367 107H470M367 117H479" stroke="var(--rule-strong)" strokeWidth="3" strokeLinecap="round"/>
    {[367, 401, 435].map(x => <g key={x}><rect x={x} y="136" width="26" height="20" rx="5" fill="var(--pencil-wash)"/><path d={`M${x + 8} 146h10`} stroke="var(--pencil)" strokeWidth="2"/></g>)}
  </svg>;
}
