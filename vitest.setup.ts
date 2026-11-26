// jsdom does not implement PointerEvent; MouseEvent carries every field the code under test reads.
if (typeof globalThis.PointerEvent === 'undefined') {
  globalThis.PointerEvent = class PointerEvent extends MouseEvent {} as typeof globalThis.PointerEvent;
}
