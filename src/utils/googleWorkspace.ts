import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import type { EmailSubscriber } from '../pages/JoinPage';

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/forms.body.readonly',
] as const;

// In-memory only — never persist Workspace access tokens to localStorage/sessionStorage.
let cachedAccessToken: string | null = null;
let isRequestingToken = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isRequestingToken) {
    cachedAccessToken = null;
  }
});

export function getWorkspaceAccessToken(): string | null {
  return cachedAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedAccessToken = null;
}

export async function connectGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent select_account',
  });

  isRequestingToken = true;
  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Could not obtain Google Workspace access permission.');
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isRequestingToken = false;
  }
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface SpreadsheetDetails {
  spreadsheetId: string;
  title: string;
  sheetTitles: string[];
  selectedSheetTitle: string;
  headers: string[];
  existingRowCount: number;
  existingEmails: Set<string>;
}

export interface GoogleFormDetails {
  formId: string;
  title: string;
  responderUri: string;
  linkedSheetId: string;
  questionTitles: string[];
}

export class WorkspaceAuthError extends Error {
  constructor(message = 'Your Google connection expired. Please reconnect Google Sheets.') {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function workspaceFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
  });

  if (response.status === 401) {
    cachedAccessToken = null;
    throw new WorkspaceAuthError();
  }

  return response;
}

export async function findContactListFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const sheetMime = 'application/vnd.google-apps.spreadsheet';
  const formMime = 'application/vnd.google-apps.form';

  const runSearch = async (queryStr: string): Promise<DriveFileSummary[]> => {
    const url = new URL('https://www.googleapis.com/drive/v3/files');
    url.searchParams.set('q', queryStr);
    url.searchParams.set('pageSize', '25');
    url.searchParams.set('orderBy', 'modifiedTime desc');
    url.searchParams.set('fields', 'files(id,name,mimeType,modifiedTime,webViewLink)');
    url.searchParams.set('supportsAllDrives', 'true');
    url.searchParams.set('includeItemsFromAllDrives', 'true');

    const res = await workspaceFetch(url.toString(), accessToken);
    if (!res.ok) {
      throw new Error(`Google Drive search failed (${res.status}).`);
    }
    const data = (await res.json()) as { files?: DriveFileSummary[] };
    return Array.isArray(data.files) ? data.files : [];
  };

  const baseFilter = `trashed = false and (mimeType = '${sheetMime}' or mimeType = '${formMime}')`;
  const exactMatches = await runSearch(`${baseFilter} and name contains 'Swing Haven Contact List'`);
  if (exactMatches.length > 0) return exactMatches;

  const clubMatches = await runSearch(`${baseFilter} and name contains 'Swing Haven'`);
  if (clubMatches.length > 0) return clubMatches;

  return runSearch(baseFilter);
}

export interface ColumnMapping {
  timestampCol: number;
  firstNameCol: number;
  lastNameCol: number;
  fullNameCol: number;
  emailCol: number;
  phoneCol: number;
}

export function detectColumnMapping(headers: string[]): ColumnMapping {
  const findCol = (patterns: RegExp[]): number =>
    headers.findIndex((h) => patterns.some((re) => re.test(h.trim())));

  const timestampCol = findCol([/timestamp/i, /date/i, /submitted/i, /created/i]);
  const firstNameCol = findCol([/first[\s_-]*name/i, /^first$/i]);
  const lastNameCol = findCol([/last[\s_-]*name/i, /^last$/i, /surname/i]);
  const fullNameCol =
    firstNameCol === -1 && lastNameCol === -1
      ? findCol([/full[\s_-]*name/i, /^name$/i, /your name/i])
      : -1;
  const emailCol = findCol([/e-?mail/i]);
  const phoneCol = findCol([/phone/i, /mobile/i, /cell/i, /tel/i, /text/i, /number/i]);

  return {
    timestampCol,
    firstNameCol,
    lastNameCol,
    fullNameCol,
    emailCol,
    phoneCol,
  };
}

function escapeSheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

