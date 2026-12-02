import { beforeEach, describe, expect, it } from 'vitest';
import { LocatorRegistry } from '../../selectors/registry';
import { HideController } from '../hide';
import { BUILTIN_LAYER } from '../lists';
import { FilterRunner } from '../runner';
import { digest, rowNew, preset } from '../testing';
import { readTreeEntries, statusFromIcon } from '../tree-status';

const ICON = {
  added: 'octicon octicon-file-added fgColor-success',
  deleted: 'octicon octicon-file-removed fgColor-danger',
  renamed: 'octicon octicon-file-moved fgColor-attention',
  modified: 'octicon octicon-file-diff fgColor-muted',
} as const;

const file = (n: number, path: string, icon: keyof typeof ICON) =>
  `<li role="treeitem" id="${path}"><div class="PRIVATE_TreeView-item-container"><div class="PRIVATE_TreeView-item-content"><div class="PRIVATE_TreeView-item-visual"><svg class="${ICON[icon]}"></svg></div><span><a href="#diff-${digest(n)}">${path.split('/').pop()}</a></span></div></div></li>`;
const folder = (path: string, children: string) =>
  `<li role="treeitem" id="${path}" aria-expanded="true"><div class="PRIVATE_TreeView-item-container"><div class="PRIVATE_TreeView-item-content"><div class="PRIVATE_TreeView-item-visual"><div class="PRIVATE_TreeView-directory-icon"><svg class="octicon octicon-file-directory-open-fill"></svg></div></div></div></div><ul role="group">${children}</ul></li>`;
const TREE = `<ul role="tree" aria-label="File Tree">${folder('src', file(1, 'src/new.ts', 'added') + file(2, 'src/gone.ts', 'deleted') + file(3, 'src/moved.ts', 'renamed') + file(4, 'src/edit.ts', 'modified'))}</ul>`;

const hidden = (path: string) => getComputedStyle(document.getElementById(path)!).display === 'none';
const setup = () => new FilterRunner({ reg: new LocatorRegistry(), getLayers: () => [BUILTIN_LAYER], repo: () => 'o/r', hide: new HideController() });

beforeEach(() => {
  document.body.innerHTML = '';
  document.head.querySelectorAll('style[data-sy-hide]').forEach(s => s.remove());
});

describe('statusFromIcon', () => {
  it('maps icon names, falling back to colours', () => {
    expect(statusFromIcon(ICON.added)).toBe('added');
    expect(statusFromIcon(ICON.deleted)).toBe('deleted');
    expect(statusFromIcon(ICON.renamed)).toBe('renamed');
    expect(statusFromIcon(ICON.modified)).toBe('modified');
    expect(statusFromIcon('octicon octicon-new-name fgColor-danger')).toBe('deleted');
    expect(statusFromIcon('octicon')).toBe('unknown');
  });
});

describe('readTreeEntries', () => {
  it('reads path, digest and status for files only', () => {
    document.body.innerHTML = TREE;
    expect(readTreeEntries(new LocatorRegistry())).toEqual([
      { path: 'src/new.ts', digest: digest(1), status: 'added' },
      { path: 'src/gone.ts', digest: digest(2), status: 'deleted' },
      { path: 'src/moved.ts', digest: digest(3), status: 'renamed' },
      { path: 'src/edit.ts', digest: digest(4), status: 'modified' },
    ]);
  });
});

describe('status filters with the file tree', () => {
  it('hide files whose diff is not drawn using the tree icons', () => {
    document.body.innerHTML = TREE + rowNew(1, 'src/new.ts', null) + rowNew(2, 'src/gone.ts', null) + rowNew(4, 'src/edit.ts', null);
    const runner = setup();
    runner.start(preset('only-new'));
    expect(hidden('src/gone.ts')).toBe(true);
    expect(hidden('src/moved.ts')).toBe(true);
    expect(hidden('src/edit.ts')).toBe(true);
    expect(hidden('src/new.ts')).toBe(false);
    expect(getComputedStyle(document.getElementById(`diff-${digest(2)}`)!).display).toBe('none');
    expect(runner.stats().undetermined).toBe(0);
  });

  it('covers files that have no row yet, so rows hide when GitHub draws them', () => {
    document.body.innerHTML = TREE;
    const runner = setup();
    runner.start(preset('only-deleted'));
    document.body.insertAdjacentHTML('beforeend', rowNew(1, 'src/new.ts', null));
    runner.refresh();
    expect(getComputedStyle(document.getElementById(`diff-${digest(1)}`)!).display).toBe('none');
  });

  it('prefers the hunk over the tree when both are known', () => {
    document.body.innerHTML = TREE + rowNew(4, 'src/edit.ts', '@@ -0,0 +1,3 @@');
    const runner = setup();
    runner.start(preset('only-new'));
    expect(runner.stats().byStatus.added).toBe(2);
  });
});
