/**
 * How to reach whoever runs migraine.club, as shown in the Impressum, the
 * Privacy Policy and the Terms. The operator is a private person who does not
 * publish their name. The address is a rented c/o address that accepts
 * letters; the number in it is needed for them to arrive. This repository is
 * public: never put the operator's name or home address here.
 */
export const OPERATOR = {
  project: 'Migraine Club',
  address: ['c/o Adressgeber #2514', 'An der Alten Ziegelei 38', '48157 Münster'],
  country: 'Deutschland / Germany',
  email: 'support@migraine.club',
} as const;

export const LEGAL_LINKS = {
  repository: 'https://github.com/denysovkos/migraine.club',
  license: 'https://github.com/denysovkos/migraine.club/blob/main/LICENSE',
  supervisoryAuthorities: 'https://www.edpb.europa.eu/about-edpb/about-edpb/members_en',
  reddit: 'https://www.reddit.com/r/MigraineClub/',
} as const;
