import { useEffect, useState } from 'react';
import { Button } from '@/components/primitives/button';
import { registry } from '@/engine/instance';
import { loadAllDiffs } from '@/engine/expand-all';
import { parsePatterns } from '@/engine/narrowing/glob';
import {
  getCustomTypes,
  getGlobalPatterns,
  getHiddenRows,
  hideRow,
  removeCustomType,
  renameCustomType,
  runner,
  saveCustomType,
  saveGlobalList,
  showRow,
} from '@/engine/narrowing/instance';
import { COLUMNS, COLUMN_LABELS, ROWS, ROW_LABELS, fullMatrix, isFull, type Category, type Column, type Matrix } from '@/engine/narrowing/matrix';
import { customTypes, hiddenRows, type CustomType } from '@/engine/storage';
import type { Stats } from '@/engine/narrowing/runner';
import { collapseTree, expandTree } from '@/engine/narrowing/tree-expand';
import { LIST_HINTS } from '@/engine/narrowing/lists';

const stopKeys = (e: React.KeyboardEvent) => e.stopPropagation();

const COLUMN_HINTS: Record<Column, string> = {
  new: 'Files added in this PR',
  edited: 'Files changed in place',
  moved: 'Files renamed or moved (including ones also edited)',
  deleted: 'Files removed in this PR',
};
const ROW_HINTS: Record<string, string> = {
  ...LIST_HINTS,
  other: 'Files that no list claims. Edit the lists under File patterns to move files between rows.',
};