export async function getSpreadsheetDetails(
  accessToken: string,
  spreadsheetId: string,
  preferredSheetTitle?: string
): Promise<SpreadsheetDetails> {
  const safeId = encodeURIComponent(spreadsheetId.trim());
  const metaRes = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}?fields=spreadsheetId,properties.title,sheets.properties(sheetId,title,index)`,
    accessToken
  );
  if (!metaRes.ok) {
    throw new Error(`Could not read Google Sheet details (${metaRes.status}).`);
  }
  const meta = (await metaRes.json()) as {
    spreadsheetId?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string; index?: number } }>;
  };

  const sheetTitles = (meta.sheets ?? [])
    .map((s) => s.properties?.title ?? '')
    .filter(Boolean);

  if (sheetTitles.length === 0) {
    throw new Error('This Google Sheet does not contain any tabs.');
  }

  const selectedSheetTitle =
    preferredSheetTitle && sheetTitles.includes(preferredSheetTitle)
      ? preferredSheetTitle
      : sheetTitles[0];

  const range = encodeURIComponent(`${escapeSheetName(selectedSheetTitle)}!A1:Z2000`);
  const valuesRes = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}`,
    accessToken
  );
  if (!valuesRes.ok) {
    throw new Error(`Could not read rows from "${selectedSheetTitle}" (${valuesRes.status}).`);
  }
  const valuesData = (await valuesRes.json()) as { values?: string[][] };
  const allRows = Array.isArray(valuesData.values) ? valuesData.values : [];
  const headers = allRows[0] ? allRows[0].map((v) => String(v ?? '').trim()) : [];
  const dataRows = allRows.slice(1);

  const mapping = detectColumnMapping(headers);
  const existingEmails = new Set<string>();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  for (const row of dataRows) {
    if (mapping.emailCol >= 0) {
      const candidate = String(row[mapping.emailCol] ?? '').trim().toLowerCase();
      if (candidate) existingEmails.add(candidate);
    } else {
      for (const cell of row) {
        const candidate = String(cell ?? '').trim().toLowerCase();
        if (emailRegex.test(candidate)) {
          existingEmails.add(candidate);
        }
      }
    }
  }

  return {
    spreadsheetId: meta.spreadsheetId || spreadsheetId,
    title: meta.properties?.title || 'Google Sheet',
    sheetTitles,
    selectedSheetTitle,
    headers,
    existingRowCount: dataRows.length,
    existingEmails,
  };
}

export async function getGoogleFormDetails(
  accessToken: string,
  formId: string
): Promise<GoogleFormDetails> {
  const safeFormId = encodeURIComponent(formId.trim());
  const res = await workspaceFetch(
    `https://forms.googleapis.com/v1/forms/${safeFormId}`,
    accessToken
  );
  if (!res.ok) {
    throw new Error(`Could not read Google Form details (${res.status}).`);
  }
  const data = (await res.json()) as {
    formId?: string;
    info?: { title?: string };
    responderUri?: string;
    linkedSheetId?: string;
    items?: Array<{ title?: string; questionItem?: unknown }>;
  };

  const questionTitles = (data.items ?? [])
    .filter((item) => Boolean(item.questionItem))
    .map((item) => String(item.title ?? '').trim())
    .filter(Boolean);

  return {
    formId: data.formId || formId,
    title: data.info?.title || 'Google Form',
    responderUri: data.responderUri || '',
    linkedSheetId: data.linkedSheetId || '',
    questionTitles,
  };
}

const DEFAULT_HEADERS = ['Timestamp', 'First Name', 'Last Name', 'Email', 'Phone'];

function formatSubscriberRow(sub: EmailSubscriber, headers: string[]): string[] {
  const effectiveHeaders = headers.length > 0 ? headers : DEFAULT_HEADERS;
  const mapping = detectColumnMapping(effectiveHeaders);
  const formattedDate = (() => {
    const parsed = new Date(sub.createdAt);
    return Number.isNaN(parsed.getTime()) ? sub.createdAt : parsed.toLocaleString('en-US');
  })();

  const hasAnyRecognized =
    mapping.timestampCol >= 0 ||
    mapping.firstNameCol >= 0 ||
    mapping.lastNameCol >= 0 ||
    mapping.fullNameCol >= 0 ||
    mapping.emailCol >= 0 ||
    mapping.phoneCol >= 0;

  if (!hasAnyRecognized) {
    return [formattedDate, sub.firstName, sub.lastName, sub.email, sub.phone];
  }

  const row = new Array<string>(effectiveHeaders.length).fill('');
  if (mapping.timestampCol >= 0) row[mapping.timestampCol] = formattedDate;
  if (mapping.firstNameCol >= 0) row[mapping.firstNameCol] = sub.firstName;
  if (mapping.lastNameCol >= 0) row[mapping.lastNameCol] = sub.lastName;
  if (mapping.fullNameCol >= 0) {
    row[mapping.fullNameCol] = `${sub.firstName} ${sub.lastName}`.trim();
  }
  if (mapping.emailCol >= 0) row[mapping.emailCol] = sub.email;
  if (mapping.phoneCol >= 0) row[mapping.phoneCol] = sub.phone;
  return row;
}

