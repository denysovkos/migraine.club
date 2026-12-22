/** Saves a blob to the user's device under a file name. */
export function downloadBlob(args: { blob: Blob; filename: string }) {
  const href = URL.createObjectURL(args.blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = args.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}
