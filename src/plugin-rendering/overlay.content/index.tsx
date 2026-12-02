import { browser } from 'wxt/browser';
import { createRoot, type Root } from 'react-dom/client';
import '@/tailwind.css';
import { createPageHandler } from '@/engine/bridge/handler';
import type { PageMsg } from '@/engine/bridge/messages';
import { reportDoctor } from '@/engine/health/report';
import { diffs, onNavigate } from '@/engine/narrowing/instance';
import { InspectSession } from '@/engine/picker/session';
import { registry } from '@/engine/instance';
import { isPrPath } from '@/engine/pull-request';
import { locatorOverrides } from '@/engine/storage';
import { Dock } from '@/components/Dock';

export default defineContentScript({
  matches: ['https://github.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    let ui: { remove(): void; shadowHost: Element } | null = null;

    const handle = createPageHandler({
      reg: registry,
      session: new InspectSession(),
      persist: v => locatorOverrides.setValue(v),
      readBack: () => locatorOverrides.getValue(),
      doctor: reportDoctor,
    });
    const onMessage = (msg: PageMsg, _sender: unknown, sendResponse: (r: unknown) => void) => {
      if (msg.type === 'permissions:changed') {
        diffs.retry();
        sendResponse({ ok: true });
        return false;
      }
      void handle(msg).then(sendResponse);
      return true;
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onMessage));

    let creating = false;
    const mount = async () => {
      if (creating) return;
      creating = true;
      try {
        const created = await createShadowRootUi<Root>(ctx, {
          name: 'sy-panel',
          position: 'inline',
          anchor: 'body',
          append: 'last',
          onMount: container => {
            const root = createRoot(container);
            root.render(<Dock />);
            return root;
          },
          onRemove: root => root?.unmount(),
        });
        created.mount();
        ui = created;
      } finally {
        creating = false;
      }
    };

    const hostLost = () => !!ui && !document.contains(ui.shadowHost);
    const sync = async (url: string | URL) => {
      const onPr = isPrPath(new URL(url).pathname);
      onNavigate(new URL(url).pathname);
      if (ui && (hostLost() || !onPr)) {
        ui.remove();
        ui = null;
      }
      if (onPr && !ui) await mount();
      ctx.setTimeout(() => {
        diffs.retry();
        void reportDoctor();
      }, 1500);
    };
    let pending: ReturnType<typeof setTimeout> | undefined;
    const seen = new PerformanceObserver(list => {
      if (!list.getEntries().some(e => 'initiatorType' in e && (e.initiatorType === 'fetch' || e.initiatorType === 'xmlhttprequest'))) return;
      clearTimeout(pending);
      pending = setTimeout(() => diffs.ensure(), 500);
    });
    seen.observe({ type: 'resource', buffered: true });
    ctx.onInvalidated(() => seen.disconnect());

    const restore = () => {
      if (hostLost()) void sync(location.href);
    };
    const hostWatch = new MutationObserver(restore);
    hostWatch.observe(document.documentElement, { childList: true });
    ctx.onInvalidated(() => hostWatch.disconnect());
    ctx.addEventListener(window, 'pageshow', restore);
    ctx.addEventListener(window, 'popstate', restore);

    await sync(location.href);
    diffs.ensure();
    ctx.addEventListener(window, 'wxt:locationchange', e => void sync(e.newUrl));
  },
});
