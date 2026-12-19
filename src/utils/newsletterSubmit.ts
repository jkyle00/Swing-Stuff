import type { EmailSubscriber } from '../pages/JoinPage';

export type NewsletterDestinationMode =
  | 'unconfigured'
  | 'apps_script'
  | 'google_form_post'
  | 'google_form_embed';

export interface NewsletterSettings {
  mode: NewsletterDestinationMode;
  title: string;
  sheetId: string;
  sheetTab: string;
  formId: string;
  destinationUrl: string;
  firstNameEntryId: string;
  lastNameEntryId: string;
  fullNameEntryId: string;
  emailEntryId: string;
  phoneEntryId: string;
}

export const SWING_HAVEN_GOOGLE_FORM_VIEW_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdIny3p87vWJijecWYWbn_La7xSk6AUXQ6SKlJBcgELORi44w/viewform';

export const SWING_HAVEN_GOOGLE_FORM_RESPONSE_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdIny3p87vWJijecWYWbn_La7xSk6AUXQ6SKlJBcgELORi44w/formResponse';

export const DEFAULT_NEWSLETTER_SETTINGS: NewsletterSettings = {
  mode: 'google_form_post',
  title: 'Swing Haven Contact List',
  sheetId: '',
  sheetTab: '',
  formId: '',
  destinationUrl: SWING_HAVEN_GOOGLE_FORM_RESPONSE_URL,
  firstNameEntryId: 'entry.2005620554',
  lastNameEntryId: 'entry.1133082800',
  fullNameEntryId: '',
  emailEntryId: 'entry.1805874647',
  phoneEntryId: '',
};

export const EMPTY_NEWSLETTER_SETTINGS: NewsletterSettings = DEFAULT_NEWSLETTER_SETTINGS;

export function isAllowedNewsletterUrl(raw: string, mode: NewsletterDestinationMode): boolean {
  if (mode === 'unconfigured') return raw === '';
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;

  if (mode === 'apps_script') {
    return (
      parsed.hostname === 'script.google.com' &&
      /^\/macros\/s\/[a-zA-Z0-9_-]+\/exec\/?$/.test(parsed.pathname)
    );
  }

  return (
    parsed.hostname === 'docs.google.com' &&
    parsed.pathname.startsWith('/forms/')
  );
}

export async function submitNewsletterToGoogle(
  settings: NewsletterSettings,
  entry: Omit<EmailSubscriber, 'id' | 'createdAt'>
): Promise<void> {
  const payload = {
    firstName: entry.firstName.trim().slice(0, 80),
    lastName: entry.lastName.trim().slice(0, 80),
    email: entry.email.trim().slice(0, 160),
    phone: entry.phone.trim().slice(0, 40),
  };

  if (settings.mode === 'apps_script') {
    if (!isAllowedNewsletterUrl(settings.destinationUrl, 'apps_script')) {
      throw new Error('Google Sheets sign-up endpoint is not configured properly.');
    }
    // Using text/plain avoids CORS preflight issues against Google Apps Script web apps.
    const res = await fetch(settings.destinationUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error('Could not reach the Swing Haven Contact List. Please try again.');
    }

    try {
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (data && data.ok === false) {
        throw new Error(data.error || 'Could not save your sign-up to the contact list.');
      }
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.toLowerCase().includes('json')) {
        throw err;
      }
      // If response isn't readable JSON after a 2xx status, treat the submission as delivered.
    }
    return;
  }

  if (settings.mode === 'google_form_post') {
    if (!isAllowedNewsletterUrl(settings.destinationUrl, 'google_form_post')) {
      throw new Error('Google Form endpoint is not configured properly.');
    }
    const formData = new URLSearchParams();
    if (settings.firstNameEntryId) formData.append(settings.firstNameEntryId, payload.firstName);
    if (settings.lastNameEntryId) formData.append(settings.lastNameEntryId, payload.lastName);
    if (settings.fullNameEntryId) {
      formData.append(settings.fullNameEntryId, `${payload.firstName} ${payload.lastName}`.trim());
    }
    if (settings.emailEntryId) formData.append(settings.emailEntryId, payload.email);
    if (settings.phoneEntryId) formData.append(settings.phoneEntryId, payload.phone);
    formData.append('fvv', '1');
    formData.append('pageHistory', '0');
    formData.append('submit', 'Submit');

    // Google Forms formResponse does not return CORS headers, so no-cors delivers the POST directly.
    await fetch(settings.destinationUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: formData.toString(),
    });
    return;
  }

  throw new Error('The email sign-up list is currently being connected to Google Sheets.');
}
