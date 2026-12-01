/**
 * Who runs migraine.club. GDPR Art. 13(1)(a) requires the controller's
 * identity and contact details in the Privacy Policy, and German law (DDG § 5
 * or MStV § 18) a name and a postal address where the operator can be
 * reached. Names and addresses are not translated, so they live here rather
 * than in the locale files.
 *
 * TODO(owner): replace the two placeholders before publishing.
 */
export const OPERATOR = {
  name: '[OWNER FULL NAME]',
  address: ['[STREET AND NUMBER]', '[POSTCODE] [CITY]', 'Germany'],
  email: 'support@migraine.club',
} as const;

export const LEGAL_LINKS = {
  repository: 'https://github.com/denysovkos/migraine.club',
  license: 'https://github.com/denysovkos/migraine.club/blob/main/LICENSE',
  supervisoryAuthorities: 'https://www.edpb.europa.eu/about-edpb/about-edpb/members_en',
  reddit: 'https://www.reddit.com/r/MigraineClub/',
} as const;
