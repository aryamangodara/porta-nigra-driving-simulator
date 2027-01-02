import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16),
  here = (path) => new URL(path, import.meta.url),
  // pictures for links in chats and for the home screen are not needed to play
  SKIP = /^(cover\.jpg|share\.jpg|icons\/.*|\..*)$/,
  /** { path: hash } of everything in public/ that the game needs */
  still = Object.fromEntries(
    readdirSync(here('public'), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name))
      .map((f) => [relative(fileURLToPath(here('public')), f).replaceAll('\\', '/'), f])
      .filter(([path]) => !SKIP.test(path))
      .map(([path, f]) => [path, hash(readFileSync(f))]),
  );

/** Writes sw.js, the service worker, with the list of all files of this build. See src/offline. */
const offline = {
  name: 'offline',
  enforce: 'post',
  apply: 'build',
  generateBundle(_, bundle) {
    const files = { ...still };
    for (const [path, f] of Object.entries(bundle)) files[path] = hash(f.type === 'chunk' ? f.code : f.source);
    if (!files['index.html']) this.error('index.html is missing in the list for the service worker');
    const { version } = JSON.parse(readFileSync(here('package.json'), 'utf8')),
      release = { name: `${version} ${hash(JSON.stringify(files)).slice(0, 8)}`, files },
      [rules, worker] = ['rules', 'worker'].map((f) => readFileSync(here(`src/offline/${f}.js`), 'utf8'));
    this.emitFile({
      type: 'asset',
      fileName: 'sw.js',
      source: `const RELEASE = ${JSON.stringify(release)};\n${rules.replace(/^export /gm, '')}\n${worker}`,
    });
  },
};

export default {
  base: './',
  build: { target: 'esnext', chunkSizeWarningLimit: 1500 },
  define: {
    __DATA__: JSON.stringify(Object.fromEntries(Object.entries(still).filter(([p]) => p.startsWith('data/')))),
  },
  plugins: [offline],
};
