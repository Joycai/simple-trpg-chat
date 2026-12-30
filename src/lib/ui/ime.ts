export interface ImeKeyEventLike {
  isComposing?: boolean;
  keyCode?: number;
  nativeEvent?: { isComposing?: boolean; keyCode?: number };
}

/**
 * Returns true while an IME composition session is active — including Safari's
 * confirming Enter keydown (WebKit bug 165004), where `isComposing` is already
 * false but `keyCode` is still 229.
 */
export function isImeComposing(event: ImeKeyEventLike): boolean {
  const native = event.nativeEvent ?? event;
  return Boolean(native.isComposing || native.keyCode === 229);
}
