/** Whether the browser implements the Web Install API's `<install>` element. */
export function supportsInstallElement(win: object = window): boolean {
  return 'HTMLInstallElement' in win;
}
