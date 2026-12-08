#!/usr/bin/env node
/**
 * Packages dist-portal/ into dist-cloudflare/Seas-AI-Portal-<version>.zip
 * for Cloudflare Pages → Create deployment → Upload assets.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const dist = join(root, 'dist-portal');
const zipDir = join(root, 'dist-cloudflare');
const zipPath = join(zipDir, `Seas-AI-Portal-${pkg.version}.zip`);

await stat(join(dist, '_worker.js')).catch(() => {
  console.error('portal zip: run `npm run portal:build` first (dist-portal is missing).');
  process.exit(1);
});
await mkdir(zipDir, { recursive: true });

const skip = new Set(['wrangler.toml', 'version.json']);
execFileSync(
  'python3',
  [
    '-c',
    `
import os, sys, zipfile
root, out = sys.argv[1], sys.argv[2]
skip = {'wrangler.toml', 'version.json'}
count = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith('.'))
        for name in sorted(files):
            path = os.path.join(base, name)
            rel = os.path.relpath(path, root).replace(os.sep, '/')
            if rel in skip or rel.startswith('.'):
                continue
            z.write(path, rel)
            count += 1
print(count)
`,
    dist,
    zipPath,
  ],
  { stdio: ['ignore', 'pipe', 'inherit'] },
);

const size = (await stat(zipPath)).size;
console.log(`portal zip → ${zipPath.replace(root + '/', '')} (${Math.round(size / 1024)} KB)`);
