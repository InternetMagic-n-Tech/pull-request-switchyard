import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocatorRegistry } from '../../selectors/registry';
import { compareDiffUrl, DiffPermissionError, DiffStatusSource, parseDiffStatuses } from '../diff-status';
import { HideController } from '../hide';
import { BUILTIN_LAYER } from '../lists';
import { FilterRunner } from '../runner';
import { digest, rowNew, preset } from '../testing';

const DIFF = `diff --git a/src/new.ts b/src/new.ts
new file mode 100644
index 0000000..1111111
--- /dev/null
+++ b/src/new.ts
@@ -0,0 +1,2 @@
+diff --git a/fake b/fake
+line
diff --git a/src/gone.ts b/src/gone.ts
deleted file mode 100644
index 2222222..0000000
--- a/src/gone.ts
+++ /dev/null
@@ -1,2 +0,0 @@
-a
-b
diff --git a/src/old name.ts b/src/moved dir/new name.ts
similarity index 100%
rename from src/old name.ts
rename to src/moved dir/new name.ts
diff --git a/src/a.ts b/src/b.ts
similarity index 80%
rename from src/a.ts
rename to src/b.ts
index 3333333..4444444 100644
--- a/src/a.ts
+++ b/src/b.ts
@@ -1 +1 @@
-x
+y
diff --git a/img/logo.png b/img/logo.png
index 5555555..6666666 100644
Binary files a/img/logo.png and b/img/logo.png differ
diff --git a/src/edit.ts b/src/edit.ts
index 7777777..8888888 100644
--- a/src/edit.ts
+++ b/src/edit.ts
@@ -1 +1 @@
-x
+y
`;

describe('parseDiffStatuses', () => {
  it('classifies files from header lines and ignores hunk bodies', () => {
    const m = parseDiffStatuses(DIFF);
    expect(Object.fromEntries(m)).toEqual({
      'src/new.ts': { status: 'added', binary: false },
      'src/gone.ts': { status: 'deleted', binary: false },
      'src/moved dir/new name.ts': { status: 'renamed', oldPath: 'src/old name.ts', binary: false },
      'src/b.ts': { status: 'renamed-modified', oldPath: 'src/a.ts', binary: false },
      'img/logo.png': { status: 'modified', binary: true },
      'src/edit.ts': { status: 'modified', binary: false },
    });
  });
});

describe('compareDiffUrl', () => {
  it('encodes characters that would break the URL and keeps slashes and fork syntax', () => {
    expect(compareDiffUrl('https://h.test', 'o/r', 'main', 'feature/a#1')).toBe('https://h.test/o/r/compare/main...feature/a%231.diff');
    expect(compareDiffUrl('https://h.test', 'o/r', 'main', 'fork:topic ?x')).toBe('https://h.test/o/r/compare/main...fork:topic%20%3Fx.diff');
  });
});

const HEADER = `<header><div class="x-PageHeader-Description-y"><a href="/o/r/tree/main">main</a><div><a href="/o/r/tree/feature/a#1">feature/a#1</a></div></div></header>`;

beforeEach(() => {
  document.body.innerHTML = '';
  document.head.querySelectorAll('style[data-sy-hide]').forEach(s => s.remove());
});

function source(fetchText: (u: string) => Promise<string>, onLoad = () => {}, pathname = '/o/r/pull/3/files') {
  return new DiffStatusSource({ reg: new LocatorRegistry(), fetchText, origin: () => 'https://h.test', pathname: () => pathname, repo: () => 'o/r', onLoad });
}