export function NarrowSection() {
  const [matrix, setMatrix] = useState<Matrix>(() => runner.active ?? fullMatrix());
  const [stats, setStats] = useState<Stats | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState<CustomType[]>(getCustomTypes());
  const [typeName, setTypeName] = useState('');
  const [typeGlobs, setTypeGlobs] = useState('');
  const [typeMsg, setTypeMsg] = useState('');
  const [hidden, setHidden] = useState<string[]>(getHiddenRows());
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [draftName, setDraftName] = useState('');
  const rows = [...custom.map(c => c.id), ...ROWS.filter(r => !hidden.includes(r))];
  const rowLabel = (r: string) => custom.find(c => c.id === r)?.label ?? ROW_LABELS[r];
  const on = (r: string, c: Column) => matrix[r]?.[c] ?? true;
  const rowOf = (r: string) => Object.fromEntries(COLUMNS.map(c => [c, on(r, c)])) as Matrix[string];

  useEffect(() => {
    const tick = () => {
      setStats(runner.stats());
      // A navigation stops the runner behind the panel's back.
      if (!runner.active) setMatrix(m => (isFull(m) ? m : fullMatrix()));
    };
    tick();
    const id = setInterval(tick, 1500);
    const stopWatch = customTypes.watch(setCustom);
    const stopHidden = hiddenRows.watch(setHidden);
    return () => {
      stopHidden();
      clearInterval(id);
      stopWatch();
    };
  }, []);

  const commit = (next: Matrix) => {
    setMatrix(next);
    runner.start(next);
    setStats(runner.stats());
  };
  const toggle = (r: Category, c: Column) => commit({ ...matrix, [r]: { ...rowOf(r), [c]: !on(r, c) } });
  const setRow = (r: Category) => {
    const next = COLUMNS.some(c => !on(r, c));
    commit({
      ...matrix,
      [r]: Object.fromEntries(COLUMNS.map(c => [c, next])) as Matrix[Category],
    });
  };
  const setColumn = (c: Column) => {
    const next = rows.some(r => !on(r, c));
    commit({
      ...matrix,
      ...Object.fromEntries(rows.map(r => [r, { ...rowOf(r), [c]: next }])),
    } as Matrix);
  };
  const startEdit = (r: string) => {
    setEditing(r);
    setDraft(getGlobalPatterns(r).join('\n'));
    setDraftName(rowLabel(r) ?? '');
  };
  const saveEdit = async () => {
    if (editing) {
      await saveGlobalList(editing, parsePatterns(draft));
      if (editing.startsWith('custom:') && draftName.trim() && draftName.trim() !== rowLabel(editing)) await renameCustomType(editing, draftName);
    }
    setEditing(null);
  };
  const removeRow = (r: string) => (r.startsWith('custom:') ? removeCustomType(r) : hideRow(r));
  const addType = async () => {
    const err = await saveCustomType(typeName, parsePatterns(typeGlobs));
    setTypeMsg(err ?? `Saved "${typeName.trim()}". It is now a row above, checked before the built-in rows.`);
    if (!err) {
      setTypeName('');
      setTypeGlobs('');
    }
  };
  const restore = () => {
    runner.stop();
    setMatrix(fullMatrix());
    setStats(runner.stats());
  };

  const run = async (label: string, fn: () => Promise<{ clicks: number; capped?: boolean }>, done: (n: number, capped?: boolean) => string) => {
    setBusy(true);
    setNote(`${label}…`);
    try {
      const r = await fn();
      setNote(done(r.clicks, r.capped));
      runner.refresh();
      setStats(runner.stats());
    } catch {
      setNote(`${label} failed`);
    } finally {
      setBusy(false);
    }
  };

  const active = !isFull(matrix);
  const needsStatus = active && !!stats?.undetermined;

  return (
    <details open className="group">
      <summary
        className="cursor-pointer text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
        title="Tick what to show. Each box is one kind of file in one kind of change. Unticked boxes hide those files on the Files changed tab and in its file tree. Nothing is reloaded and GitHub's page is not changed."
      >
        Files changed
      </summary>
      <section className="mt-2 space-y-2">
        <table className="w-full table-fixed border-collapse text-[10px]">
          <thead>
            <tr>
              <th className="w-[4.5rem]" />
              {COLUMNS.map(c => (
                <th key={c} className="px-0 pb-1 text-center font-semibold">
                  <button
                    className="w-full hover:underline"
                    title={`${COLUMN_HINTS[c]}. Click to tick or untick the whole column.`}
                    onClick={() => setColumn(c)}
                  >
                    {COLUMN_LABELS[c]}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r} className="border-t border-border/50">
                <th className="py-0.5 pr-1 text-left font-normal">
                  <div className="flex items-center gap-0.5">
                    <button
                      className="min-w-0 flex-1 truncate text-left hover:underline"
                      title={`${ROW_HINTS[r] ?? `Your file type "${rowLabel(r)}".`} Click to tick or untick the whole row.`}
                      onClick={() => setRow(r)}
                    >
                      {rowLabel(r)}
                    </button>
                    {r !== 'other' && (
                      <>
                        <button
                          className="px-0.5 text-muted-foreground hover:text-foreground"
                          aria-label={`Edit patterns for ${rowLabel(r)}`}
                          title={
                            r.startsWith('custom:')
                              ? 'Edit the patterns for this file type.'
                              : 'Edit your extra patterns for this row. They are added to the built-in ones; start a line with ! to exclude files.'
                          }
                          onClick={() => (editing === r ? setEditing(null) : startEdit(r))}
                        >
                          ✎
                        </button>
                        <button
                          className="px-0.5 text-muted-foreground hover:text-foreground"
                          aria-label={`Remove ${rowLabel(r)}`}
                          title={
                            r.startsWith('custom:')
                              ? 'Remove this file type and its patterns.'
                              : 'Remove this row from the matrix. Its files fall into the next matching row. Bring it back under File types.'
                          }
                          onClick={() => void removeRow(r)}
                        >
                          ×
                        </button>
                      </>
                    )}
                  </div>
                </th>
                {COLUMNS.map(c => (
                  <td key={c} className="text-center">
                    <label
                      className="flex flex-col items-center leading-tight"
                      title={`${rowLabel(r)}, ${COLUMN_LABELS[c].toLowerCase()}: ${stats?.cells[r]?.[c] ?? 0} file(s) known. Tick to show, untick to hide.`}
                    >
                      <input type="checkbox" checked={on(r, c)} onChange={() => toggle(r, c)} />
                      <span className="text-[9px] tabular-nums text-muted-foreground">{stats?.cells[r]?.[c] || ''}</span>
                    </label>
                  </td>
                ))}
              </tr>
            ))}
            {editing && (
              <tr>
                <td colSpan={COLUMNS.length + 1} className="space-y-1 pt-1">
                  <p
                    className="text-[10px] text-muted-foreground"
                    title="A line starting with ! removes matching files from this row, even ones the built-in patterns claim. Example: !**/legacy/** keeps everything under a legacy folder out of this row."
                  >
                    {rowLabel(editing)}: one glob per line
                    {editing.startsWith('custom:') ? '' : ', added to the built-in patterns; start with ! to exclude'}.
                  </p>
                  {editing.startsWith('custom:') && (
                    <input
                      className="h-7 w-full rounded-md border border-input bg-background px-2 text-[11px]"
                      title="The name shown as this row in the matrix. Renaming keeps the patterns."
                      value={draftName}
                      onChange={e => setDraftName(e.target.value)}
                      onKeyDown={stopKeys}
                      onKeyUp={stopKeys}
                      onKeyPress={stopKeys}
                    />
                  )}
                  <textarea
                    className="w-full rounded-md border border-input bg-background p-2 font-mono text-[10px] leading-snug"
                    rows={4}
                    value={draft}
                    onChange={e => setDraft(e.target.value)}
                    onKeyDown={stopKeys}
                    onKeyUp={stopKeys}
                    onKeyPress={stopKeys}
                  />
                  <div className="flex gap-1">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => void saveEdit()}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" className="flex-1" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <details>
          <summary
            className="cursor-pointer text-[10px] text-muted-foreground"
            title="Add your own kind of file, for example GraphQL files, as a new row in the matrix."
          >
            File types
          </summary>
          <div className="mt-1 space-y-1">
            {custom.map(c => (
              <div key={c.id} className="flex items-center justify-between gap-2">
                <span className="truncate text-[10px]" title="Change its patterns under File patterns.">
                  {c.label}
                </span>
                <Button size="sm" variant="ghost" title="Remove this file type and its patterns." onClick={() => void removeCustomType(c.id)}>
                  Remove
                </Button>
              </div>
            ))}
            {hidden.map(h => (
              <div key={h} className="flex items-center justify-between gap-2">
                <span className="truncate text-[10px] text-muted-foreground">{ROW_LABELS[h] ?? h} (removed)</span>
                <Button size="sm" variant="ghost" title="Show this row in the matrix again." onClick={() => void showRow(h)}>
                  Show
                </Button>
              </div>
            ))}
            <input
              className="h-7 w-full rounded-md border border-input bg-background px-2 text-[11px]"
              placeholder="Name, e.g. GraphQL"
              title="The name shown as a row in the matrix."
              value={typeName}
              onChange={e => setTypeName(e.target.value)}
              onKeyDown={stopKeys}
              onKeyUp={stopKeys}
              onKeyPress={stopKeys}
            />
            <textarea
              className="w-full rounded-md border border-input bg-background p-2 font-mono text-[10px] leading-snug"
              rows={3}
              placeholder={'One glob per line, e.g.\n**/*.{graphql,gql}'}
              title="Which files belong to this type. Globs like **/*.graphql, one per line; start a line with ! to exclude. Saved for every repo."
              value={typeGlobs}
              onChange={e => setTypeGlobs(e.target.value)}
              onKeyDown={stopKeys}
              onKeyUp={stopKeys}
              onKeyPress={stopKeys}
            />
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              title="Add the file type as a new matrix row. Your types are checked before the built-in rows."
              onClick={() => void addType()}
            >
              Add file type
            </Button>
            {typeMsg && <p className="text-[10px] text-muted-foreground">{typeMsg}</p>}
          </div>
        </details>
        <Button
          size="sm"
          variant="secondary"
          className="w-full"
          disabled={!active}
          title="Tick every box and show every file again. Instant, nothing is reloaded."
          onClick={restore}
        >
          Restore all
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="w-full"
          disabled={busy}
          title="Click every 'Load Diff' button on this page so each file's diff is drawn. Needed only when a file's status is still unknown."
          onClick={() =>
            run(
              'Loading diffs',
              () =>
                loadAllDiffs(registry, {
                  onProgress: n => setNote(`Loaded ${n}…`),
                }),
              (n, capped) => `Loaded ${n} diff(s)${capped ? ', hit round cap' : ''}`,
            )
          }
        >
          Load all diffs
        </Button>
        <div className="grid grid-cols-2 gap-1">
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            title="Open every folder in the file tree on the left so all entries are in the page."
            onClick={() =>
              run(
                'Expanding',
                () => expandTree(registry),
                n => (n ? `Expanded ${n} folder(s)` : 'No file tree found or nothing to open'),
              )
            }
          >
            Expand tree
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            title="Close every open folder in the file tree."
            onClick={() =>
              run(
                'Collapsing',
                () => collapseTree(registry),
                n => (n ? `Collapsed ${n} folder(s)` : 'No file tree found or nothing to close'),
              )
            }
          >
            Collapse tree
          </Button>
        </div>
        {note && <p className="text-[10px] text-muted-foreground">{note}</p>}
        {stats?.diffState === 'loading' && <p className="text-[10px] text-muted-foreground">Reading the PR's file list from GitHub…</p>}
        {stats?.diffState === 'blocked' && (
          <p
            className="text-[10px] text-muted-foreground"
            title="Open the extension popup, Access tab, and click Allow. Until then, status comes from the file tree icons and drawn diffs."
          >
            Allow reading in the popup's Access tab to get every file's status at once. Using the file tree meanwhile.
          </p>
        )}
        {stats?.diffState === 'failed' && (
          <p
            className="text-[10px] text-muted-foreground"
            title="The compare diff could not be read (too large, blocked, or the branch names were not found), so status comes from drawn diffs and the file tree."
          >
            Could not read the PR's file list; using drawn diffs and the file tree.
          </p>
        )}
        {needsStatus && (
          <p
            className="text-[10px] text-amber-500"
            title="Files with no known status are judged by their row alone: hidden only when every box in the row is unticked."
          >
            {stats?.undetermined} file(s) have no known status yet. Use "Expand tree" or "Load all diffs" so the boxes can sort them.
          </p>
        )}
        {stats && (
          <p
            className="text-[10px] text-muted-foreground"
            title="Counts under the boxes are files known so far: drawn diffs, open folders in the file tree and the PR's file list."
          >
            {stats.hidden} hidden of {stats.rendered} known.
          </p>
        )}
      </section>
    </details>
  );
}
