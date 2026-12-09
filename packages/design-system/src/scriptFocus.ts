let moving = false;
/** Focus moved by the code, not by the person (a dialog's initial focus, the focus it returns): a `Tooltip` does not open on it. */
export function focusByScript(el: HTMLElement | null | undefined) {
  moving = true;
  try {
    el?.focus();
  } finally {
    moving = false;
  }
}
export const isScriptFocus = () => moving;
