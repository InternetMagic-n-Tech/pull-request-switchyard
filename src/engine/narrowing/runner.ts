import type { LocatorRegistry } from '../selectors/registry';
import type { DiffState, DiffStatusSource } from './diff-status';
import { readFileEntries, type FileEntry, type FileStatus } from './files';
import type { HideController } from './hide';
import { inList, type Layer } from './lists';
import { ROWS, categoryOf, decideMatrix, fullMatrix, isFull, statusColumn, type Category, type Column, type Matrix } from './matrix';
import { computeTreeHidden } from './tree';
import { readTreeEntries } from './tree-status';

export interface RunnerDeps {
  reg: LocatorRegistry;
  getLayers: () => Layer[];
  repo: () => string;
  hide: HideController;
  diffs?: DiffStatusSource;
  customIds?: () => string[];
  hiddenIds?: () => string[];
}

export interface Stats {
  rendered: number;
  hidden: number;
  undetermined: number;
  byStatus: Record<FileStatus, number>;
  diffState: DiffState;
  cells: Record<Category, Record<Column, number>>;
}

const emptyCounts = (): Record<FileStatus, number> => ({
  added: 0,
  deleted: 0,
  modified: 0,
  renamed: 0,
  'renamed-modified': 0,
  unknown: 0,
});

const emptyCells = (rows: string[]): Record<Category, Record<Column, number>> =>
  Object.fromEntries(rows.map(r => [r, { new: 0, edited: 0, moved: 0, deleted: 0 }]));

export class FilterRunner {
  private filter: Matrix | null = null;
  private decisions = new Map<string, 'hide' | 'keep'>();
  private pathDecisions = new Map<string, 'hide' | 'keep'>();
  private entries: FileEntry[] = [];
  private observer: MutationObserver | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private deps: RunnerDeps) {}

  get active() {
    return this.filter;
  }

  start(matrix: Matrix) {
    if (isFull(matrix)) return this.stop();
    this.filter = matrix;
    this.decisions.clear();
    this.pathDecisions.clear();
    this.refresh();
    this.observer ??= new MutationObserver(() => {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.refresh(), 150);
    });
    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  stop() {
    this.filter = null;
    this.decisions.clear();
    this.pathDecisions.clear();
    this.entries = [];
    this.observer?.disconnect();
    clearTimeout(this.timer);
    this.deps.hide.clear();
  }

  refresh() {
    const m = this.filter;
    if (!m) return;
    const layers = this.deps.getLayers();
    const repo = this.deps.repo();
    this.entries = this.merge(readFileEntries(this.deps.reg));
    for (const e of this.entries) {
      const d = decideMatrix(m, e.status, this.memberOf(e), this.custom());
      this.decisions.set(e.digest, d);
      this.pathDecisions.set(e.path, d);
      if (e.oldPath) this.pathDecisions.set(e.oldPath, d);
    }
    this.deps.hide.set(Array.from(this.decisions).filter(([, v]) => v === 'hide').map(([k]) => k));
    this.deps.hide.setTree(computeTreeHidden(this.deps.reg, m, (listId, path) => !(this.deps.hiddenIds?.() ?? []).includes(listId) && inList(layers, listId, repo, path), this.pathDecisions, document, this.custom()));
  }

  private custom = () => this.deps.customIds?.() ?? [];

  private memberOf(e: FileEntry) {
    const layers = this.deps.getLayers();
    const repo = this.deps.repo();
    const hidden = this.deps.hiddenIds?.() ?? [];
    return (listId: string) =>
      !hidden.includes(listId) &&
      ((listId === 'binary' && e.binary) || inList(layers, listId, repo, e.path) || (!!e.oldPath && inList(layers, listId, repo, e.oldPath)));
  }

  /** Rows give exact status once a diff is drawn; the tree's icons fill in files whose diff is not drawn and files with no row yet. */
  private merge(rows: FileEntry[]): FileEntry[] {
    const byDigest = new Map(rows.map(r => [r.digest, r]));
    const out = [...rows];
    for (const t of readTreeEntries(this.deps.reg)) {
      const row = byDigest.get(t.digest);
      if (!row) out.push({ digest: t.digest, index: -1, path: t.path, status: t.status, binary: false });
      else if (row.status === 'unknown') row.status = t.status;
    }
    for (const e of out) {
      const d = this.deps.diffs?.get(e.path);
      if (!d) continue;
      e.status = d.status;
      if (d.oldPath && !e.oldPath) e.oldPath = d.oldPath;
      e.binary ||= d.binary;
    }
    return out;
  }

  stats(): Stats {
    const entries = this.filter ? this.entries : this.merge(readFileEntries(this.deps.reg));
    const byStatus = emptyCounts();
    const cells = emptyCells([...this.custom(), ...ROWS]);
    for (const e of entries) {
      byStatus[e.status]++;
      const col = statusColumn(e.status);
      const cell = cells[categoryOf(this.memberOf(e), this.custom())];
      if (col && cell) cell[col]++;
    }
    return {
      rendered: entries.length,
      hidden: this.deps.hide.size,
      undetermined: byStatus.unknown,
      byStatus,
      diffState: this.deps.diffs?.state() ?? 'idle',
      cells,
    };
  }
}

export { fullMatrix };
