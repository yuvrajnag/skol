import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function walkTsx(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsx(full));
    } else if (entry.name.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

describe('Screen hard-coded text guard (Part A)', () => {
  const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
  const screenDirs = [
    path.join(repoRoot, 'apps', 'family', 'src', 'app'),
    path.join(repoRoot, 'apps', 'staff', 'src', 'app'),
  ];

  it('fails if any screen in apps/family or apps/staff contains hard-coded English UI copy', () => {
    const violations: string[] = [];
    const propRegex = /\b(?:label|title|subtitle|placeholder|message|hint)="([^"]+)"/g;
    const textChildRegex = /<Text\b[^>]*>([^<{}]*[A-Za-z]{2,}[^<{}]*)<\/Text>/g;

    for (const dir of screenDirs) {
      for (const file of walkTsx(dir)) {
        const content = fs.readFileSync(file, 'utf8');
        const rel = path.relative(repoRoot, file);

        let match: RegExpExecArray | null;
        while ((match = propRegex.exec(content)) !== null) {
          const val = match[1]?.trim() ?? '';
          if (val && /[A-Za-z]{2,}/.test(val)) {
            violations.push(`${rel}: hard-coded prop ${match[0]}`);
          }
        }

        while ((match = textChildRegex.exec(content)) !== null) {
          const val = match[1]?.trim() ?? '';
          if (val && /[A-Za-z]{2,}/.test(val)) {
            violations.push(`${rel}: hard-coded <Text> "${val}"`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
