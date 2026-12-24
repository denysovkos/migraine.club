/**
 * Who runs migraine.club, as shown in the Impressum, the Privacy Policy and
 * the Terms (DDG § 5, MStV § 18, GDPR Art. 13(1)(a)). The address is a rented
 * c/o address that accepts letters. This repository is public: never put the
 * operator's home address here.
 */
export const OPERATOR = {
  name: 'Kostiantyn Denysov',
  address: ['c/o Adressgeber', 'An der Alten Ziegelei 38', '48157 Münster'],
  country: 'Deutschland / Germany',
  email: 'support@migraine.club',
} as const;

export const LEGAL_LINKS = {
  repository: 'https://github.com/denysovkos/migraine.club',
  license: 'https://github.com/denysovkos/migraine.club/blob/main/LICENSE',
  supervisoryAuthorities: 'https://www.edpb.europa.eu/about-edpb/about-edpb/members_en',
  reddit: 'https://www.reddit.com/r/MigraineClub/',
} as const;
