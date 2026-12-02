import { describe, expect, it } from 'vitest';
import { handleFetchDiff, handleFetchFile, rawOriginFor } from '../background-fetch';

const msg = { repo: 'acme/widgets', ref: 'abc1234', path: 'package.json' };
const res = (status: number, body = '') => async () => ({ ok: status >= 200 && status < 300, status, text: async () => body });

describe('handleFetchFile', () => {
  it('refuses until the org permission is granted and never fetches', async () => {
    let fetched = false;
    const asked: string[] = [];
    const r = await handleFetchFile(msg, {
      hasPermission: async o => {
        asked.push(o);
        return false;
      },
      fetchFn: async () => {
        fetched = true;
        return { ok: true, status: 200, text: async () => '' };
      },
    });
    expect(r.reason).toBe('permission');
    expect(r.message).toMatch(/Access tab/);
    expect(fetched).toBe(false);
    expect(asked).toEqual(['https://raw.githubusercontent.com/acme/*']);
  });

  it('fetches the same-origin raw URL with credentials once allowed', async () => {
    let url = '';
    let init: RequestInit | undefined;
    const r = await handleFetchFile(msg, {
      hasPermission: async () => true,
      fetchFn: async (u, i) => {
        url = u;
        init = i;
        return { ok: true, status: 200, text: async () => '{"jest":{}}' };
      },
    });
    expect(r).toEqual({ ok: true, text: '{"jest":{}}' });
    expect(url).toBe('https://github.com/acme/widgets/raw/abc1234/package.json');
    expect(init?.credentials).toBe('include');
  });

  it('maps 404, other statuses and exceptions', async () => {
    const allow = { hasPermission: async () => true };
    expect((await handleFetchFile(msg, { ...allow, fetchFn: res(404) })).reason).toBe('not-found');
    expect((await handleFetchFile(msg, { ...allow, fetchFn: res(500) })).message).toBe('HTTP 500');
    expect((await handleFetchFile(msg, { ...allow, fetchFn: async () => { throw new Error('net'); } })).message).toBe('net');
  });

  it('rejects malformed requests before asking for anything', async () => {
    let asked = false;
    const deps = { hasPermission: async () => ((asked = true), true), fetchFn: res(200) };
    for (const bad of [{ ...msg, path: '../x' }, { ...msg, repo: 'a b/c' }, { ...msg, ref: '' }]) {
      expect((await handleFetchFile(bad, deps)).reason).toBe('error');
    }
    expect(asked).toBe(false);
  });

  it('scopes the permission to one org', () => {
    expect(rawOriginFor('acme')).toBe('https://raw.githubusercontent.com/acme/*');
  });
});

describe('handleFetchDiff', () => {
  const url = 'https://github.com/acme/widgets/compare/main...feature/a%231.diff';
  const allow = (granted: string[]) => async (o: string) => granted.includes(o);

  it('refuses until every Allow origin is granted and never fetches', async () => {
    let fetched = false;
    const r = await handleFetchDiff({ url }, { hasPermission: allow(['https://raw.github.com/*']), fetchFn: async () => ((fetched = true), { ok: true, status: 200, text: async () => '' }) });
    expect(r.reason).toBe('permission');
    expect(fetched).toBe(false);
  });

  it('fetches with credentials once allowed', async () => {
    let init: RequestInit | undefined;
    const r = await handleFetchDiff({ url }, { hasPermission: async () => true, fetchFn: async (_u, i) => ((init = i), { ok: true, status: 200, text: async () => 'diff --git a/x b/x' }) });
    expect(r).toEqual({ ok: true, text: 'diff --git a/x b/x' });
    expect(init?.credentials).toBe('include');
  });

  it('rejects anything that is not a github.com compare diff URL', async () => {
    for (const bad of ['https://evil.test/acme/w/compare/a...b.diff', 'https://github.com/acme/w/raw/a/b.diff', 'https://github.com/acme/w/compare/a...b', 'https://github.com/acme/w/compare/a...b.diff?x=1']) {
      const r = await handleFetchDiff({ url: bad }, { hasPermission: async () => true, fetchFn: async () => ({ ok: true, status: 200, text: async () => '' }) });
      expect(r.message).toBe('invalid request');
    }
  });

  it('reports HTTP errors', async () => {
    const r = await handleFetchDiff({ url }, { hasPermission: async () => true, fetchFn: res(406) });
    expect(r).toEqual({ ok: false, reason: 'error', message: 'HTTP 406' });
  });
});
