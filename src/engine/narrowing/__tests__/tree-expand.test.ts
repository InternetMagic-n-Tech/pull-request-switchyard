import { beforeEach, describe, expect, it } from 'vitest';
import { LocatorRegistry } from '../../selectors/registry';
import { collapseTree, expandTree } from '../tree-expand';

const folder = (id: string, children = '') =>
  `<li role="treeitem" id="${id}" aria-expanded="false"><div><div class="PRIVATE_TreeView-item-toggle"></div><span>${id}</span></div>${children}</li>`;
const file = (id: string) => `<li role="treeitem" id="${id}"><div><span>${id}</span></div></li>`;

function mount() {
  document.body.innerHTML = `<ul role="tree" aria-label="File Tree">${folder('a')}${file('top.ts')}</ul>`;
  const kids: Record<string, string> = { a: folder('a/b'), 'a/b': file('a/b/c.ts') };
  const wire = (li: Element) => {
    li.querySelector('.PRIVATE_TreeView-item-toggle')!.addEventListener('click', () => {
      const open = li.getAttribute('aria-expanded') === 'true';
      li.setAttribute('aria-expanded', String(!open));
      li.querySelector(':scope > ul')?.remove();
      if (!open) {
        li.insertAdjacentHTML('beforeend', `<ul>${kids[li.id] ?? ''}</ul>`);
        li.querySelectorAll(':scope > ul > li[aria-expanded]').forEach(wire);
      }
    });
  };
  document.querySelectorAll('li[aria-expanded]').forEach(wire);
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('tree expand and collapse', () => {
  it('opens nested folders level by level', async () => {
    mount();
    const r = await expandTree(new LocatorRegistry(), 10, 10);
    expect(r).toMatchObject({ clicks: 2, capped: false });
    expect(document.getElementById('a/b/c.ts')).not.toBeNull();
  });

  it('closes open folders', async () => {
    mount();
    await expandTree(new LocatorRegistry(), 10, 10);
    const r = await collapseTree(new LocatorRegistry(), 10, 10);
    expect(r.capped).toBe(false);
    expect(document.querySelectorAll('li[aria-expanded="true"]')).toHaveLength(0);
    expect(document.getElementById('a/b/c.ts')).toBeNull();
  });

  it('does nothing without a tree', async () => {
    expect(await expandTree(new LocatorRegistry(), 3, 10)).toEqual({ clicks: 0, rounds: 0, capped: false });
  });
});
