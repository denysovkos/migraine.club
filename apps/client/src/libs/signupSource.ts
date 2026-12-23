/**
 * Where a new account came from: the UTM tags of the link that opened the site.
 *
 * The tags are held in this module only, never in cookies or browser storage
 * (that would need consent, § 25 TDDDG), so a full page load forgets them.
 * The sign-up form hands them to Clerk as metadata of the new user, which
 * survives the emailed code and the detour through Google, and the server
 * copies them once when it creates the account's record
 * (apps/server/internal/service/profile). No pixels, no ad identifiers.
 */
export type SignupSource = { source: string; medium?: string; campaign?: string };

let current: SignupSource | null = null;

/**
 * Short labels only. Anything else (an email address, a click id pasted into
 * a tag) is dropped, not trimmed. The server applies the same rule.
 */
function label(value: string | null): string | undefined {
  const v = value?.trim().toLowerCase();
  return v && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(v) ? v : undefined;
}

/** Reads the tags of the page's URL. Without a valid utm_source nothing is kept. */
export function captureSignupSource(search: string): void {
  const params = new URLSearchParams(search);
  const source = label(params.get('utm_source'));
  const medium = label(params.get('utm_medium'));
  const campaign = label(params.get('utm_campaign'));
  current = source ? { source, ...(medium && { medium }), ...(campaign && { campaign }) } : null;
}

/** For Clerk's `unsafeMetadata`; undefined when the link had no tags. */
export function signupMetadata(): { signup: SignupSource } | undefined {
  return current ? { signup: current } : undefined;
}
