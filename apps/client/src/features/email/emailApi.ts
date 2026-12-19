/** The user's email settings, as GET /api/user/email returns them. */
export type EmailSettings = {
  address: string;
  /** Whether the server can send email at all. */
  configured: boolean;
  monthlySummary: boolean;
  /** null means the app language. */
  locale: string | null;
  showNumbers: boolean;
  /** Email stopped after a bounce or a complaint, until the user subscribes again. */
  suppressed: boolean;
  suppressedReason: string | null;
};

export type EmailSettingsInput = Pick<EmailSettings, 'monthlySummary' | 'locale' | 'showNumbers'>;

/** Thrown when subscribing needs health-data consent first. */
export class ConsentRequiredError extends Error {
  constructor() {
    super('Health data consent required');
    this.name = 'ConsentRequiredError';
  }
}

export async function fetchEmailSettings(): Promise<EmailSettings> {
  const res = await fetch('/api/user/email');
  if (!res.ok) {
    throw new Error('Failed to load email settings');
  }
  return await res.json() as EmailSettings;
}

export async function saveEmailSettings(input: EmailSettingsInput): Promise<EmailSettings> {
  const res = await fetch('/api/user/email', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (res.status === 403) {
    throw new ConsentRequiredError();
  }
  if (!res.ok) {
    throw new Error('Failed to save email settings');
  }
  return await res.json() as EmailSettings;
}

export type TestEmailResult = 'sent' | 'wait' | 'failed';

/** Sends last month's summary to the user now. */
export async function sendTestEmail(): Promise<TestEmailResult> {
  const res = await fetch('/api/user/email/test', { method: 'POST' });
  if (res.status === 202) {
    return 'sent';
  }
  return res.status === 429 ? 'wait' : 'failed';
}

export type UnsubscribeResult = 'done' | 'invalid' | 'failed';

/** The one-click unsubscribe, with the token from the email's link. */
export async function unsubscribe(token: string): Promise<UnsubscribeResult> {
  const res = await fetch('/api/email/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  if (res.ok) {
    return 'done';
  }
  return res.status === 400 ? 'invalid' : 'failed';
}
