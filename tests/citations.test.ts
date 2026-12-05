import { describe, expect, it } from 'vitest';
import { citationParts } from '../apps/extension/src/SocialStudio';
const a = 'ca238432-d019-464d-b4f7-beb7af121be4', b = '5ce46359-27bf-4ebe-960b-e0aa7fc14f6d', c = '2ab07232-6f04-4a29-97e1-09c47e193e46';
describe('AI citation rendering', () => {
  it('turns parenthesised evidence IDs into numbered citations and removes raw IDs', () => {
    const parts = citationParts(`Some ask for it (${a}, ${b}). One says (${c}) it is the same.`, [a, b, c]);
    const text = parts.map(p => 'text' in p ? p.text : '').join('');
    expect(text).not.toMatch(/[0-9a-f]{8}-/);
    expect(parts.filter(p => 'cites' in p).map(p => (p as any).cites)).toEqual([[0, 1], [2]]);
    expect(text).toBe('Some ask for it. One says it is the same.');
  });
  it('handles bare IDs and leaves ordinary text intact', () => {
    const parts = citationParts(`See ${b} for details. No ids here: 15 seconds.`, [a, b]);
    expect(parts.map(p => 'text' in p ? p.text : `[${(p as any).cites}]`).join('')).toBe('See [1] for details. No ids here: 15 seconds.');
  });
  it('drops unknown IDs instead of displaying them', () => {
    const parts = citationParts(`Odd (${c}).`, [a]);
    expect(parts.map(p => 'text' in p ? p.text : `[${(p as any).cites}]`).join('')).toBe('Odd[].');
  });
});
