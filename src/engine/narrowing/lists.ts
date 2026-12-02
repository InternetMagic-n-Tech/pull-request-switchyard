import { matchPattern } from './glob';

export type ListId = string;
export type LayerKind = 'builtin' | 'pack' | 'jest' | 'global' | 'repo' | 'path' | 'temp';

export interface Layer {
  id: string;
  label: string;
  kind: LayerKind;
  repo?: string;
  pathPrefix?: string;
  lists: Record<ListId, string[]>;
}

export const KIND_ORDER: Record<LayerKind, number> = { builtin: 0, pack: 1, jest: 2, global: 3, repo: 4, path: 5, temp: 6 };

export const LIST_LABELS: Record<string, string> = {
  language: 'Code (language files)',
  text: 'Text files',
  tests: 'Tests',
  snapshots: 'Snapshots',
  migrations: 'Database migrations',
  generated: 'Generated / lockfiles',
  docs: 'Docs',
  images: 'Images (incl. SVG)',
  binary: 'Binary files',
};

const IMAGES = '**/*.{png,jpg,jpeg,gif,webp,avif,bmp,ico,icns,tif,tiff,heic,svg,svgz}';

export const LIST_HINTS: Record<string, string> = {
  language: 'Source code in a programming, markup or script language. Claims a file only when no more specific list does (tests, snapshots, migrations, generated, docs, images, binary).',
  text: 'Plain text and configuration data (txt, json, yaml, toml, csv, xml...). Claims a file only when no more specific list does.',
  tests: 'Files that are tests (spec, test, __tests__, mocks). A row in the Files changed matrix.',
  snapshots: 'Snapshot files (__snapshots__, .snap and any stack packs you enabled). Checked before tests, so a snapshot inside a tests folder is a snapshot.',
  migrations: 'Database migration files (migrations folders, Alembic, Prisma, Flyway, Liquibase and similar).',
  generated: 'Generated files: lockfiles, build output, minified files, source maps.',
  docs: 'Documentation files such as markdown and README files.',
  images: 'Image files including SVG.',
  binary: 'Binary files: images, fonts, archives, PDFs, audio and video, plus any file GitHub says is binary.',
};

const CODE =
  '**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts,py,pyi,rb,go,rs,java,kt,kts,scala,swift,m,mm,c,h,cc,cpp,cxx,hpp,hh,cs,fs,vb,php,lua,pl,pm,r,jl,dart,ex,exs,erl,hs,clj,cljs,groovy,sh,bash,zsh,ps1,sql,vue,svelte,astro,css,scss,sass,less,html,htm}';

export const BUILTIN_LAYER: Layer = {
  id: 'builtin',
  label: 'Built-in',
  kind: 'builtin',
  lists: {
    language: [CODE, '**/{Dockerfile,Makefile}'],
    text: ['**/*.{txt,json,jsonc,json5,yml,yaml,toml,ini,cfg,conf,env,properties,csv,tsv,xml}'],
    migrations: [
      '**/migrations/**',
      '**/migrate/**',
      '**/alembic/versions/**',
      '**/prisma/migrations/**',
      '**/flyway/**',
      '**/liquibase/**',
      '**/*.migration.{js,ts,sql}',
    ],
    tests: [
      '**/__tests__/**',
      '**/__mocks__/**',
      '**/*.{test,spec}.{js,jsx,ts,tsx,mjs,cjs,mts,cts}',
      '**/test/**',
      '**/tests/**',
    ],
    snapshots: ['**/__snapshots__/**', '**/*.snap'],
    generated: [
      '**/*.min.{js,css}',
      '**/*.map',
      '**/dist/**',
      '**/build/**',
      '**/package-lock.json',
      '**/pnpm-lock.yaml',
      '**/yarn.lock',
      '**/*.generated.*',
    ],
    docs: ['**/*.{md,mdx,rst,adoc}', 'docs/**', '**/{README,CHANGELOG,CONTRIBUTING,LICENSE,NOTICE}*'],
    images: [IMAGES],
    binary: [
      IMAGES,
      '**/*.{woff,woff2,ttf,otf,eot}',
      '**/*.{zip,gz,tgz,tar,7z,rar,jar,aar,apk,ipa,dmg,exe,dll,so,dylib,a,o,class,bin}',
      '**/*.{pdf,psd,sketch,fig,ai}',
      '**/*.{mp3,mp4,m4a,mov,avi,wav,ogg,webm}',
    ],
  },
};

export interface Verdict {
  member: boolean;
  decidedBy: string | null;
}

function relativeTo(layer: Layer, repo: string, path: string): string | null {
  if (layer.repo && layer.repo !== repo) return null;
  const prefix = layer.pathPrefix?.replace(/^\/+|\/+$/g, '');
  if (!prefix) return path;
  return path.startsWith(`${prefix}/`) ? path.slice(prefix.length + 1) : null;
}

/** Later layers override earlier ones. Within one layer, a "!" pattern beats a positive one. */
export function verdict(layers: Layer[], listId: ListId, repo: string, path: string): Verdict {
  const ordered = layers
    .map((l, i) => ({ l, i }))
    .sort((a, b) => KIND_ORDER[a.l.kind] - KIND_ORDER[b.l.kind] || a.i - b.i)
    .map(x => x.l);
  let result: Verdict = { member: false, decidedBy: null };
  for (const layer of ordered) {
    const patterns = layer.lists[listId];
    if (!patterns?.length) continue;
    const rel = relativeTo(layer, repo, path);
    if (rel === null) continue;
    const negHit = patterns.some(p => p.startsWith('!') && matchPattern(p.slice(1), rel));
    const posHit = patterns.some(p => !p.startsWith('!') && matchPattern(p, rel));
    if (negHit) result = { member: false, decidedBy: layer.label };
    else if (posHit) result = { member: true, decidedBy: layer.label };
  }
  return result;
}

export const inList = (layers: Layer[], listId: ListId, repo: string, path: string) =>
  verdict(layers, listId, repo, path).member;
