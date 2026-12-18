import { describe, expect, it } from 'vitest';

const ROUTE_REGISTRY = 'app/routes.ts';
const sourceFiles = import.meta.glob<string>('./**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
});

function featureOwner(relativePath: string): string | null {
  const match = /^features\/([^/]+)\//.exec(relativePath);
  return match ? match[1] : null;
}

function resolveRelativePath(fromFile: string, specifier: string): string {
  const baseParts = fromFile.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') baseParts.pop();
    else baseParts.push(part);
  }
  return baseParts.join('/');
}

function extractModuleSpecifiers(source: string): string[] {
  // Strip comments so examples in docstrings do not cause false positives.
  const withoutComments = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?['"]([^'"]+)['"]/g,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\bvi\.(?:mock|doMock|importActual)\(\s*['"]([^'"]+)['"]/g,
  ];
  const specifiers: string[] = [];
  for (const pattern of patterns) {
    for (const match of withoutComments.matchAll(pattern)) {
      if (match[1]) specifiers.push(match[1]);
    }
  }
  return specifiers;
}

describe('web feature dependency boundaries', () => {
  it('only allows a feature package and app/routes.ts to reference files inside src/features/<name>', () => {
    const entries = Object.entries(sourceFiles);
    expect(entries.length).toBeGreaterThan(20);

    const violations: string[] = [];
    for (const [rawPath, source] of entries) {
      const relative = rawPath.replace(/^\.\//, '');
      if (relative === ROUTE_REGISTRY) continue;

      const owner = featureOwner(relative);
      for (const specifier of extractModuleSpecifiers(source)) {
        if (!specifier.startsWith('.')) continue;
        const resolved = resolveRelativePath(relative, specifier);
        const target = featureOwner(resolved);
        if (target && target !== owner) {
          violations.push(`${relative} references features/${target} (${specifier})`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
