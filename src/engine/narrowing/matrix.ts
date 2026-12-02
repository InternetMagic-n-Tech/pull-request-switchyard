import type { FileStatus } from './files';

export type Category = string;
export type Column = 'new' | 'edited' | 'moved' | 'deleted';

export const ROWS: string[] = ['language', 'text', 'tests', 'snapshots', 'migrations', 'generated', 'docs', 'images', 'binary', 'other'];
export const COLUMNS: Column[] = ['new', 'edited', 'moved', 'deleted'];

const SPECIFICITY: string[] = ['snapshots', 'tests', 'migrations', 'generated', 'docs', 'images', 'binary', 'language', 'text'];

export const ROW_LABELS: Record<string, string> = {
  language: 'Code',
  text: 'Text',
  tests: 'Tests',
  snapshots: 'Snapshots',
  migrations: 'Migrations',
  generated: 'Generated',
  docs: 'Docs',
  images: 'Images',
  binary: 'Binary',
  other: 'Other',
};

export const COLUMN_LABELS: Record<Column, string> = { new: 'New', edited: 'Edited', moved: 'Moved', deleted: 'Deleted' };

export type Matrix = Record<string, Record<Column, boolean>>;

const ALL_ON = (): Record<Column, boolean> => ({ new: true, edited: true, moved: true, deleted: true });

export const fullMatrix = (rows: string[] = ROWS): Matrix => Object.fromEntries(rows.map(r => [r, ALL_ON()]));

export const isFull = (m: Matrix) => Object.values(m).every(row => COLUMNS.every(c => row[c]));

export function statusColumn(s: FileStatus): Column | null {
  switch (s) {
    case 'added':
      return 'new';
    case 'modified':
      return 'edited';
    case 'renamed':
    case 'renamed-modified':
      return 'moved';
    case 'deleted':
      return 'deleted';
    default:
      return null;
  }
}

export function categoryOf(member: (listId: string) => boolean, custom: string[] = []): Category {
  return [...custom, ...SPECIFICITY].find(id => member(id)) ?? 'other';
}

export function decideMatrix(m: Matrix, status: FileStatus, member: (listId: string) => boolean, custom: string[] = []): 'hide' | 'keep' {
  const row = m[categoryOf(member, custom)] ?? ALL_ON();
  const col = statusColumn(status);
  if (col) return row[col] ? 'keep' : 'hide';
  return COLUMNS.every(c => !row[c]) ? 'hide' : 'keep';
}
