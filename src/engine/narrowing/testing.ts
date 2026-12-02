import { COLUMNS, ROWS, fullMatrix, type Category, type Column, type Matrix } from './matrix';

export const digest = (n: number) => n.toString(16).padStart(64, '0');

export function row(n: number, path: string, hunk: string | null, oldPath?: string) {
  const code = oldPath
    ? `<span aria-hidden="true">\u200e${oldPath}\u200e → \u200e…/${path.split('/').pop()}\u200e</span><span class="sr-only">${oldPath} renamed to ${path} </span>`
    : `<span aria-hidden="true">\u200e${path}\u200e</span>`;
  const hunkRow = hunk
    ? `<table><tbody><tr><td data-diff-cell="hunk"><div><code><div data-diff-text-inner="true">${hunk}</div></code></div></td></tr></tbody></table>`
    : '';
  return `<div class="virtualizedDiffRow__x" data-index="${n}" data-path-digest="${digest(n)}"><div><h3><a href="#d"><code>${code}</code></a></h3>${hunkRow}</div></div>`;
}

export function rowNew(n: number, path: string, hunk: string | null, oldPath?: string) {
  return row(n, path, hunk, oldPath).replace(/ data-index="\d+" data-path-digest="[0-9a-f]+"/, ` id="diff-${digest(n)}" role="region"`);
}


export function unticked(...cells: [Category, Column | '*'][]): Matrix {
  const m = fullMatrix();
  for (const [r, c] of cells) for (const col of c === '*' ? COLUMNS : [c]) m[r][col] = false;
  return m;
}

export function showOnly(rows: Category[], cols: Column[]): Matrix {
  const m = fullMatrix();
  for (const r of ROWS) for (const c of COLUMNS) m[r][c] = rows.includes(r) && cols.includes(c);
  return m;
}

const PRESETS: Record<string, Matrix> = {
  'tests-removed': showOnly(['tests'], ['deleted']),
  'hide-tests': unticked(['tests', '*']),
  'only-tests': showOnly(['tests'], COLUMNS),
  'hide-images': unticked(['images', '*']),
  'hide-binary': unticked(['binary', '*']),
  'only-new': showOnly(ROWS, ['new']),
  'only-deleted': showOnly(ROWS, ['deleted']),
};
export const preset = (id: string): Matrix => PRESETS[id];
