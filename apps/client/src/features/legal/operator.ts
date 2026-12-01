/**
 * How to reach whoever runs migraine.club. The operator is a private person
 * and chose not to publish a name or postal address, so the legal pages give
 * only the support email.
 *
 * Known legal risk, accepted by the owner: GDPR Art. 13(1)(a) asks for the
 * controller's identity and contact details, and MStV § 18(1) for a name and
 * address on telemedia that are not purely personal or family. A lawyer
 * should confirm whether the email alone is enough.
 */
export const OPERATOR = {
  email: 'support@migraine.club',
} as const;

export const LEGAL_LINKS = {
  repository: 'https://github.com/denysovkos/migraine.club',
  license: 'https://github.com/denysovkos/migraine.club/blob/main/LICENSE',
  supervisoryAuthorities: 'https://www.edpb.europa.eu/about-edpb/about-edpb/members_en',
  reddit: 'https://www.reddit.com/r/MigraineClub/',
} as const;
