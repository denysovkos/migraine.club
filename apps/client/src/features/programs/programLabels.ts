/** "sleep-regularity" -> "Sleep regularity", for an enrollment whose program is not in the list. */
export function humanizeProgramId(id: string) {
  const words = id.replaceAll(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
