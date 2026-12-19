import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  appendSubscribersToSheet,
  buildAppsScriptSnippet,
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  detectColumnMapping,
  findContactListFiles,
  getGoogleFormDetails,
  getSpreadsheetDetails,
  getWorkspaceAccessToken,
  parseGoogleFormUrl,
  WorkspaceAuthError,
  type DriveFileSummary,
  type GoogleFormDetails,
  type SpreadsheetDetails,
} from '../utils/googleWorkspace';
import {
  isAllowedNewsletterUrl,
  type NewsletterDestinationMode,
  type NewsletterSettings,
} from '../utils/newsletterSubmit';
import type { EmailSubscriber } from '../pages/JoinPage';
import { DecoDivider } from './DecoMotif';

interface GoogleSheetsNewsletterPanelProps {
  subscribers: EmailSubscriber[];
  newsletterSettings: NewsletterSettings;
  onSaveNewsletterSettings: (next: NewsletterSettings) => Promise<void>;
  onDeleteSubscribers: (ids: string[]) => Promise<void>;
}

const SHEET_MIME = 'application/vnd.google-apps.spreadsheet';
const FORM_MIME = 'application/vnd.google-apps.form';

function GoogleGIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="w-4 h-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function GoogleSheetsNewsletterPanel({
  subscribers,
  newsletterSettings,
  onSaveNewsletterSettings,
  onDeleteSubscribers,
}: GoogleSheetsNewsletterPanelProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [isConnecting, setIsConnecting] = useState(false);
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [driveFiles, setDriveFiles] = useState<DriveFileSummary[]>([]);
  const [selectedFileId, setSelectedFileId] = useState('');
  const [spreadsheet, setSpreadsheet] = useState<SpreadsheetDetails | null>(null);
  const [linkedForm, setLinkedForm] = useState<GoogleFormDetails | null>(null);
  const [workspaceError, setWorkspaceError] = useState('');
  const [workspaceStatus, setWorkspaceStatus] = useState('');

  // Migration / deletion confirmation dialogs
  const [showMigrateConfirm, setShowMigrateConfirm] = useState(false);
  const [isMigrating, setIsMigrating] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  // Public /join destination configuration
  const [configMode, setConfigMode] = useState<NewsletterDestinationMode>(
    newsletterSettings.mode === 'unconfigured' ? 'apps_script' : newsletterSettings.mode
  );
  const [destinationInput, setDestinationInput] = useState(newsletterSettings.destinationUrl);
  const [firstEntry, setFirstEntry] = useState(newsletterSettings.firstNameEntryId);
  const [lastEntry, setLastEntry] = useState(newsletterSettings.lastNameEntryId);
  const [fullEntry, setFullEntry] = useState(newsletterSettings.fullNameEntryId);
  const [emailEntry, setEmailEntry] = useState(newsletterSettings.emailEntryId);
  const [phoneEntry, setPhoneEntry] = useState(newsletterSettings.phoneEntryId);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState('');
  const [configErr, setConfigErr] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    if (newsletterSettings.mode !== 'unconfigured') {
      setConfigMode(newsletterSettings.mode);
    }
    setDestinationInput(newsletterSettings.destinationUrl);
    setFirstEntry(newsletterSettings.firstNameEntryId);
    setLastEntry(newsletterSettings.lastNameEntryId);
    setFullEntry(newsletterSettings.fullNameEntryId);
    setEmailEntry(newsletterSettings.emailEntryId);
    setPhoneEntry(newsletterSettings.phoneEntryId);
  }, [newsletterSettings]);

  const effectiveSheetId = spreadsheet?.spreadsheetId || newsletterSettings.sheetId;
  const effectiveSheetTab = spreadsheet?.selectedSheetTitle || newsletterSettings.sheetTab || 'Sheet1';

  const appsScriptSnippet = useMemo(() => {
    if (!effectiveSheetId) return '';
    return buildAppsScriptSnippet(effectiveSheetId, effectiveSheetTab);
  }, [effectiveSheetId, effectiveSheetTab]);

  const { pendingSubscribers, duplicateCount } = useMemo(() => {
    if (!spreadsheet) {
      return { pendingSubscribers: subscribers, duplicateCount: 0 };
    }
    const pending: EmailSubscriber[] = [];
    let dupes = 0;
    for (const sub of subscribers) {
      const normalized = sub.email.trim().toLowerCase();
      if (normalized && spreadsheet.existingEmails.has(normalized)) {
        dupes += 1;
      } else {
        pending.push(sub);
      }
    }
    return { pendingSubscribers: pending, duplicateCount: dupes };
  }, [subscribers, spreadsheet]);

  const detectedCols = useMemo(
    () => (spreadsheet ? detectColumnMapping(spreadsheet.headers) : null),
    [spreadsheet]
  );

  const loadSelectedFile = async (
    token: string,
    file: DriveFileSummary,
    preferredTab?: string
  ) => {
    setWorkspaceError('');
    setWorkspaceStatus('');
    setIsLoadingFiles(true);
    setLinkedForm(null);
    setSpreadsheet(null);

    try {
      if (file.mimeType === FORM_MIME) {
        const formInfo = await getGoogleFormDetails(token, file.id);
        setLinkedForm(formInfo);
        if (formInfo.responderUri && configMode !== 'apps_script') {
          setDestinationInput(formInfo.responderUri);
        }
        if (formInfo.linkedSheetId) {
          const sheetInfo = await getSpreadsheetDetails(token, formInfo.linkedSheetId, preferredTab);
          setSpreadsheet(sheetInfo);
        } else {
          setWorkspaceStatus(
            `Found Google Form "${formInfo.title}". Link a Google Sheet inside Google Forms Responses so existing Firebase contacts can be appended to it.`
          );
        }
      } else {
        const sheetInfo = await getSpreadsheetDetails(token, file.id, preferredTab);
        setSpreadsheet(sheetInfo);
      }
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setAccessToken(null);
        setWorkspaceError(err.message);
      } else {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Could not inspect the selected Google file.'
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const discoverFiles = async (token: string) => {
    setIsLoadingFiles(true);
    setWorkspaceError('');
    setWorkspaceStatus('');
    try {
      const files = await findContactListFiles(token);
      setDriveFiles(files);
      if (files.length === 0) {
        setWorkspaceStatus('No Google Sheets or Forms were found in this Google Drive account.');
        return;
      }

      const preferred =
        files.find(
          (f) =>
            f.name.trim().toLowerCase() === 'swing haven contact list' &&
            f.mimeType === SHEET_MIME
        ) ||
        files.find((f) => f.name.trim().toLowerCase() === 'swing haven contact list') ||
        files.find((f) => f.id === newsletterSettings.sheetId) ||
        files.find((f) => f.id === newsletterSettings.formId) ||
        files[0];

      setSelectedFileId(preferred.id);
      await loadSelectedFile(token, preferred, newsletterSettings.sheetTab || undefined);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setAccessToken(null);
        setWorkspaceError(err.message);
      } else {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Could not search Google Drive.'
        );
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    setWorkspaceError('');
    setWorkspaceStatus('');
    try {
      const { accessToken: freshToken } = await connectGoogleWorkspace();
      setAccessToken(freshToken);
      await discoverFiles(freshToken);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection cancelled.';
      if (!message.includes('popup-closed-by-user')) {
        setWorkspaceError(
          'Could not connect Google Drive, Sheets, and Forms. Please allow pop-ups and grant permission.'
        );
      }
    } finally {
      setIsConnecting(false);
    }
  };

  const handleFileChange = async (fileId: string) => {
    setSelectedFileId(fileId);
    if (!accessToken) return;
    const match = driveFiles.find((f) => f.id === fileId);
    if (match) {
      await loadSelectedFile(accessToken, match);
    }
  };

  const handleTabChange = async (nextTab: string) => {
    if (!accessToken || !spreadsheet) return;
    setIsLoadingFiles(true);
    setWorkspaceError('');
    try {
      const refreshed = await getSpreadsheetDetails(accessToken, spreadsheet.spreadsheetId, nextTab);
      setSpreadsheet(refreshed);
    } catch (err) {
      if (err instanceof WorkspaceAuthError) {
        setAccessToken(null);
        setWorkspaceError(err.message);
      } else {
        setWorkspaceError(err instanceof Error ? err.message : 'Could not load that tab.');
      }
    } finally {
      setIsLoadingFiles(false);
    }
  };

  const handleConfirmMigrate = async () => {
    if (!accessToken || !spreadsheet || pendingSubscribers.length === 0) {
      setShowMigrateConfirm(false);
      return;
    }

    setIsMigrating(true);
    setWorkspaceError('');
    setWorkspaceStatus('');
    try {
      const { appendedCount } = await appendSubscribersToSheet(
        accessToken,
        spreadsheet,
        pendingSubscribers
      );
      const refreshed = await getSpreadsheetDetails(
        accessToken,
        spreadsheet.spreadsheetId,
        spreadsheet.selectedSheetTitle
      );
      setSpreadsheet(refreshed);
      setShowMigrateConfirm(false);
      setWorkspaceStatus(
        `Added ${appendedCount} contact${appendedCount === 1 ? '' : 's'} to "${spreadsheet.title}" (${spreadsheet.selectedSheetTitle}).`
      );
    } catch (err) {
      setShowMigrateConfirm(false);
      if (err instanceof WorkspaceAuthError) {
        setAccessToken(null);
        setWorkspaceError(err.message);
      } else {
        setWorkspaceError(
          err instanceof Error ? err.message : 'Failed to move contacts to Google Sheets.'
        );
      }
    } finally {
      setIsMigrating(false);
    }
  };

  const handleConfirmClearFirebase = async () => {
    if (subscribers.length === 0) {
      setShowClearConfirm(false);
      return;
    }
    setIsClearing(true);
    setWorkspaceError('');
    setWorkspaceStatus('');
    try {
      await onDeleteSubscribers(subscribers.map((s) => s.id));
      setShowClearConfirm(false);
      setWorkspaceStatus('Cleared the migrated legacy sign-ups from Firebase.');
    } catch (err) {
      setShowClearConfirm(false);
      setWorkspaceError(
        err instanceof Error ? err.message : 'Could not clear Firebase sign-ups.'
      );
    } finally {
      setIsClearing(false);
    }
  };

  const handleCopyScript = async () => {
    if (!appsScriptSnippet) return;
    try {
      await navigator.clipboard.writeText(appsScriptSnippet);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      setWorkspaceError('Could not copy automatically. Please select and copy the script text.');
    }
  };

  const handleParseFormLink = () => {
    setConfigErr('');
    setConfigMsg('');
    const parsed = parseGoogleFormUrl(destinationInput);
    if (!parsed) {
      setConfigErr('Paste a valid https://docs.google.com/forms/... link first.');
      return;
    }
    if (configMode === 'google_form_embed') {
      setDestinationInput(parsed.embedUrl);
      setConfigMsg('Formatted as an embeddable Google Form link.');
    } else {
      setDestinationInput(parsed.formResponseUrl);
      if (parsed.entryIds.firstName) setFirstEntry(parsed.entryIds.firstName);
      if (parsed.entryIds.lastName) setLastEntry(parsed.entryIds.lastName);
      if (parsed.entryIds.fullName) setFullEntry(parsed.entryIds.fullName);
      if (parsed.entryIds.email) setEmailEntry(parsed.entryIds.email);
      if (parsed.entryIds.phone) setPhoneEntry(parsed.entryIds.phone);
      const foundAny = Object.values(parsed.entryIds).some(Boolean);
      setConfigMsg(
        foundAny
          ? 'Detected Google Form field IDs from your pre-filled link!'
          : 'Converted to formResponse URL. To auto-fill field IDs, paste a pre-filled Google Form link containing "First", "Last", "Email", and "Phone".'
      );
    }
  };

  const handleSavePublicDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    setConfigErr('');
    setConfigMsg('');

    let finalUrl = destinationInput.trim();
    let nextFirst = firstEntry.trim();
    let nextLast = lastEntry.trim();
    let nextFull = fullEntry.trim();
    let nextEmail = emailEntry.trim();
    let nextPhone = phoneEntry.trim();

    if (configMode === 'google_form_embed' && finalUrl) {
      const parsed = parseGoogleFormUrl(finalUrl);
      if (parsed) finalUrl = parsed.embedUrl;
    } else if (configMode === 'google_form_post' && finalUrl) {
      const parsed = parseGoogleFormUrl(finalUrl);
      if (parsed) {
        finalUrl = parsed.formResponseUrl;
        if (!nextFirst && parsed.entryIds.firstName) nextFirst = parsed.entryIds.firstName;
        if (!nextLast && parsed.entryIds.lastName) nextLast = parsed.entryIds.lastName;
        if (!nextFull && parsed.entryIds.fullName) nextFull = parsed.entryIds.fullName;
        if (!nextEmail && parsed.entryIds.email) nextEmail = parsed.entryIds.email;
        if (!nextPhone && parsed.entryIds.phone) nextPhone = parsed.entryIds.phone;
      }
    }

    if (!finalUrl) {
      setConfigErr('Please paste your Google Sheets Web App URL or Google Form URL.');
      return;
    }

    if (!isAllowedNewsletterUrl(finalUrl, configMode)) {
      setConfigErr(
        configMode === 'apps_script'
          ? 'Must be a valid Google Apps Script Web App URL starting with https://script.google.com/macros/s/.../exec.'
          : 'Must be a valid Google Form URL starting with https://docs.google.com/forms/.'
      );
      return;
    }

    if (configMode === 'google_form_post' && !nextEmail) {
      setConfigErr(
        'Enter the Email entry ID (or paste a pre-filled Google Form link) so emails get recorded.'
      );
      return;
    }

    setIsSavingConfig(true);
    try {
      await onSaveNewsletterSettings({
        mode: configMode,
        title: spreadsheet?.title || linkedForm?.title || 'Swing Haven Contact List',
        sheetId: effectiveSheetId,
        sheetTab: spreadsheet?.selectedSheetTitle || newsletterSettings.sheetTab,
        formId: linkedForm?.formId || newsletterSettings.formId,
        destinationUrl: finalUrl,
        firstNameEntryId: configMode === 'google_form_post' ? nextFirst : '',
        lastNameEntryId: configMode === 'google_form_post' ? nextLast : '',
        fullNameEntryId: configMode === 'google_form_post' ? nextFull : '',
        emailEntryId: configMode === 'google_form_post' ? nextEmail : '',
        phoneEntryId: configMode === 'google_form_post' ? nextPhone : '',
      });
      setConfigMsg('Saved! Public newsletter sign-ups now go directly to Google.');
    } catch (err) {
      setConfigErr(
        err instanceof Error ? err.message : 'Could not save newsletter settings.'
      );
    } finally {
      setIsSavingConfig(false);
    }
  };

  const liveConfigured =
    newsletterSettings.mode !== 'unconfigured' && Boolean(newsletterSettings.destinationUrl);

  return (
    <div className="deco-frame bg-[#15120D] p-7 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold deco-gold-text flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#D4AF37]" aria-hidden="true" />
            Swing Haven Contact List (Google Sheets)
          </h2>
          <DecoDivider />
        </div>
        <span
          className={`text-[11px] uppercase tracking-[0.12em] font-semibold ${
            liveConfigured ? 'text-[#A8E6C3]' : 'text-[#F3DE9D]'
          }`}
        >
          {liveConfigured ? 'Live on /join' : 'Setup needed'}
        </span>
      </div>

      <p className="text-xs sm:text-sm text-[#C8BCA2] leading-relaxed">
        The old Firebase email list funnel is turned off. Connect your Google account below to find{' '}
        <span className="text-[#F5EEDB] font-medium">Swing Haven Contact List</span>, move any
        existing Firebase sign-ups into it, and connect the public{' '}
        <span className="text-[#F5EEDB]">/join</span> page directly to Google.
      </p>

      {/* Step 1: Connect Google Drive, Sheets & Forms + Migrate existing Firebase contacts */}
      <div className="border border-[#D4AF37]/25 bg-[#0B0A08] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D]">
              1. Connect &amp; move existing Firebase sign-ups ({subscribers.length})
            </p>
            <p className="text-xs text-[#C8BCA2] mt-0.5">
              Reads your Drive to locate Swing Haven Contact List and checks for duplicates before
              adding rows.
            </p>
          </div>

          {!accessToken ? (
            <button
              type="button"
              onClick={handleConnect}
              disabled={isConnecting}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-2 text-xs font-medium bg-white text-[#1f1f1f] border border-[#dadce0] hover:bg-[#f8f9fa] transition-colors cursor-pointer disabled:opacity-60 shadow-sm"
            >
              {isConnecting ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#4285F4]" aria-hidden="true" />
              ) : (
                <GoogleGIcon />
              )}
              <span>{isConnecting ? 'Connecting...' : 'Sign in with Google'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void discoverFiles(accessToken)}
                disabled={isLoadingFiles}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] bg-[#15120D] text-[#F3DE9D] border border-[#D4AF37]/40 hover:border-[#F5E1A4] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isLoadingFiles ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => {
                  clearWorkspaceAccessToken();
                  setAccessToken(null);
                  setDriveFiles([]);
                  setSpreadsheet(null);
                  setLinkedForm(null);
                }}
                className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#C8BCA2] border border-[#D4AF37]/25 hover:text-[#F5EEDB] cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          )}
        </div>

        {isLoadingFiles && (
          <div className="flex items-center gap-2 text-xs text-[#F3DE9D] py-2">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            Reading Google Drive and spreadsheet details...
          </div>
        )}

        {driveFiles.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label
                htmlFor="drive-file-picker"
                className="block text-[11px] uppercase tracking-[0.12em] text-[#C8BCA2] mb-1"
              >
                Google Sheet or Form
              </label>
              <select
                id="drive-file-picker"
                value={selectedFileId}
                onChange={(e) => void handleFileChange(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#15120D] border border-[#D4AF37]/35 text-[#F5EEDB]"
              >
                {driveFiles.map((file) => (
                  <option key={file.id} value={file.id}>
                    {file.name} ({file.mimeType === FORM_MIME ? 'Google Form' : 'Google Sheet'})
                  </option>
                ))}
              </select>
            </div>

            {spreadsheet && spreadsheet.sheetTitles.length > 0 && (
              <div>
                <label
                  htmlFor="sheet-tab-picker"
                  className="block text-[11px] uppercase tracking-[0.12em] text-[#C8BCA2] mb-1"
                >
                  Sheet tab
                </label>
                <select
                  id="sheet-tab-picker"
                  value={spreadsheet.selectedSheetTitle}
                  onChange={(e) => void handleTabChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#15120D] border border-[#D4AF37]/35 text-[#F5EEDB]"
                >
                  {spreadsheet.sheetTitles.map((tab) => (
                    <option key={tab} value={tab}>
                      {tab}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {linkedForm && (
          <div className="text-xs text-[#C8BCA2] border-l-2 border-[#D4AF37]/60 pl-3 py-1 space-y-1">
            <p className="text-[#F5EEDB] font-medium">
              Google Form found: {linkedForm.title}
            </p>
            {linkedForm.questionTitles.length > 0 && (
              <p>Questions: {linkedForm.questionTitles.join(' · ')}</p>
            )}
            {linkedForm.responderUri && (
              <a
                href={linkedForm.responderUri}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#D4AF37] hover:text-[#FAF0CA] underline underline-offset-4"
              >
                Open Google Form <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}

        {spreadsheet && (
          <div className="border-t border-[#D4AF37]/20 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-[#15120D] border border-[#D4AF37]/20 p-3">
                <p className="text-[#C8BCA2]">Existing rows in tab</p>
                <p className="font-display text-xl text-[#F3DE9D] tabular-nums">
                  {spreadsheet.existingRowCount}
                </p>
              </div>
              <div className="bg-[#15120D] border border-[#D4AF37]/20 p-3">
                <p className="text-[#C8BCA2]">Firebase contacts to move</p>
                <p className="font-display text-xl text-[#F3DE9D] tabular-nums">
                  {pendingSubscribers.length}
                </p>
              </div>
              <div className="bg-[#15120D] border border-[#D4AF37]/20 p-3">
                <p className="text-[#C8BCA2]">Already in Sheet (skipped)</p>
                <p className="font-display text-xl text-[#A8E6C3] tabular-nums">
                  {duplicateCount}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-[#C8BCA2]">
              Columns found:{' '}
              <span className="text-[#F5EEDB]">
                {spreadsheet.headers.length > 0
                  ? spreadsheet.headers.join(', ')
                  : 'Empty sheet (will add Timestamp, First Name, Last Name, Email, Phone)'}
              </span>
              {detectedCols && spreadsheet.headers.length > 0 && detectedCols.emailCol === -1 && (
                <span className="text-[#F5A8A3] block mt-1">
                  Note: no column header containing &ldquo;Email&rdquo; was detected—double check
                  the tab before moving contacts.
                </span>
              )}
            </p>

            <div className="flex flex-wrap items-center gap-3">
              {pendingSubscribers.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowMigrateConfirm(true)}
                  disabled={isMigrating}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-50"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  Move {pendingSubscribers.length} contact
                  {pendingSubscribers.length === 1 ? '' : 's'} to Sheet
                </button>
              ) : subscribers.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-[#A8E6C3]">
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  All {subscribers.length} Firebase contact
                  {subscribers.length === 1 ? ' is' : 's are'} already in your Sheet!
                </span>
              ) : (
                <span className="text-xs text-[#C8BCA2]">
                  No legacy Firebase contacts are waiting to be moved.
                </span>
              )}

              {subscribers.length > 0 && pendingSubscribers.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowClearConfirm(true)}
                  disabled={isClearing}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#F5A8A3] border border-[#F5A8A3]/40 hover:border-[#F5A8A3] cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Clear Firebase list
                </button>
              )}
            </div>
          </div>
        )}

        {workspaceStatus && (
          <p className="text-xs text-[#A8E6C3]" role="status">
            {workspaceStatus}
          </p>
        )}
        {workspaceError && (
          <p className="text-xs text-[#F5A8A3]" role="alert">
            {workspaceError}
          </p>
        )}
      </div>

      {/* Step 2: Public /join form destination (so unauthenticated visitors write straight to Google) */}
      <form
        onSubmit={handleSavePublicDestination}
        className="border border-[#D4AF37]/25 bg-[#0B0A08] p-5 space-y-4"
      >
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D]">
            2. Route public /join sign-ups directly to Google
          </p>
          <p className="text-xs text-[#C8BCA2] mt-0.5">
            Visitors on swinghavendanceclub.com aren&apos;t signed in to your Google account, so
            pick how the public Join page sends each new sign-up into Swing Haven Contact List.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'apps_script', label: 'Google Sheet (Apps Script)' },
              { id: 'google_form_embed', label: 'Google Form (Embedded)' },
              { id: 'google_form_post', label: 'Google Form (Custom UI)' },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              onClick={() => {
                setConfigMode(option.id);
                setConfigErr('');
                setConfigMsg('');
              }}
              className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] border cursor-pointer transition-colors ${
                configMode === option.id
                  ? 'deco-gold-gradient border-[#F5E1A4]/70'
                  : 'bg-[#15120D] text-[#C8BCA2] border-[#D4AF37]/30 hover:text-[#F5EEDB]'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {configMode === 'apps_script' && (
          <div className="space-y-3 text-xs text-[#C8BCA2]">
            {appsScriptSnippet ? (
              <>
                <p>
                  In your <span className="text-[#F5EEDB]">{spreadsheet?.title || 'Swing Haven Contact List'}</span>{' '}
                  Sheet, open <span className="text-[#F5EEDB]">Extensions → Apps Script</span>,
                  replace the code with this snippet, click{' '}
                  <span className="text-[#F5EEDB]">Deploy → New deployment → Web app</span> (Execute
                  as: Me, Who has access: Anyone), and paste the <span className="text-[#F5EEDB]">/exec</span> URL below:
                </p>
                <div className="relative">
                  <pre className="p-3 pr-20 text-[11px] leading-relaxed bg-[#15120D] border border-[#D4AF37]/25 text-[#F5EEDB] overflow-x-auto max-h-48">
                    {appsScriptSnippet}
                  </pre>
                  <button
                    type="button"
                    onClick={() => void handleCopyScript()}
                    className="absolute top-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/40 hover:border-[#F5E1A4] cursor-pointer"
                  >
                    {copiedScript ? (
                      <>
                        <Check className="w-3 h-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
              </>
            ) : (
              <p>
                Connect your Google account above first to generate the exact Apps Script snippet
                for your spreadsheet, or paste an existing Google Apps Script Web App URL below.
              </p>
            )}
          </div>
        )}

        {(configMode === 'google_form_embed' || configMode === 'google_form_post') && (
          <p className="text-xs text-[#C8BCA2]">
            {configMode === 'google_form_embed'
              ? 'Paste your Google Form share link (docs.google.com/forms/...) to display it right inside the Join page.'
              : 'In Google Forms, choose "Get pre-filled link", type First, Last, email@example.com, and 5551234567 into the fields, copy that link, paste it below, and click Detect fields.'}
          </p>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={destinationInput}
            onChange={(e) => setDestinationInput(e.target.value)}
            placeholder={
              configMode === 'apps_script'
                ? 'https://script.google.com/macros/s/.../exec'
                : 'https://docs.google.com/forms/d/e/.../viewform'
            }
            className="flex-1 px-3.5 py-2 text-xs sm:text-sm bg-[#15120D] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
          />
          {configMode !== 'apps_script' && (
            <button
              type="button"
              onClick={handleParseFormLink}
              className="px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#15120D] text-[#F3DE9D] border border-[#D4AF37]/50 hover:border-[#F5E1A4] cursor-pointer whitespace-nowrap"
            >
              Detect fields
            </button>
          )}
          <button
            type="submit"
            disabled={isSavingConfig}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            {isSavingConfig && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            {isSavingConfig ? 'Saving...' : 'Save live link'}
          </button>
        </div>

        {configMode === 'google_form_post' && (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
            {[
              { label: 'First name ID', val: firstEntry, set: setFirstEntry },
              { label: 'Last name ID', val: lastEntry, set: setLastEntry },
              { label: 'Full name ID', val: fullEntry, set: setFullEntry },
              { label: 'Email ID *', val: emailEntry, set: setEmailEntry },
              { label: 'Phone ID', val: phoneEntry, set: setPhoneEntry },
            ].map((field) => (
              <div key={field.label}>
                <label className="block text-[10px] uppercase tracking-[0.1em] text-[#C8BCA2] mb-1">
                  {field.label}
                </label>
                <input
                  type="text"
                  value={field.val}
                  onChange={(e) => field.set(e.target.value)}
                  placeholder="entry.12345"
                  className="w-full px-2.5 py-1.5 text-[11px] bg-[#15120D] border border-[#D4AF37]/30 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
            ))}
          </div>
        )}

        {configMsg && (
          <p className="text-xs text-[#A8E6C3]" role="status">
            {configMsg}
          </p>
        )}
        {configErr && (
          <p className="text-xs text-[#F5A8A3]" role="alert">
            {configErr}
          </p>
        )}
      </form>

      {/* Confirmation Modal: Append Firebase contacts to Google Sheet */}
      {showMigrateConfirm && spreadsheet && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="migrate-confirm-title"
        >
          <div className="w-full max-w-md deco-frame bg-[#15120D] p-7 space-y-5">
            <div className="space-y-2">
              <h3
                id="migrate-confirm-title"
                className="font-display text-2xl font-semibold deco-gold-text"
              >
                Add contacts to Google Sheet?
              </h3>
              <p className="text-xs sm:text-sm text-[#C8BCA2] leading-relaxed">
                This will append{' '}
                <span className="text-[#F5EEDB] font-semibold">
                  {pendingSubscribers.length} contact
                  {pendingSubscribers.length === 1 ? '' : 's'}
                </span>{' '}
                to <span className="text-[#F5EEDB] font-semibold">{spreadsheet.title}</span> (tab:{' '}
                <span className="text-[#F5EEDB]">{spreadsheet.selectedSheetTitle}</span>).
                {duplicateCount > 0 &&
                  ` ${duplicateCount} duplicate email${duplicateCount === 1 ? '' : 's'} already in the sheet will be skipped.`}
              </p>
            </div>

            <div className="max-h-40 overflow-y-auto border border-[#D4AF37]/25 bg-[#0B0A08] divide-y divide-[#D4AF37]/15 text-xs">
              {pendingSubscribers.map((sub) => (
                <div key={sub.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[#F5EEDB]">
                    {sub.firstName} {sub.lastName}
                  </span>
                  <span className="text-[#F3DE9D] truncate">{sub.email}</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowMigrateConfirm(false)}
                disabled={isMigrating}
                className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#C8BCA2] border border-[#D4AF37]/30 hover:text-[#F5EEDB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmMigrate()}
                disabled={isMigrating}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-60"
              >
                {isMigrating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isMigrating ? 'Adding...' : 'Confirm & Add'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Clear legacy Firebase subscribers */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clear-firebase-title"
        >
          <div className="w-full max-w-md deco-frame bg-[#15120D] p-7 space-y-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#F5A8A3] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1.5">
                <h3
                  id="clear-firebase-title"
                  className="font-display text-2xl font-semibold text-[#F5EEDB]"
                >
                  Clear {subscribers.length} Firebase record{subscribers.length === 1 ? '' : 's'}?
                </h3>
                <p className="text-xs sm:text-sm text-[#C8BCA2] leading-relaxed">
                  Only do this after confirming all emails appear in your Swing Haven Contact List
                  Google Sheet. This permanently deletes those copies from Firebase.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowClearConfirm(false)}
                disabled={isClearing}
                className="px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#C8BCA2] border border-[#D4AF37]/30 hover:text-[#F5EEDB] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmClearFirebase()}
                disabled={isClearing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#6E2622] text-[#FAF0CA] border border-[#F5A8A3]/50 hover:bg-[#842D28] cursor-pointer disabled:opacity-60"
              >
                {isClearing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isClearing ? 'Clearing...' : 'Delete Firebase copies'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
