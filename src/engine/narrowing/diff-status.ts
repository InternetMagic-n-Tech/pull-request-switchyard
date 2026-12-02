import type { LocatorRegistry } from '../selectors/registry';
import type { FileStatus } from './files';

export interface DiffInfo {
  status: FileStatus;
  oldPath?: string;
  binary: boolean;
}

export function parseDiffStatuses(text: string): Map<string, DiffInfo> {
  const out = new Map<string, DiffInfo>();
  let cur: { header: string; added: boolean; deleted: boolean; from?: string; to?: string; similarity?: number; binary: boolean; plus?: string; minus?: string } | null = null;
  let inHunk = false;

  const flush = () => {
    if (!cur) return;
    const same = samePath(cur.header);
    const path = cur.to ?? same ?? (cur.deleted ? cur.minus : cur.plus);
    if (path && !path.startsWith('"')) {
      const renamed = cur.from !== undefined && cur.to !== undefined && cur.from !== cur.to;
      const status: FileStatus = cur.added ? 'added' : cur.deleted ? 'deleted' : renamed ? (cur.similarity === 100 ? 'renamed' : 'renamed-modified') : 'modified';
      out.set(path, { status, ...(renamed ? { oldPath: cur.from } : {}), binary: cur.binary });
    }
    cur = null;
  };

  for (const line of text.split('\n')) {
    if (line.startsWith('diff --git ')) {
      flush();
      cur = { header: line.slice(11), added: false, deleted: false, binary: false };
      inHunk = false;
      continue;
    }
    if (!cur || inHunk) continue;
    if (line.startsWith('@@')) inHunk = true;
    else if (line.startsWith('new file mode')) cur.added = true;
    else if (line.startsWith('deleted file mode')) cur.deleted = true;
    else if (line.startsWith('rename from ')) cur.from = line.slice(12);
    else if (line.startsWith('rename to ')) cur.to = line.slice(10);
    else if (line.startsWith('similarity index ')) cur.similarity = parseInt(line.slice(17), 10);
    else if (line.startsWith('Binary files ') || line.startsWith('GIT binary patch')) cur.binary = true;
    else if (line.startsWith('--- a/')) cur.minus = line.slice(6);
    else if (line.startsWith('+++ b/')) cur.plus = line.slice(6);
  }
  flush();
  return out;
}

function samePath(header: string): string | undefined {
  if (!header.startsWith('a/') || (header.length - 5) % 2 !== 0) return undefined;
  const p = header.slice(2, (header.length - 5) / 2 + 2);
  return header === `a/${p} b/${p}` ? p : undefined;
}

const encodeRef = (ref: string) =>
  ref
    .split('/')
    .map(s => encodeURIComponent(s).replace(/%3A/gi, ':'))
    .join('/');

export function compareDiffUrl(origin: string, repo: string, base: string, head: string): string {
  return `${origin}/${repo}/compare/${encodeRef(base)}...${encodeRef(head)}.diff`;
}

export type DiffState = 'idle' | 'loading' | 'ready' | 'failed' | 'blocked';

export class DiffPermissionError extends Error { }

export interface DiffSourceDeps {
  reg: LocatorRegistry;
  fetchText: (url: string) => Promise<string>;
  origin: () => string;
  pathname: () => string;
  repo: () => string;
  onLoad: () => void;
}

export class DiffStatusSource {
  private results = new Map<string, Map<string, DiffInfo> | 'failed'>();
  private inflight = new Set<string>();
  private blocked = new Set<string>();
  private currentUrl: string | null = null;

  constructor(private deps: DiffSourceDeps) {}

  url(): string | null {
    const path = this.deps.pathname();
    if (!/^\/[^/]+\/[^/]+\/pull\/\d+\/(files|changes)\/?$/.test(path)) return null;
    const refs = this.deps.reg.all('pr.refs', document, { track: false, deep: false }).map(e => e.textContent?.trim() ?? '');
    const [base, head] = refs;
    const repo = this.deps.repo();
    const baseHref = this.deps.reg.all('pr.refs', document, { track: false, deep: false })[0]?.getAttribute('href');
    if (baseHref && !baseHref.startsWith(`/${repo}/tree/`)) return null;
    return base && head && repo ? compareDiffUrl(this.deps.origin(), repo, base, head) : null;
  }

  state(): DiffState {
    const url = this.url();
    if (!url) return 'idle';
    const r = this.results.get(url);
    if (r) return r === 'failed' ? 'failed' : 'ready';
    return this.inflight.has(url) ? 'loading' : this.blocked.has(url) ? 'blocked' : 'idle';
  }

  get(path: string): DiffInfo | undefined {
    const r = this.currentUrl ? this.results.get(this.currentUrl) : undefined;
    return r && r !== 'failed' ? r.get(path) : undefined;
  }

  ensure() {
    const url = this.url();
    this.currentUrl = url;
    if (!url || this.results.has(url) || this.inflight.has(url)) return;
    if (this.blocked.has(url)) return;
    this.inflight.add(url);
    this.deps
      .fetchText(url)
      .then(text => {
        this.results.set(url, text.includes('diff --git ') ? parseDiffStatuses(text) : 'failed');
      })
      .catch(e => {
        if (e instanceof DiffPermissionError) this.blocked.add(url);
        else this.results.set(url, 'failed');
      })
      .finally(() => {
        this.inflight.delete(url);
        this.deps.onLoad();
      });
  }

  retry() {
    const url = this.url();
    if (!url) return;
    this.blocked.delete(url);
    if (this.results.get(url) === 'failed') this.results.delete(url);
    this.ensure();
  }
}
