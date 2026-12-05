import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decideIntro, resetIntroDecision, markIntroSeen } from '../apps/extension/src/intro/policy';
import { createSlips, fitFov, frameAt, MARKED, BRIEF_X, WALL_X } from '../apps/extension/src/intro/timeline';
import { INTRO } from '../apps/extension/src/motion/config';
import { App } from '../apps/extension/entrypoints/sidepanel/App';
import { markArrival } from '../apps/extension/src/motion/workspace';

function environment({ reduced = false, webgl = true } = {}) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), media: query, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(((type: string) =>
    webgl && type === 'webgl2' ? { getExtension: () => null } : null) as never);
}

describe('intro policy', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); history.replaceState(null, '', '/'); resetIntroDecision(); });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('ignores tracking parameters that chat apps and share sheets add to the link', () => {
    environment();
    for (const url of ['/?from=singlemessage&isappinstalled=0', '/?utm_source=x&utm_medium=social', '/?fbclid=abc', '/?si=abc', '/?t=abc&s=09', '/#rd', '/?intro=auto']) {
      history.replaceState(null, '', url); resetIntroDecision();
      expect(decideIntro(), url).toBe('film');
    }
  });
  it('plays again on a fresh visit, but not on a reload in the same session', () => {
    environment();
    expect(decideIntro()).toBe('film');
    markIntroSeen(); resetIntroDecision();
    expect(decideIntro()).toBe('still');
    sessionStorage.clear(); resetIntroDecision();
    expect(decideIntro()).toBe('film');
  });
  it('still plays when storage is blocked', () => {
    environment();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(decideIntro()).toBe('film');
  });
  it('plays the film once, on a first visit to the plain home page', () => {
    environment();
    expect(decideIntro()).toBe('film');
    markIntroSeen();
    resetIntroDecision();
    expect(decideIntro()).toBe('still');
  });
  it('never plays over a deep link, report anchor or workflow parameter', () => {
    environment();
    for (const url of ['/?demo=creator-tutorial', '/?workflow=product', '/#study-decision', '/?example=youtube']) {
      history.replaceState(null, '', url); resetIntroDecision();
      expect(decideIntro(), url).toBe('still');
    }
  });
  it('respects reduced motion: a fade-only version once, then the static design', () => {
    environment({ reduced: true });
    expect(decideIntro()).toBe('light');
    markIntroSeen(); resetIntroDecision();
    expect(decideIntro()).toBe('static');
  });
  it('still shows an intro without WebGL2: the CSS version on a first visit, nothing on repeat', () => {
    environment({ webgl: false });
    expect(decideIntro()).toBe('light');
    markIntroSeen(); resetIntroDecision();
    expect(decideIntro()).toBe('static');
    history.replaceState(null, '', '/?intro=play'); resetIntroDecision();
    expect(decideIntro()).toBe('light');
  });
  it('supports explicit replay and opt-out flags', () => {
    environment();
    markIntroSeen();
    history.replaceState(null, '', '/?intro=play'); resetIntroDecision();
    expect(decideIntro()).toBe('film');
    history.replaceState(null, '', '/?intro=off'); sessionStorage.clear(); resetIntroDecision();
    expect(decideIntro()).toBe('still');
  });
  it('is off in environments without matchMedia (tests, very old browsers)', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(decideIntro()).toBe('static');
  });
});

describe('film timeline', () => {
  const slips = createSlips(INTRO.slips);
  it('is deterministic', () => {
    expect(frameAt(0.37, createSlips(INTRO.slips), 2)).toEqual(frameAt(0.37, slips, 2));
  });
  it('ends with only the repeated signals aligned on the optical axis and the beam at the brief', () => {
    const end = frameAt(1, slips, 2);
    const marked = end.instances.slice(0, MARKED);
    for (const inst of marked) {
      expect(Math.abs(inst.pos[1])).toBeLessThan(0.02);
      expect(Math.abs(inst.pos[2])).toBeLessThan(0.02);
      expect(inst.pos[0]).toBeLessThan(0);
    }
    const others = end.instances.slice(MARKED, INTRO.slips);
    expect(others.every((inst) => inst.dissolve === 1)).toBe(true);
    expect(end.beamEnd).toBeGreaterThan(WALL_X);
    expect(end.beamEnd).toBeLessThan(BRIEF_X);
    expect(end.briefReveal).toBe(1);
  });
  it('opens in daylight with the lens out of frame and no beam', () => {
    const start = frameAt(0, slips, 2);
    expect(start.dark).toBe(0);
    expect(start.lensVisible).toBe(0);
    expect(start.beam).toBe(0);
  });
  it('keeps a sane lens for phones and wide screens', () => {
    for (const aspect of [0.45, 0.75, 1, 1.6, 2.4, 3.2]) {
      const fov = fitFov(aspect);
      expect(fov).toBeGreaterThanOrEqual(26);
      expect(fov).toBeLessThanOrEqual(50);
    }
  });
});

describe('home page with motion layer', () => {
  let host: HTMLDivElement, root: Root;
  beforeEach(() => {
    history.replaceState(null, '', '/'); localStorage.clear(); sessionStorage.clear(); resetIntroDecision();
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ providers: [], social: [], platforms: [] }));
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  });
  afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });

  it('keeps the headline text intact and the slit mark decorative', async () => {
    await act(async () => root.render(createElement(App)));
    const h1 = host.querySelector('h1')!;
    expect(h1.textContent).toContain('Find the gap.');
    expect(h1.querySelector('.s-gap-mark')?.getAttribute('aria-hidden')).toBe('true');
    // No film layer without a capable browser; the specimen shows its designed SVG.
    expect(host.querySelector('.gl-intro')).toBeNull();
    expect(host.querySelector('.gl-specimen svg.gl-bench')).not.toBeNull();
  });
  it('marks an outline landing temporarily, without changing content', () => {
    const section = document.createElement('section'); section.id = 'study-decision'; document.body.append(section);
    vi.useFakeTimers();
    markArrival('study-decision');
    expect(section.hasAttribute('data-arrive')).toBe(true);
    vi.advanceTimersByTime(1300);
    expect(section.hasAttribute('data-arrive')).toBe(false);
    vi.useRealTimers();
    section.remove();
  });
});

describe('theme', () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); delete document.documentElement.dataset.theme; });
  it('follows the device by default and remembers an explicit choice', async () => {
    const { prepareTheme, setTheme, resolvedTheme } = await import('../apps/extension/src/motion/theme');
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('dark'), media: q, addEventListener() {}, removeEventListener() {} }));
    localStorage.clear();
    prepareTheme();
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.resolvedTheme).toBe('dark');
    setTheme('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(localStorage.getItem('gaplens:theme')).toBe('light');
    expect(resolvedTheme()).toBe('light');
    setTheme('system');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(localStorage.getItem('gaplens:theme')).toBeNull();
    expect(document.documentElement.dataset.resolvedTheme).toBe('dark');
  });
});
