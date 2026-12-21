// Builds the current Tidepool site into public/tidepool/ (ignored by Git).
// Source: main of edg-r/tidepool-ucsd, or a local checkout named in TIDEPOOL_DIR.
// --if-missing keeps an existing copy, so the dev server can start offline.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'https://github.com/edg-r/tidepool-ucsd.git';
const out = fileURLToPath(new URL('../public/tidepool', import.meta.url));

if (process.argv.includes('--if-missing') && existsSync(join(out, 'opportunities.json'))) process.exit(0);

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' }).trim();
const temp = mkdtempSync(join(tmpdir(), 'tidepool-'));
try {
  const local = process.env.TIDEPOOL_DIR;
  const source = local ? resolve(local) : join(temp, 'repo');
  if (!local) run('git', ['clone', '--quiet', '--depth', '1', '--branch', 'main', REPO, source]);

  // Copy the committed site, then run the same two builders as Tidepool's own
  // deploy. preview.html is a sample for chat previews, not a page.
  const site = join(source, 'site');
  const skip = ['preview.html', 'o', 'calendars', 'sitemap.xml', 'robots.txt'].map((name) => join(site, name));
  rmSync(out, { recursive: true, force: true });
  cpSync(site, out, { recursive: true, filter: (path) => !skip.includes(path) && !path.endsWith('.DS_Store') });
  for (const script of ['build_pages.py', 'build_ics.py']) run('python3', [join(source, 'scripts', script), out]);
  // Crawlers read robots.txt only at the domain root; ours is public/robots.txt.
  rmSync(join(out, 'robots.txt'));

  const revision = run('git', ['-C', source, 'rev-parse', 'HEAD']);
  writeFileSync(join(out, 'revision.txt'), `${revision}\n`);
  const count = JSON.parse(readFileSync(join(out, 'opportunities.json'), 'utf8')).length;
  console.log(`Tidepool ${revision.slice(0, 7)}: ${count} listings`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
