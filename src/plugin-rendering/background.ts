import { browser } from 'wxt/browser';
import { storage } from '#imports';
import type { BgMsg } from '@/engine/bridge/messages';
import type { DoctorReport } from '@/engine/health/checks';
import { handleFetchDiff, handleFetchFile } from '@/engine/narrowing/background-fetch';

const COLORS = { error: '#d1242f', warn: '#bf8700' } as const;

export default defineBackground(() => {
  const action = browser.action ?? (browser as unknown as { browserAction: typeof browser.action }).browserAction;

  const setBadge = async (tabId: number, level: DoctorReport['level']) => {
    await action.setBadgeText({ tabId, text: level === 'ok' ? '' : '!' });
    if (level !== 'ok') await action.setBadgeBackgroundColor({ tabId, color: COLORS[level] });
  };

  browser.runtime.onMessage.addListener((msg: BgMsg, sender, sendResponse) => {
    if (msg.type === 'doctor:report') {
      const tabId = sender.tab?.id;
      if (tabId != null) {
        void storage.setItem(`session:doctor:${tabId}`, msg.report);
        void setBadge(tabId, msg.report.level);
      }
      return false;
    }
    if (msg.type === 'relay') {
      browser.tabs.sendMessage(msg.tabId, msg.payload).then(sendResponse, e => sendResponse({ ok: false, message: String(e) }));
      return true;
    }
    if (msg.type === 'fetch-file') {
      void handleFetchFile(msg, {
        hasPermission: origin => browser.permissions.contains({ origins: [origin] }),
        fetchFn: (url, init) => fetch(url, init),
      }).then(sendResponse);
      return true;
    }
    if (msg.type === 'fetch-diff') {
      void handleFetchDiff(msg, {
        hasPermission: origin => browser.permissions.contains({ origins: [origin] }),
        fetchFn: (url, init) => fetch(url, init),
      }).then(sendResponse);
      return true;
    }
    return false;
  });

  const tellTabs = () => {
    void browser.tabs.query({ url: 'https://github.com/*' }).then(tabs => {
      for (const t of tabs) if (t.id != null) browser.tabs.sendMessage(t.id, { type: 'permissions:changed' }).catch(() => {});
    });
  };
  browser.permissions.onAdded?.addListener(tellTabs);

  browser.tabs.onRemoved.addListener(tabId => void storage.removeItem(`session:doctor:${tabId}`));
});
