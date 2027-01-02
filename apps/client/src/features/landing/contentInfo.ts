/**
 * The byline of the guides outside the blog. It must match the blog's
 * (apps/server/internal/service/blog/author.go); contentInfo.test.ts compares
 * the two.
 *
 * TODO(author): no author name is configured yet, so the project is credited.
 * To credit a person, set the name they agreed to publish and isPerson.
 * TODO(reviewer): set once a named person has checked the texts and agreed to
 * be named. Until then the byline has no reviewer.
 */
export const CONTENT_AUTHOR = {
  name: 'Migraine Club',
  isPerson: false as boolean,
  reviewer: '',
};

/** YYYY-MM-DD. `updated` is the day the text last changed in a way readers would notice. */
export const PAGE_DATES = {
  '/neurology-appointment-checklist': { published: '2027-01-02', updated: '2027-01-02' },
  '/migraine-diary-template': { published: '2027-01-02', updated: '2027-01-02' },
} as const;
