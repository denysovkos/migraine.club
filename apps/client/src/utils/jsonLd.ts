const LINE_SEPARATOR = String.fromCharCode(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCharCode(0x2029);

/**
 * JSON for an inline `<script type="application/ld+json">`. JSON.stringify
 * leaves `<` alone, so a value containing `</script>` (a translated string,
 * a post title) would end the script element early. Escaping `<`, `>`, `&`
 * and the two line separators keeps the JSON identical once parsed.
 */
export function jsonLdHtml(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll(LINE_SEPARATOR, '\\u2028')
    .replaceAll(PARAGRAPH_SEPARATOR, '\\u2029');
}