describe('DiffStatusSource', () => {
  it('requests the compare diff once, using the branch names in the header', async () => {
    document.body.innerHTML = HEADER;
    const fetchText = vi.fn().mockResolvedValue(DIFF);
    const onLoad = vi.fn();
    const s = source(fetchText, onLoad);
    s.ensure();
    s.ensure();
    expect(s.state()).toBe('loading');
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalled());
    expect(fetchText).toHaveBeenCalledTimes(1);
    expect(fetchText).toHaveBeenCalledWith('https://h.test/o/r/compare/main...feature/a%231.diff');
    expect(s.state()).toBe('ready');
    expect(s.get('src/gone.ts')?.status).toBe('deleted');
  });

  it('does nothing on a commit range view or without branch labels', () => {
    const fetchText = vi.fn();
    document.body.innerHTML = HEADER;
    source(fetchText, undefined, '/o/r/pull/3/changes/abc..def').ensure();
    document.body.innerHTML = '';
    source(fetchText).ensure();
    expect(fetchText).not.toHaveBeenCalled();
  });

  it('marks a failed or empty response as failed and does not retry', async () => {
    document.body.innerHTML = HEADER;
    const fetchText = vi.fn().mockResolvedValue('<html>nope</html>');
    const onLoad = vi.fn();
    const s = source(fetchText, onLoad);
    s.ensure();
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalled());
    s.ensure();
    expect(s.state()).toBe('failed');
    expect(fetchText).toHaveBeenCalledTimes(1);
  });
});

describe('DiffStatusSource without permission', () => {
  it('waits while blocked, makes no further requests on its own, and asks again only on retry()', async () => {
    document.body.innerHTML = HEADER;
    let allowed = false;
    const fetchText = vi.fn(async () => {
      if (!allowed) throw new DiffPermissionError();
      return DIFF;
    });
    const onLoad = vi.fn();
    const s = source(fetchText, onLoad);
    s.ensure();
    await vi.waitFor(() => expect(onLoad).toHaveBeenCalledTimes(1));
    expect(s.state()).toBe('blocked');
    s.ensure();
    s.ensure();
    await new Promise(r => setTimeout(r, 30));
    expect(fetchText).toHaveBeenCalledTimes(1);
    allowed = true;
    s.retry();
    await vi.waitFor(() => expect(s.state()).toBe('ready'));
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it('retry() asks again after a failure, but not after success', async () => {
    document.body.innerHTML = HEADER;
    const fetchText = vi.fn().mockRejectedValueOnce(new Error('HTTP 500')).mockResolvedValue(DIFF);
    const onLoad = vi.fn();
    const s = source(fetchText, onLoad);
    s.ensure();
    await vi.waitFor(() => expect(s.state()).toBe('failed'));
    s.ensure();
    expect(fetchText).toHaveBeenCalledTimes(1);
    s.retry();
    await vi.waitFor(() => expect(s.state()).toBe('ready'));
    s.retry();
    expect(fetchText).toHaveBeenCalledTimes(2);
  });

  it('ignores branch labels left over from a different repository', () => {
    document.body.innerHTML = HEADER.replace('/o/r/tree/main', '/other/repo/tree/main');
    const fetchText = vi.fn();
    source(fetchText).ensure();
    expect(fetchText).not.toHaveBeenCalled();
  });
});

describe('status filters with the compare diff', () => {
  it('hide rows whose diff is not drawn once the prefetched compare diff arrives', async () => {
    document.body.innerHTML = HEADER + rowNew(1, 'src/new.ts', null) + rowNew(2, 'src/gone.ts', null) + rowNew(3, 'src/edit.ts', null);
    const ref: { runner?: FilterRunner } = {};
    const diffs = source(() => Promise.resolve(DIFF), () => ref.runner?.refresh());
    const runner = new FilterRunner({ reg: new LocatorRegistry(), getLayers: () => [BUILTIN_LAYER], repo: () => 'o/r', hide: new HideController(), diffs });
    ref.runner = runner;
    diffs.ensure();
    runner.start(preset('only-new'));
    await vi.waitFor(() => expect(runner.stats().diffState).toBe('ready'));
    const shown = (n: number) => getComputedStyle(document.getElementById(`diff-${digest(n)}`)!).display !== 'none';
    expect([shown(1), shown(2), shown(3)]).toEqual([true, false, false]);
    expect(runner.stats().undetermined).toBe(0);
  });
});