export async function appendSubscribersToSheet(
  accessToken: string,
  spreadsheet: SpreadsheetDetails,
  subscribersToAdd: EmailSubscriber[]
): Promise<{ appendedCount: number }> {
  if (subscribersToAdd.length === 0) {
    return { appendedCount: 0 };
  }

  const safeId = encodeURIComponent(spreadsheet.spreadsheetId.trim());
  const rows: string[][] = [];

  // If the sheet is completely empty, write clean column headers first.
  if (spreadsheet.headers.length === 0) {
    rows.push(DEFAULT_HEADERS);
  }

  for (const sub of subscribersToAdd) {
    rows.push(formatSubscriberRow(sub, spreadsheet.headers));
  }

  const range = encodeURIComponent(`${escapeSheetName(spreadsheet.selectedSheetTitle)}!A1`);
  const res = await workspaceFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${safeId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: rows }),
    }
  );

  if (!res.ok) {
    throw new Error(`Failed to append contacts to Google Sheet (${res.status}).`);
  }

  return { appendedCount: subscribersToAdd.length };
}

export interface ParsedPrefilledForm {
  formResponseUrl: string;
  embedUrl: string;
  entryIds: {
    firstName: string;
    lastName: string;
    fullName: string;
    email: string;
    phone: string;
  };
}

export function parseGoogleFormUrl(rawUrl: string): {
  isFormUrl: boolean;
  embedUrl: string;
  formResponseUrl: string;
  entryIds: ParsedPrefilledForm['entryIds'];
} | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' || parsed.hostname !== 'docs.google.com') {
    return null;
  }
  if (!parsed.pathname.startsWith('/forms/')) {
    return null;
  }

  const basePath = parsed.pathname.replace(/\/(viewform|formResponse)\/?$/i, '');
  const embedUrl = `https://docs.google.com${basePath}/viewform?embedded=true`;
  const formResponseUrl = `https://docs.google.com${basePath}/formResponse`;

  const entryIds = {
    firstName: '',
    lastName: '',
    fullName: '',
    email: '',
    phone: '',
  };

  parsed.searchParams.forEach((value, key) => {
    if (!/^entry\.\d+$/.test(key)) return;
    const normalized = value.trim().toLowerCase();
    if (!entryIds.firstName && /(first)/.test(normalized)) {
      entryIds.firstName = key;
    } else if (!entryIds.lastName && /(last|surname)/.test(normalized)) {
      entryIds.lastName = key;
    } else if (!entryIds.fullName && /(full|name)/.test(normalized)) {
      entryIds.fullName = key;
    } else if (!entryIds.email && /(email|@)/.test(normalized)) {
      entryIds.email = key;
    } else if (!entryIds.phone && /(phone|tel|555|mobile|cell)/.test(normalized)) {
      entryIds.phone = key;
    }
  });

  return {
    isFormUrl: true,
    embedUrl,
    formResponseUrl,
    entryIds,
  };
}

export function buildAppsScriptSnippet(spreadsheetId: string, sheetTab: string): string {
  const safeId = spreadsheetId.trim();
  const safeTab = sheetTab.trim() || 'Sheet1';
  return `function doPost(e) {
  var sheet = SpreadsheetApp.openById(${JSON.stringify(safeId)}).getSheetByName(${JSON.stringify(safeTab)});
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Tab not found' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var data = JSON.parse((e.postData && e.postData.contents) || '{}');
  var firstName = String(data.firstName || '').trim().slice(0, 80);
  var lastName = String(data.lastName || '').trim().slice(0, 80);
  var email = String(data.email || '').trim().slice(0, 160);
  var phone = String(data.phone || '').trim().slice(0, 40);
  if (!email) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Missing email' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var headers = sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] : [];
  if (headers.length === 0) {
    headers = ['Timestamp', 'First Name', 'Last Name', 'Email', 'Phone'];
    sheet.appendRow(headers);
  }
  var row = headers.map(function (h) {
    var k = String(h || '').toLowerCase();
    if (/timestamp|date|submitted|created/.test(k)) return new Date();
    if (/first/.test(k)) return firstName;
    if (/last|surname/.test(k)) return lastName;
    if (/name/.test(k)) return (firstName + ' ' + lastName).trim();
    if (/e-?mail/.test(k)) return email;
    if (/phone|mobile|cell|tel/.test(k)) return phone;
    return '';
  });
  sheet.appendRow(row);
  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
}
