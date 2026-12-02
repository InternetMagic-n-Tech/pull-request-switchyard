import { useCallback, useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { storage } from '#imports';
import { Button } from '@/components/primitives/button';
import { accessOriginsFor, GITHUB_ACCESS_ORIGINS } from '@/engine/narrowing/background-fetch';

const LAST_ORG_KEY = 'local:lastAccessOrg';

async function activeOrg(): Promise<string> {
  const tabs = await browser.tabs.query({ url: 'https://github.com/*', active: true });
  const [tab] = tabs.length ? tabs : await browser.tabs.query({ url: 'https://github.com/*' });
  let found = '';
  try {
    found = tab?.url ? (new URL(tab.url).pathname.split('/')[1] ?? '') : '';
  } catch {
    found = '';
  }
  if (/^[\w.-]+$/.test(found)) {
    await storage.setItem(LAST_ORG_KEY, found);
    return found;
  }
  return (await storage.getItem<string>(LAST_ORG_KEY)) ?? '';
}

export function PermissionsPane() {
  const [org, setOrg] = useState('');
  const [granted, setGranted] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  const refresh = useCallback(async () => {
    const all = await browser.permissions.getAll();
    setGranted((all.origins ?? []).filter(o => o.startsWith('https://raw.githubusercontent.com/') || GITHUB_ACCESS_ORIGINS.includes(o)));
  }, []);

  useEffect(() => {
    void activeOrg().then(setOrg);
    void refresh();
  }, [refresh]);

  const origins = org ? accessOriginsFor(org) : [];
  const has = origins.length > 0 && origins.every(o => granted.includes(o));
  const valid = /^[\w.-]+$/.test(org);

  const request = async () => {
    const ok = await browser.permissions.request({ origins });
    setMsg(ok ? `Allowed: ${origins.join(', ')}` : 'Not allowed.');
    await refresh();
  };
  const revoke = async (o: string) => {
    await browser.permissions.remove({ origins: [o] });
    setMsg(`Revoked: ${o}`);
    await refresh();
  };

  return (
    <section className="space-y-2">
      <p className="text-muted-foreground">
        Optional. Lets the extension read files you list (for example Jest configs) and the PR's file list from GitHub
        using your GitHub session. Nothing is sent anywhere else, and nothing is requested until you click Allow.
      </p>
      <label className="block space-y-1" title="The GitHub organization (or user) whose repository files you want the extension to be able to read, for example acme.">
        <span className="font-medium">GitHub organization</span>
        <input
          className="h-8 w-full rounded-md border border-input bg-background px-2 font-mono text-[11px]"
          title="Filled in from the tab you are on. Change it to allow a different organization."
          value={org}
          onChange={e => setOrg(e.target.value.trim())}
        />
      </label>
      {!valid && <p className="text-[10px] text-muted-foreground">Enter a GitHub organization or user name to enable Allow.</p>}
      {valid && (
        <p className="break-all font-mono text-[10px] text-muted-foreground">
          {origins.join('  ')} {has ? '(allowed)' : '(not allowed)'}
        </p>
      )}
      <Button disabled={!valid || has} title="Chrome will ask you to confirm. It allows that organization's files on raw.githubusercontent.com, plus raw.github.com, *.github.com and patch-diff.githubusercontent.com, so the extension can read Jest configs and the PR's file list. Nothing is read until you ask or open a Files changed page." onClick={request}>
        Allow reading {valid ? org : '…'} files
      </Button>
      {granted.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">Allowed now</p>
          <ul className="space-y-1">
            {granted.map(o => (
              <li key={o} className="flex items-center justify-between gap-2">
                <span className="break-all font-mono text-[10px]">{o}</span>
                <Button size="sm" variant="ghost" title="Take this permission back. You can allow it again any time." onClick={() => revoke(o)}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {msg && <p>{msg}</p>}
    </section>
  );
}
