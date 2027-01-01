/**
 * Who is behind Migraine Club, as shown in "Who runs Migraine Club" on the
 * home page. Every text that starts with "TODO" is a placeholder: the page
 * shows it in a dashed box so nobody mistakes it for a fact.
 *
 * Replace a placeholder with real, agreed content, or delete the entry (an
 * empty list hides its card). Never invent a person, a reviewer or a quote.
 *
 * Before a real name goes in here: the legal notice, the sign-up notice and
 * features/legal/operator.ts say that the operator does not publish their
 * name, and this repository is public. Those texts must change with it.
 */
export type TrustEntry = { name: string; detail: string };
export type TrustQuote = { quote: string; person: string };

export const isPlaceholder = (text: string) => text.startsWith('TODO');

export const TEAM: TrustEntry[] = [
  { name: 'TODO: founder name', detail: 'TODO: founder role and one line on why they built this' },
  { name: 'TODO: team member name', detail: 'TODO: team member role, or delete this entry' },
];

export const CLINICAL_REVIEWERS: TrustEntry[] = [
  { name: 'TODO: clinical reviewer name', detail: 'TODO: qualification, clinic, what they reviewed and when' },
];

export const COMPANY: TrustEntry[] = [
  { name: 'TODO: company name', detail: 'TODO: legal form and registration number, or delete this entry if there is no company' },
];

export const QUOTES: TrustQuote[] = [
  { quote: 'TODO: user quote 1, with written consent', person: 'TODO: name or initials as agreed' },
  { quote: 'TODO: user quote 2, with written consent', person: 'TODO: name or initials as agreed' },
  { quote: 'TODO: user quote 3, with written consent', person: 'TODO: name or initials as agreed' },
];
