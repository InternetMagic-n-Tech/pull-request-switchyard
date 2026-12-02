import { sleep } from '../dom';
import { waitForQuiet } from '../expand-all';
import type { LocatorRegistry } from '../selectors/registry';

export interface TreeToggleResult {
  clicks: number;
  rounds: number;
  capped: boolean;
}

function toggleFor(reg: LocatorRegistry, folder: Element): HTMLElement | null {
  const row = Array.from(folder.children).find(c => c.tagName === 'DIV') ?? folder;
  return (reg.first('tree.toggle', row, { track: false, deep: false }) as HTMLElement | null) ?? (row as HTMLElement);
}

async function toggleAll(reg: LocatorRegistry, want: 'false' | 'true', maxRounds: number, quietMs: number): Promise<TreeToggleResult> {
  const tree = reg.first('tree.root', document, { track: false, deep: false });
  let clicks = 0;
  if (!tree) return { clicks, rounds: 0, capped: false };
  for (let round = 0; round < maxRounds; round++) {
    const folders = Array.from(tree.querySelectorAll(`li[role="treeitem"][aria-expanded="${want}"]`));
    if (!folders.length) return { clicks, rounds: round, capped: false };
    for (const f of folders) {
      if (f.getAttribute('aria-expanded') !== want) continue;
      toggleFor(reg, f)?.click();
      clicks++;
      await sleep(20);
    }
    await waitForQuiet(quietMs, 3000);
  }
  return { clicks, rounds: maxRounds, capped: true };
}

export const expandTree = (reg: LocatorRegistry, maxRounds = 25, quietMs = 150) => toggleAll(reg, 'false', maxRounds, quietMs);

export const collapseTree = (reg: LocatorRegistry, maxRounds = 25, quietMs = 150) => toggleAll(reg, 'true', maxRounds, quietMs);
