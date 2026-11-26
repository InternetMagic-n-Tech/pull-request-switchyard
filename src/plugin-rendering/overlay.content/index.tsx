import { browser } from 'wxt/browser';
import { createRoot, type Root } from 'react-dom/client';
import '@/tailwind.css';
import { createPageHandler } from '@/engine/bridge/handler';
import type { PageMsg } from '@/engine/bridge/messages';
import { reportDoctor } from '@/engine/health/report';
import { onNavigate } from '@/engine/narrowing/instance';
import { InspectSession } from '@/engine/picker/session';
import { registry } from '@/engine/instance';
import { isPrPath } from '@/engine/pull-request';
import { locatorOverrides } from '@/engine/storage';
import { Dock } from '@/components/Dock';

export default defineContentScript({
  matches: ['https://github.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    let ui: { remove(): void } | null = null;

    const handle = createPageHandler({
      reg: registry,
      session: new InspectSession(),
      persist: v => locatorOverrides.setValue(v),
      readBack: () => locatorOverrides.getValue(),
      doctor: reportDoctor,
    });
    const onMessage = (msg: PageMsg, _sender: unknown, sendResponse: (r: unknown) => void) => {
      void handle(msg).then(sendResponse);
      return true;
    };
    browser.runtime.onMessage.addListener(onMessage);
    ctx.onInvalidated(() => browser.runtime.onMessage.removeListener(onMessage));

    const sync = async (url: string | URL) => {
      const onPr = isPrPath(new URL(url).pathname);
      onNavigate(new URL(url).pathname);
      if (onPr && !ui) {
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
      } else if (!onPr && ui) {
        ui.remove();
        ui = null;
      }
      ctx.setTimeout(() => void reportDoctor(), 1500);
    };

    await sync(location.href);
    ctx.addEventListener(window, 'wxt:locationchange', e => void sync(e.newUrl));
  },
});
