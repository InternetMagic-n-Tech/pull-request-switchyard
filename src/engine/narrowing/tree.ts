import type { LocatorRegistry } from '../selectors/registry';
import { decideMatrix, type Matrix } from './matrix';

export function computeTreeHidden(
  reg: LocatorRegistry,
  m: Matrix,
  inList: (listId: string, path: string) => boolean,
  known: Map<string, 'hide' | 'keep'>,
  root: ParentNode = document,
  custom: string[] = [],
): string[] {
  const tree = reg.first('tree.root', root, { track: false, deep: false });
  if (!tree) return [];
  const items = reg.all('tree.item', tree, { track: false, deep: false });
  const isFolder = (li: Element) => li.hasAttribute('aria-expanded');
  const hidden = new Set<string>();

  for (const li of items) {
    if (isFolder(li) || !li.id) continue;
    const verdict = known.get(li.id) ?? decideMatrix(m, 'unknown', listId => inList(listId, li.id), custom);
    if (verdict === 'hide') hidden.add(li.id);
  }
  for (const li of items) {
    if (!isFolder(li) || !li.id) continue;
    const files = Array.from(li.querySelectorAll('li[role="treeitem"]')).filter(x => !isFolder(x) && x.id);
    if (files.length && files.every(x => hidden.has(x.id))) hidden.add(li.id);
  }
  return Array.from(hidden);
}
