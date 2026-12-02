import type { LocatorRegistry } from '../selectors/registry';
import type { FileStatus } from './files';

export interface TreeEntry {
  path: string;
  digest: string;
  status: FileStatus;
}

const BY_ICON: [RegExp, FileStatus][] = [
  [/\bocticon-file-added\b/, 'added'],
  [/\bocticon-file-removed\b/, 'deleted'],
  [/\bocticon-file-moved\b/, 'renamed'],
  [/\bocticon-file-diff\b/, 'modified'],
];
const BY_COLOR: [RegExp, FileStatus][] = [
  [/\bfgColor-success\b/, 'added'],
  [/\bfgColor-danger\b/, 'deleted'],
  [/\bfgColor-attention\b/, 'renamed'],
  [/\bfgColor-muted\b/, 'modified'],
];

export function statusFromIcon(cls: string): FileStatus {
  for (const [re, s] of [...BY_ICON, ...BY_COLOR]) if (re.test(cls)) return s;
  return 'unknown';
}

export function readTreeEntries(reg: LocatorRegistry, root: ParentNode = document): TreeEntry[] {
  const tree = reg.first('tree.root', root, { track: false, deep: false });
  if (!tree) return [];
  const out: TreeEntry[] = [];
  for (const li of reg.all('tree.item', tree, { track: false, deep: false })) {
    if (li.hasAttribute('aria-expanded') || !li.id) continue;
    const href = reg.first('tree.link', li, { track: false, deep: false })?.getAttribute('href') ?? '';
    const digest = href.replace(/^#diff-/, '');
    if (!/^[0-9a-f]{8,64}$/i.test(digest)) continue;
    const icon = reg.first('tree.status', li, { track: false, deep: false });
    out.push({ path: li.id, digest, status: icon ? statusFromIcon(icon.getAttribute('class') ?? '') : 'unknown' });
  }
  return out;
}
