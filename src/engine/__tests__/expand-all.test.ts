import { beforeEach, describe, expect, it } from 'vitest';
import { LocatorRegistry } from '../selectors/registry';
import { clickAllLoadMore, loadAllDiffs } from '../expand-all';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('clickAllLoadMore', () => {
  it('clicks buttons until none remain, following newly added ones', async () => {
    document.body.innerHTML = '<button id="a">Load more…</button><button id="skip">Reply</button>';
    let loads = 0;
    const bind = (id: string, next?: string) =>
      document.getElementById(id)!.addEventListener('click', e => {
        loads++;
        (e.target as HTMLElement).remove();
        if (next) {
          document.body.insertAdjacentHTML('beforeend', `<button id="${next}">Load diff</button>`);
          bind(next);
        }
      });
    bind('a', 'b');
    const r = await clickAllLoadMore(new LocatorRegistry(), { quietMs: 20 });
    expect(loads).toBe(2);
    expect(r).toEqual({ clicks: 2, rounds: 2, capped: false });
    expect(document.getElementById('skip')).not.toBeNull();
  });

  it('ignores disabled and expanded toggles, and respects the per-button cap', async () => {
    document.body.innerHTML =
      '<button disabled>Load more</button><button aria-expanded="true">Show hidden</button><button id="s">Load more</button>';
    const r = await clickAllLoadMore(new LocatorRegistry(), { quietMs: 10, maxClicksPerButton: 3 });
    expect(r.clicks).toBe(3);
  });
});

describe('diff and review pagination buttons', () => {
  const diffSection = (id: string) =>
    `<div id="diff-${id}"><div class="border"><button data-telemetry-action="pull_requests.diff.load_more"><span>Load Diff</span></button></div></div>`;

  it('loadAllDiffs clicks only Load Diff buttons inside file sections', async () => {
    document.body.innerHTML =
      diffSection('a1') + diffSection('b2') + '<button id="other">Load more</button><div id="pullrequestreview-1"><button class="ajax-pagination-btn">Load more…</button></div>';
    const clicked: string[] = [];
    document.body.addEventListener('click', e => {
      const b = (e.target as HTMLElement).closest('button')!;
      clicked.push(b.id || b.className || b.getAttribute('data-telemetry-action')!);
      b.remove();
    });
    const r = await loadAllDiffs(new LocatorRegistry(), { quietMs: 10 });
    expect(r.clicks).toBe(2);
    expect(clicked).toEqual(['pull_requests.diff.load_more', 'pull_requests.diff.load_more']);
    expect(document.getElementById('other')).not.toBeNull();
  });

  it('clickAllLoadMore also clicks the pagination button under a review', async () => {
    document.body.innerHTML = '<div id="pullrequestreview-77"><form><div><button class="ajax-pagination-btn" type="button">Show older</button></div></form></div>';
    let clicks = 0;
    document.querySelector('button')!.addEventListener('click', e => {
      clicks++;
      (e.target as HTMLElement).remove();
    });
    await clickAllLoadMore(new LocatorRegistry(), { quietMs: 10 });
    expect(clicks).toBe(1);
  });
});
