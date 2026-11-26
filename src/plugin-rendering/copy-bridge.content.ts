import { installClipboardHook } from '@/engine/copy-hook';

export default defineContentScript({
  matches: ['https://github.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main: installClipboardHook,
});
