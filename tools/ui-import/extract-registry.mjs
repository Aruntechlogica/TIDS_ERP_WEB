// Dumps frontend/src/lib/masters/registry.ts (the hand-written MasterConfig map) as JSON,
// so generate.mjs can turn every master into UI_* metadata rows.
//
// registry.ts is TypeScript that imports React (for lazy panels) and lucide-react (icons),
// so it is bundled with the frontend's own esbuild and those two imports are stubbed:
//   • icons become { displayName: '<Name>' } — the name is all metadata needs (SCR_ICON)
//   • lazy(() => import('…/masters/X')) becomes { lazy: '<source>' } — X is the panel name
//
// Usage (from the repo root):  node tools/ui-import/extract-registry.mjs > registry.json
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..', '..');
const entry = join(root, 'frontend', 'src', 'lib', 'masters', 'registry.ts');
const esbuild = createRequire(join(root, 'frontend', 'package.json'))('esbuild');

// Every icon registry.ts imports, read from its import line.
const iconImport = readFileSync(entry, 'utf8').match(/import\s*\{([^}]+)\}\s*from\s*'lucide-react'/);
const icons = iconImport[1].split(',').map(s => s.trim()).filter(s => s && !s.startsWith('type '));

const stubs = {
  name: 'stubs',
  setup(b) {
    b.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'stub' }));
    b.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide-react', namespace: 'stub' }));
    b.onResolve({ filter: /components\/masters\// }, a => ({ path: a.path, external: true }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, a => ({
      loader: 'js',
      contents: a.path === 'react'
        ? 'export const lazy = f => ({ lazy: String(f) });'
        : icons.map(n => `export const ${n} = { displayName: ${JSON.stringify(n)} };`).join('\n'),
    }));
  },
};

const out = await esbuild.build({ entryPoints: [entry], bundle: true, write: false, format: 'esm', platform: 'node', plugins: [stubs] });
const file = join(mkdtempSync(join(tmpdir(), 'ui-import-')), 'registry.mjs');
writeFileSync(file, out.outputFiles[0].text);
const { MASTERS } = await import(pathToFileURL(file).href);

const masters = Object.values(MASTERS).map(m => ({
  ...m,
  icon: m.icon?.displayName ?? null,
  renderExtra: m.renderExtra ? (m.renderExtra.lazy.match(/components\/masters\/([A-Za-z0-9]+)/)?.[1] ?? null) : null,
}));
process.stdout.write(JSON.stringify(masters, null, 2));
