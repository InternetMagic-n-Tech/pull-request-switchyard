import { describe, expect, it } from 'vitest';
import { BUILTIN_LAYER, inList } from '../lists';
import { categoryOf, decideMatrix, fullMatrix, isFull, statusColumn } from '../matrix';
import { showOnly, unticked } from '../testing';

const cat = (path: string) => categoryOf(id => inList([BUILTIN_LAYER], id, 'o/r', path));

describe('categoryOf', () => {
  it('gives each file to its most specific row', () => {
    expect(cat('src/a.ts')).toBe('language');
    expect(cat('src/a.test.ts')).toBe('tests');
    expect(cat('src/__tests__/__snapshots__/a.snap')).toBe('snapshots');
    expect(cat('db/migrations/001_init.sql')).toBe('migrations');
    expect(cat('package-lock.json')).toBe('generated');
    expect(cat('dist/app.js')).toBe('generated');
    expect(cat('docs/guide.md')).toBe('docs');
    expect(cat('README.md')).toBe('docs');
    expect(cat('assets/logo.svg')).toBe('images');
    expect(cat('fonts/a.woff2')).toBe('binary');
    expect(cat('config/app.yml')).toBe('text');
    expect(cat('weird.xyz')).toBe('other');
  });
});

describe('custom types', () => {
  const member = (paths: Record<string, boolean>) => (id: string) => !!paths[id];

  it('are checked before the built-in rows, in the order given', () => {
    const both = member({ 'custom:graphql': true, tests: true, language: true });
    expect(categoryOf(both, ['custom:graphql'])).toBe('custom:graphql');
    expect(categoryOf(both)).toBe('tests');
    expect(categoryOf(member({ 'custom:a': true, 'custom:b': true }), ['custom:a', 'custom:b'])).toBe('custom:a');
  });

  it('count as fully ticked when the matrix has no row for them yet', () => {
    const m = unticked(['tests', '*']);
    expect(decideMatrix(m, 'deleted', member({ 'custom:graphql': true }), ['custom:graphql'])).toBe('keep');
    m['custom:graphql'] = { new: true, edited: false, moved: true, deleted: true };
    expect(decideMatrix(m, 'modified', member({ 'custom:graphql': true }), ['custom:graphql'])).toBe('hide');
  });
});

describe('statusColumn', () => {
  it('folds both rename kinds into moved and leaves unknown out', () => {
    expect(['added', 'modified', 'renamed', 'renamed-modified', 'deleted', 'unknown'].map(s => statusColumn(s as never))).toEqual(['new', 'edited', 'moved', 'moved', 'deleted', null]);
  });
});

describe('decideMatrix', () => {
  const tests = (id: string) => id === 'tests';
  const code = (id: string) => id === 'language';

  it('uses the box for the file\'s row and status', () => {
    const m = showOnly(['tests'], ['deleted']);
    expect(decideMatrix(m, 'deleted', tests)).toBe('keep');
    expect(decideMatrix(m, 'modified', tests)).toBe('hide');
    expect(decideMatrix(m, 'deleted', code)).toBe('hide');
  });

  it('judges a file of unknown status by its row alone, hiding only when the whole row is off', () => {
    expect(decideMatrix(showOnly(['tests'], ['deleted']), 'unknown', tests)).toBe('keep');
    expect(decideMatrix(unticked(['tests', '*']), 'unknown', tests)).toBe('hide');
    expect(decideMatrix(unticked(['tests', 'new']), 'unknown', tests)).toBe('keep');
  });

  it('keeps everything when every box is ticked', () => {
    expect(isFull(fullMatrix())).toBe(true);
    expect(isFull(unticked(['other', 'moved']))).toBe(false);
    expect(decideMatrix(fullMatrix(), 'deleted', tests)).toBe('keep');
  });
});
