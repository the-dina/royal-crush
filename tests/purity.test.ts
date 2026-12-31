import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ENGINE_DIR = join(process.cwd(), 'src', 'engine');

const FORBIDDEN_PATTERNS: ReadonlyArray<{ readonly label: string; readonly regex: RegExp }> = [
  { label: 'Math.random', regex: /\bMath\.random\s*\(/ },
  { label: 'Date.now', regex: /\bDate\.now\s*\(/ },
  { label: 'new Date', regex: /\bnew\s+Date\b/ },
  { label: 'localStorage', regex: /\blocalStorage\b/ },
  { label: 'sessionStorage', regex: /\bsessionStorage\b/ },
  { label: 'window global', regex: /\bwindow\./ },
  { label: 'document global', regex: /\bdocument\./ },
  { label: 'console logging', regex: /\bconsole\./ },
  { label: 'fetch network call', regex: /\bfetch\s*\(/ },
  { label: 'setTimeout/setInterval', regex: /\bset(Timeout|Interval)\s*\(/ },
  { label: 'forbidden import', regex: /from\s+['"](react|\.\.\/(ui|renderer|audio|storage|worker))/ },
];

describe('src/engine strict FP purity', () => {
  const files = readdirSync(ENGINE_DIR).filter((f) => f.endsWith('.ts'));

  it('finds engine modules', () => {
    expect(files.length).toBeGreaterThanOrEqual(10);
  });

  for (const file of files) {
    it(`${file} has zero side effects or shell imports`, () => {
      const content = readFileSync(join(ENGINE_DIR, file), 'utf8');
      for (const rule of FORBIDDEN_PATTERNS) {
        expect(rule.regex.test(content), `${file} matched forbidden pattern: ${rule.label}`).toBe(false);
      }
    });
  }
});
