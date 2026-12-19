import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import { RoutePath, SITE_INFO, SwingEvent } from '../data/siteData';
import {
  BOOTSTRAPPED_ADMIN_EMAILS,
  signInWithGooglePopup,
  signOutCurrentUser,
} from '../firebase';
import {
  deriveFallbackEventFromUrl,
  formatPartsFromDate,
  getNextTuesdayDate,
  type ImportedEventData,
} from '../utils/eventLinkParser';
import {
  compressDataUrlIfNeeded,
  isCoopEventIdentity,
  isLegacyOrBrokenCover,
  processCoverImageFile,
  validateExternalCoverUrl,
} from '../utils/coverImageUtils';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { EventCoverPlaceholder } from '../components/EventCoverPlaceholder';
import { GoogleSheetsNewsletterPanel } from '../components/GoogleSheetsNewsletterPanel';
import { VolunteerSubmission } from './VolunteersPage';
import { ContactSubmission } from './ContactPage';
import { EmailSubscriber } from './JoinPage';
import type { NewsletterSettings } from '../utils/newsletterSubmit';

export interface AdminRecordEntry {
  id: string;
  email: string;
  addedBy: string;
  createdAt: string;
}

type CoverSourceKind = 'none' | 'auto' | 'upload' | 'url';

interface CoverNotice {
  tone: 'success' | 'warning' | 'neutral';
  text: string;
}

interface AdminPageProps {
  authReady: boolean;
  adminCheckDone: boolean;
  user: User | null;
  isAdmin: boolean;
  events: SwingEvent[];
  subscribers: EmailSubscriber[];
  volunteers: VolunteerSubmission[];
  messages: ContactSubmission[];
  adminRecords: AdminRecordEntry[];
  importerServiceUrl: string;
  newsletterSettings: NewsletterSettings;
  onSaveImporterUrl: (url: string) => Promise<void>;
  onSaveNewsletterSettings: (next: NewsletterSettings) => Promise<void>;
  onDeleteSubscribers: (ids: string[]) => Promise<void>;
  onNavigate: (path: RoutePath) => void;
  onAddEvent: (ev: Omit<SwingEvent, 'id'>) => Promise<void>;
  onUpdateEventCover: (id: string, coverImage: string) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onAddAdmin: (email: string) => Promise<void>;
  onRemoveAdmin: (id: string) => Promise<void>;
}

function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (!parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function AdminPage({
  authReady,
  adminCheckDone,
  user,
  isAdmin,
  events,
  subscribers,
  volunteers,
  messages,
  adminRecords,
  importerServiceUrl,
  newsletterSettings,
  onSaveImporterUrl,
  onSaveNewsletterSettings,
  onDeleteSubscribers,
  onNavigate,
  onAddEvent,
  onUpdateEventCover,
  onDeleteEvent,
  onAddAdmin,
  onRemoveAdmin,
}: AdminPageProps) {
  const [authError, setAuthError] = useState('');
  const [isSigningIn, setIsSigningIn] = useState(false);

  const [eventLink, setEventLink] = useState('');
  const [title, setTitle] = useState('');
  const [monthAbbr, setMonthAbbr] = useState('');
  const [dayNum, setDayNum] = useState('');
  const [weekdayAbbr, setWeekdayAbbr] = useState('');
  const [fullDate, setFullDate] = useState('');
  const [timeRange, setTimeRange] = useState('');
  const [venue, setVenue] = useState('');
  const [address, setAddress] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [coverSource, setCoverSource] = useState<CoverSourceKind>('none');
  const [coverNotice, setCoverNotice] = useState<CoverNotice | null>(null);
  const [externalCoverInput, setExternalCoverInput] = useState('');
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [isProcessingCover, setIsProcessingCover] = useState(false);
  const newCoverFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isImporting, setIsImporting] = useState(false);
  const [isRetryingCover, setIsRetryingCover] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');

  // Existing event cover editor state
  const [editingCoverEventId, setEditingCoverEventId] = useState<string | null>(null);
  const [editCoverValue, setEditCoverValue] = useState('');
  const [editCoverUrlInput, setEditCoverUrlInput] = useState('');
  const [editCoverNotice, setEditCoverNotice] = useState<CoverNotice | null>(null);
  const [editCoverPreviewError, setEditCoverPreviewError] = useState(false);
  const [isProcessingEditCover, setIsProcessingEditCover] = useState(false);
  const [isRetryingEditCover, setIsRetryingEditCover] = useState(false);
  const [isSavingEditCover, setIsSavingEditCover] = useState(false);
  const editCoverFileInputRef = useRef<HTMLInputElement | null>(null);
  const [brokenListThumbIds, setBrokenListThumbIds] = useState<Record<string, boolean>>({});

  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminActionMsg, setAdminActionMsg] = useState('');
  const [adminActionErr, setAdminActionErr] = useState('');
  const [isAddingAdmin, setIsAddingAdmin] = useState(false);

  const [importerUrlInput, setImporterUrlInput] = useState(importerServiceUrl);
  const [isSavingImporter, setIsSavingImporter] = useState(false);
  const [importerSaveMsg, setImporterSaveMsg] = useState('');
  const [importerSaveErr, setImporterSaveErr] = useState('');

  useEffect(() => {
    setImporterUrlInput(importerServiceUrl);
  }, [importerServiceUrl]);

  const hasLink = eventLink.trim().length > 0;
  const hasManualCover = coverSource === 'upload' || coverSource === 'url';

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setIsSigningIn(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-in could not be completed.';
      if (!message.includes('popup-closed-by-user')) {
        setAuthError('Could not complete Google sign-in. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    await signOutCurrentUser();
  };

  if (!authReady || (user && !adminCheckDone)) {
    return (
      <div>
        <PageIntro
          eyebrow="Organizer area"
          title="Locked for club admins"
          description="Verifying organizer credentials before unlocking event publishing and club records."
        />
        <section className="mx-auto max-w-xl px-4 py-16">
          <div className="deco-frame deco-sunburst-panel p-8 text-center space-y-4">
            <Loader2 className="w-7 h-7 text-[#D4AF37] animate-spin mx-auto" aria-hidden="true" />
            <p className="text-sm text-[#C8BCA2] tracking-wide">Checking organizer access...</p>
          </div>
        </section>
      </div>
    );
  }

  if (!user) {
    return (
      <div>
        <PageIntro
          eyebrow="Organizer area"
          title="Admin sign-in required"
          description="This area is locked for Swing Haven organizers to publish events and review club submissions."
        />
        <section className="mx-auto max-w-xl px-4 py-12 sm:py-16">
          <div className="deco-frame deco-sunburst-panel p-8 sm:p-10 space-y-6 text-center">
            <div className="w-12 h-12 mx-auto flex items-center justify-center deco-gold-gradient">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
                Organizer access only
              </h2>
              <DecoDivider />
              <p className="text-sm text-[#C8BCA2] leading-relaxed pt-1">
                Sign in with an approved Swing Haven admin Google account to manage upcoming
                dances, sign-ups, and messages.
              </p>
            </div>

            {authError && (
              <p className="text-xs font-medium text-[#F5A8A3]" role="alert">
                {authError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
              >
                {isSigningIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                )}
                {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/events')}
                className="w-full sm:w-auto px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
              >
                View events
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div>
        <PageIntro
          eyebrow="Organizer area"
          title="Access restricted"
          description="Only approved Swing Haven organizers can view submissions or publish dances."
        />
        <section className="mx-auto max-w-xl px-4 py-12 sm:py-16">
          <div className="deco-frame deco-sunburst-panel p-8 sm:p-10 space-y-6 text-center">
            <div className="w-12 h-12 mx-auto flex items-center justify-center border border-[#D4AF37]/60 bg-[#0B0A08] text-[#F3DE9D]">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-2">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
                Not an admin account
              </h2>
              <DecoDivider />
              <p className="text-sm text-[#C8BCA2] leading-relaxed pt-1">
                You are signed in as{' '}
                <span className="font-medium text-[#F5EEDB]">{user.email || 'this account'}</span>
                , which is not on the Swing Haven admin allowlist
                {!user.emailVerified ? ' (or email is not verified)' : ''}.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isSigningIn}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
              >
                Switch Google account
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  async function fetchEventDetails(rawUrl: string): Promise<ImportedEventData> {
    const normalized = normalizeHttpUrl(rawUrl);
    if (!normalized) {
      throw new Error(
        'Please paste a valid web link (for example, https://www.facebook.com/events/...).'
      );
    }

    if (!user) {
      throw new Error('Verified admin sign-in is required.');
    }

    const targetEndpoint = importerServiceUrl
      ? `${importerServiceUrl}/api/import-event`
      : `${import.meta.env.BASE_URL}api/import-event`;

    let staticHostFallback = false;
    try {
      const idToken = await user.getIdToken();
      const response = await fetch(targetEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ url: normalized }),
      });

      if (response.ok) {
        const data = (await response.json()) as ImportedEventData;
        if (data.coverImage && data.coverImage.startsWith('data:image/')) {
          try {
            data.coverImage = await compressDataUrlIfNeeded(data.coverImage);
            data.coverStatus = 'retrieved';
          } catch {
            data.coverImage = '';
            data.coverStatus = 'unavailable';
            data.coverMessage =
              'Retrieved cover image was too large to store automatically. Upload a JPG or PNG from your computer instead.';
          }
        }
        return data;
      }

      if (!importerServiceUrl && (response.status === 404 || response.status === 405)) {
        staticHostFallback = true;
      } else {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null;
        if (payload?.error) {
          throw new Error(payload.error);
        }
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('not allowed') ||
          err.message.includes('required') ||
          err.message.includes('Invalid') ||
          err.message.includes('provide') ||
          err.message.includes('supported') ||
          err.message.includes('allowlist') ||
          err.message.includes('Too many'))
      ) {
        throw err;
      }
      if (importerServiceUrl) {
        throw new Error(
          'Could not reach the configured Facebook Importer Service URL. Check that your Cloudflare Worker URL is deployed and saved under "Facebook Importer Service".'
        );
      }
    }

    const fallback = deriveFallbackEventFromUrl(normalized);
    fallback.coverImage = '';
    fallback.coverStatus = staticHostFallback ? 'static_host_unsupported' : 'unavailable';
    fallback.coverMessage = staticHostFallback
      ? 'Automatic Facebook cover retrieval on swinghavendanceclub.com needs your free Cloudflare Worker URL connected under "Facebook Importer Service" below—or upload the cover image manually.'
      : 'Could not retrieve the cover image from that link automatically. Upload the cover image from your computer or paste a direct image URL below.';
    if (staticHostFallback) {
      fallback.sourceNote =
        'Basic link details filled. Connect your Cloudflare Worker URL below for full automatic Facebook event & cover import, or edit fields manually.';
    }
    return fallback;
  }

  const populateFieldsFromImported = (imported: ImportedEventData) => {
    setTitle(imported.title);
    setMonthAbbr(imported.monthAbbr);
    setDayNum(imported.dayNum);
    setWeekdayAbbr(imported.weekdayAbbr);
    setFullDate(imported.fullDate);
    setTimeRange(imported.timeRange);
    setVenue(imported.venue);
    setAddress(imported.address);
    setSubtitle(imported.subtitle);
    setDescription(imported.description);

    // Manual cover selections always take priority over automatic link retrieval
    if (hasManualCover) {
      setCoverNotice({
        tone: 'neutral',
        text: 'Kept your manually selected cover image instead of overwriting it from the link.',
      });
      return;
    }

    setCoverPreviewError(false);
    setExternalCoverInput('');
    if (imported.coverImage) {
      setCoverImage(imported.coverImage);
      setCoverSource('auto');
      setCoverNotice({
        tone: 'success',
        text: imported.coverMessage || 'Cover artwork retrieved automatically from event link.',
      });
    } else {
      setCoverImage('');
      setCoverSource('none');
      setCoverNotice({
        tone: 'warning',
        text:
          imported.coverMessage ||
          'Facebook cover artwork could not be retrieved. Upload the artwork or paste a direct image URL below.',
      });
    }
  };

  const resetForm = () => {
    setEventLink('');
    setTitle('');
    setMonthAbbr('');
    setDayNum('');
    setWeekdayAbbr('');
    setFullDate('');
    setTimeRange('');
    setVenue('');
    setAddress('');
    setSubtitle('');
    setDescription('');
    setCoverImage('');
    setCoverSource('none');
    setCoverNotice(null);
    setExternalCoverInput('');
    setCoverPreviewError(false);
    if (newCoverFileInputRef.current) {
      newCoverFileInputRef.current.value = '';
    }
  };

  const handleImportClick = async (rawOverride?: string) => {
    const targetUrl = (rawOverride ?? eventLink).trim();
    if (!targetUrl) return;

    setError('');
    setStatusMessage('');
    setIsImporting(true);
    try {
      const imported = await fetchEventDetails(targetUrl);
      populateFieldsFromImported(imported);
      setStatusMessage(
        imported.sourceNote ||
          'Event details filled from link. Review below or publish right away.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read that link.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleRetryNewCover = async () => {
    const targetUrl = eventLink.trim();
    if (!targetUrl) return;

    setError('');
    setIsRetryingCover(true);
    try {
      const imported = await fetchEventDetails(targetUrl);
      if (imported.coverImage) {
        setCoverImage(imported.coverImage);
        setCoverSource('auto');
        setExternalCoverInput('');
        setCoverPreviewError(false);
        setCoverNotice({
          tone: 'success',
          text: imported.coverMessage || 'Cover image retrieved from event link.',
        });
      } else {
        setCoverNotice({
          tone: 'warning',
          text:
            imported.coverMessage ||
            'Automatic Facebook cover retrieval could not load an image for this URL. Upload the artwork from your computer or paste a direct image URL.',
        });
      }
    } catch (err) {
      setCoverNotice({
        tone: 'warning',
        text: err instanceof Error ? err.message : 'Could not retry cover retrieval.',
      });
    } finally {
      setIsRetryingCover(false);
    }
  };

  const handleNewCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError('');
    setIsProcessingCover(true);
    try {
      const compressedDataUrl = await processCoverImageFile(file);
      setCoverImage(compressedDataUrl);
      setCoverSource('upload');
      setExternalCoverInput('');
      setCoverPreviewError(false);
      setCoverNotice({
        tone: 'success',
        text: `Uploaded "${file.name}". Manual upload will not be overwritten by link import.`,
      });
    } catch (err) {
      setCoverNotice({
        tone: 'warning',
        text: err instanceof Error ? err.message : 'Could not process the uploaded image.',
      });
    } finally {
      setIsProcessingCover(false);
      if (newCoverFileInputRef.current) {
        newCoverFileInputRef.current.value = '';
      }
    }
  };

  const handleApplyNewExternalCoverUrl = () => {
    const check = validateExternalCoverUrl(externalCoverInput);
    if (!check.valid || !check.url) {
      setCoverNotice({
        tone: 'warning',
        text: check.error || 'Please enter a valid direct image URL.',
      });
      return;
    }
    setCoverImage(check.url);
    setCoverSource('url');
    setCoverPreviewError(false);
    setCoverNotice({
      tone: 'success',
      text: 'External image URL applied. Check the preview above before publishing.',
    });
  };

  const handleRemoveNewCover = () => {
    setCoverImage('');
    setCoverSource('none');
    setExternalCoverInput('');
    setCoverPreviewError(false);
    if (newCoverFileInputRef.current) {
      newCoverFileInputRef.current.value = '';
    }
    setCoverNotice({
      tone: 'neutral',
      text: 'Cover image cleared. The neutral Swing Haven placeholder will display unless you upload or paste another image.',
    });
  };

  const handleLinkPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').trim();
    if (normalizeHttpUrl(pasted)) {
      void handleImportClick(pasted);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');

    if (coverImage.trim() && coverPreviewError) {
      setError(
        'The current cover image URL failed to load in the preview. Upload an image file, fix the URL, or remove the broken cover before publishing.'
      );
      return;
    }

    const trimmedLink = eventLink.trim();
    if (trimmedLink) {
      setIsPublishing(true);
      try {
        const imported = await fetchEventDetails(trimmedLink);
        const fallbackDate = formatPartsFromDate(getNextTuesdayDate());
        const finalCover = hasManualCover
          ? coverImage.trim()
          : coverImage.trim() || imported.coverImage.trim() || '';

        await onAddEvent({
          title: title.trim() || imported.title,
          monthAbbr: monthAbbr.trim() || imported.monthAbbr || fallbackDate.monthAbbr,
          dayNum: dayNum.trim() || imported.dayNum || fallbackDate.dayNum,
          weekdayAbbr: weekdayAbbr.trim() || imported.weekdayAbbr || fallbackDate.weekdayAbbr,
          fullDate: fullDate.trim() || imported.fullDate || fallbackDate.fullDate,
          timeRange: timeRange.trim() || imported.timeRange || fallbackDate.timeRange,
          venue: venue.trim() || imported.venue || 'The Crystal Coop',
          address: address.trim() || imported.address || 'Anderson, Indiana',
          subtitle: subtitle.trim() || imported.subtitle,
          description: description.trim() || imported.description,
          coverImage: finalCover,
          facebookUrl: imported.facebookUrl,
        });

        resetForm();
        setStatusMessage(
          finalCover
            ? 'Event created and published to the calendar.'
            : 'Event published using the neutral Swing Haven placeholder (no cover image was retrieved or uploaded).'
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not create an event from that link.');
      } finally {
        setIsPublishing(false);
      }
      return;
    }

    if (!title.trim() || !fullDate.trim() || !venue.trim() || !description.trim()) {
      setError('Paste an event link above, or complete Title, Full date, Venue, and Description.');
      return;
    }

    setIsPublishing(true);
    try {
      const fallbackDate = formatPartsFromDate(getNextTuesdayDate());
      const finalCover = coverImage.trim();
      await onAddEvent({
        title: title.trim(),
        monthAbbr: monthAbbr.trim() || fallbackDate.monthAbbr,
        dayNum: dayNum.trim() || fallbackDate.dayNum,
        weekdayAbbr: weekdayAbbr.trim() || fallbackDate.weekdayAbbr,
        fullDate: fullDate.trim(),
        timeRange: timeRange.trim() || '7:00 PM – 9:00 PM',
        venue: venue.trim(),
        address: address.trim() || 'Anderson, Indiana',
        subtitle: subtitle.trim() || 'Swing Haven — Lesson & Social Dance',
        description: description.trim(),
        coverImage: finalCover,
        facebookUrl: SITE_INFO.facebookUrl,
      });

      resetForm();
      setStatusMessage('Event published to the calendar.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish the event.');
    } finally {
      setIsPublishing(false);
    }
  };

  // Existing Event Cover Editor handlers
  const openEditCover = (ev: SwingEvent) => {
    if (editingCoverEventId === ev.id) {
      setEditingCoverEventId(null);
      return;
    }
    const raw = ev.coverImage?.trim() || '';
    const misappliedLegacy =
      raw === '/src/assets/brand/event-cover-coop.jpg' && !isCoopEventIdentity(ev.id, ev.title);
    const brokenProxy = raw.startsWith('/api/event-cover') || raw.startsWith('api/event-cover');
    const cleanInitial = misappliedLegacy || brokenProxy ? '' : raw;

    setEditingCoverEventId(ev.id);
    setEditCoverValue(cleanInitial);
    setEditCoverUrlInput(cleanInitial.startsWith('http') ? cleanInitial : '');
    setEditCoverPreviewError(false);

    if (brokenProxy) {
      setEditCoverNotice({
        tone: 'warning',
        text: 'This event currently references a legacy server proxy URL (/api/event-cover) that fails on GitHub Pages. Upload the artwork or paste a direct image URL, then save.',
      });
    } else if (misappliedLegacy) {
      setEditCoverNotice({
        tone: 'warning',
        text: 'This event previously inherited the Coop default cover. Upload its real artwork or save to switch cleanly to the neutral placeholder.',
      });
    } else {
      setEditCoverNotice(null);
    }
  };

  const handleEditCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessingEditCover(true);
    try {
      const compressed = await processCoverImageFile(file);
      setEditCoverValue(compressed);
      setEditCoverUrlInput('');
      setEditCoverPreviewError(false);
      setEditCoverNotice({
        tone: 'success',
        text: `Loaded "${file.name}". Click Save cover to apply it to this event.`,
      });
    } catch (err) {
      setEditCoverNotice({
        tone: 'warning',
        text: err instanceof Error ? err.message : 'Could not process the selected image.',
      });
    } finally {
      setIsProcessingEditCover(false);
      if (editCoverFileInputRef.current) {
        editCoverFileInputRef.current.value = '';
      }
    }
  };

  const handleApplyEditExternalCoverUrl = () => {
    const check = validateExternalCoverUrl(editCoverUrlInput);
    if (!check.valid || !check.url) {
      setEditCoverNotice({
        tone: 'warning',
        text: check.error || 'Please enter a valid direct image URL.',
      });
      return;
    }
    setEditCoverValue(check.url);
    setEditCoverPreviewError(false);
    setEditCoverNotice({
      tone: 'success',
      text: 'External URL applied in preview. Click Save cover to publish the change.',
    });
  };

  const handleRetryExistingEventCover = async (ev: SwingEvent) => {
    if (!ev.facebookUrl) return;
    setIsRetryingEditCover(true);
    try {
      const imported = await fetchEventDetails(ev.facebookUrl);
      if (imported.coverImage) {
        setEditCoverValue(imported.coverImage);
        setEditCoverUrlInput('');
        setEditCoverPreviewError(false);
        setEditCoverNotice({
          tone: 'success',
          text: imported.coverMessage || 'Cover image retrieved. Click Save cover to persist.',
        });
      } else {
        setEditCoverNotice({
          tone: 'warning',
          text:
            imported.coverMessage ||
            'Could not retrieve the Facebook cover image automatically. Upload the image from your computer or paste a direct image URL.',
        });
      }
    } catch (err) {
      setEditCoverNotice({
        tone: 'warning',
        text: err instanceof Error ? err.message : 'Could not retry cover retrieval.',
      });
    } finally {
      setIsRetryingEditCover(false);
    }
  };

  const handleSaveEditCover = async (eventId: string) => {
    if (editCoverValue.trim() && editCoverPreviewError) {
      setEditCoverNotice({
        tone: 'warning',
        text: 'The preview image could not load. Upload a valid file, fix the URL, or remove the cover before saving.',
      });
      return;
    }
    setIsSavingEditCover(true);
    try {
      await onUpdateEventCover(eventId, editCoverValue.trim());
      setBrokenListThumbIds((prev) => {
        const next = { ...prev };
        delete next[eventId];
        return next;
      });
      setEditingCoverEventId(null);
      setEditCoverNotice(null);
    } catch (err) {
      setEditCoverNotice({
        tone: 'warning',
        text: err instanceof Error ? err.message : 'Could not update cover image.',
      });
    } finally {
      setIsSavingEditCover(false);
    }
  };

  const handleAddAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminActionMsg('');
    setAdminActionErr('');
    setIsAddingAdmin(true);
    try {
      await onAddAdmin(newAdminEmail);
      setAdminActionMsg(`Added ${newAdminEmail.trim().toLowerCase()} as a club admin.`);
      setNewAdminEmail('');
    } catch (err) {
      setAdminActionErr(err instanceof Error ? err.message : 'Could not add admin.');
    } finally {
      setIsAddingAdmin(false);
    }
  };

  const handleSaveImporterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporterSaveMsg('');
    setImporterSaveErr('');
    setIsSavingImporter(true);
    try {
      await onSaveImporterUrl(importerUrlInput);
      setImporterSaveMsg(
        importerUrlInput.trim()
          ? 'Automatic Facebook Importer connected and saved for all club admins.'
          : 'Cleared custom importer URL (using local server if available).'
      );
    } catch (err) {
      setImporterSaveErr(err instanceof Error ? err.message : 'Could not save importer URL.');
    } finally {
      setIsSavingImporter(false);
    }
  };

  return (
    <div>
      <PageIntro
        eyebrow="Organizer area"
        title="Manage dances & sign-ups"
        description="Paste an event link to create a dance automatically, or enter event details manually and review club submissions."
      />

      <section className="mx-auto max-w-6xl px-4 py-10 sm:py-14 space-y-10">
        {/* Signed-in Admin Bar */}
        <div className="deco-frame bg-[#15120D] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#F3DE9D] font-semibold">
                Verified Admin
              </p>
              <p className="text-sm text-[#F5EEDB]">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 deco-frame deco-sunburst-panel p-7 sm:p-8 space-y-4"
          >
            <div>
              <h2 className="font-display text-2xl font-semibold deco-gold-text">
                Add upcoming dance
              </h2>
              <DecoDivider />
            </div>

            {/* Paste Link to Create Event */}
            <div className="border border-[#D4AF37]/50 bg-[#0B0A08]/90 p-4 space-y-2.5">
              <label
                htmlFor="event-link-input"
                className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#F3DE9D]"
              >
                <Link2 className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                Paste event link
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="event-link-input"
                  type="url"
                  value={eventLink}
                  onChange={(e) => setEventLink(e.target.value)}
                  onPaste={handleLinkPaste}
                  placeholder="https://www.facebook.com/events/..."
                  className="flex-1 px-3.5 py-2 text-sm bg-[#15120D] border border-[#D4AF37]/45 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
                <button
                  type="button"
                  onClick={() => handleImportClick()}
                  disabled={!hasLink || isImporting || isPublishing}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.12em] border border-[#D4AF37]/60 bg-[#1A1610] text-[#F3DE9D] hover:border-[#F5E1A4] disabled:opacity-45 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isImporting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                  )}
                  {isImporting ? 'Fetching...' : 'Fill details'}
                </button>
              </div>
              <p className="text-xs text-[#C8BCA2]/90">
                Paste any event URL and click <strong className="text-[#F3DE9D]">Publish event</strong> — all fields below are optional when using a link.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                Event title {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Swing Night at the Coop"
                className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Month {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(opt.)</span>}
                </label>
                <input
                  type="text"
                  value={monthAbbr}
                  onChange={(e) => setMonthAbbr(e.target.value)}
                  placeholder="Jan"
                  className="w-full px-3 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Day {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(opt.)</span>}
                </label>
                <input
                  type="text"
                  value={dayNum}
                  onChange={(e) => setDayNum(e.target.value)}
                  placeholder="05"
                  className="w-full px-3 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Weekday {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(opt.)</span>}
                </label>
                <input
                  type="text"
                  value={weekdayAbbr}
                  onChange={(e) => setWeekdayAbbr(e.target.value)}
                  placeholder="Tue"
                  className="w-full px-3 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Full date {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
                </label>
                <input
                  type="text"
                  value={fullDate}
                  onChange={(e) => setFullDate(e.target.value)}
                  placeholder="Tuesday, January 5, 2027"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Hours {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
                </label>
                <input
                  type="text"
                  value={timeRange}
                  onChange={(e) => setTimeRange(e.target.value)}
                  placeholder="7:00 PM – 9:00 PM"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Venue name {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
                </label>
                <input
                  type="text"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="The Crystal Coop"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                  Address {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="3400 W 53rd St, Anderson, IN"
                  className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                Subtitle {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Swing Haven First and Third Tuesdays — Lesson & Social Dance"
                className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-[0.12em] text-[#F3DE9D] mb-1">
                Description {hasLink && <span className="text-[#C8BCA2]/75 font-normal">(optional)</span>}
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Join us for an evening of swing dancing..."
                className="w-full px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
              />
            </div>

            {/* Cover Image Management */}
            <div className="border border-[#D4AF37]/45 bg-[#0B0A08]/85 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#F3DE9D]">
                  <ImageIcon className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                  Event cover image
                </span>
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#C8BCA2]">
                  {coverSource === 'upload'
                    ? 'Manual upload'
                    : coverSource === 'url'
                      ? 'External URL'
                      : coverSource === 'auto'
                        ? 'Auto-retrieved'
                        : 'Placeholder'}
                </span>
              </div>

              {/* Live Cover Preview */}
              <div className="relative h-36 sm:h-40 bg-[#0B0A08] border border-[#D4AF37]/35 overflow-hidden">
                {coverImage.trim() && !coverPreviewError ? (
                  <img
                    src={coverImage}
                    alt="Event cover preview"
                    onLoad={() => setCoverPreviewError(false)}
                    onError={() => setCoverPreviewError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <EventCoverPlaceholder />
                )}
              </div>

              {coverPreviewError && coverImage.trim() && (
                <p className="flex items-start gap-2 text-xs text-[#F5A8A3]" role="alert">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Preview failed to load this image URL. Upload the artwork from your computer or enter a different image link.
                  </span>
                </p>
              )}

              {coverNotice && (
                <p
                  className={`flex items-start gap-2 text-xs leading-relaxed ${
                    coverNotice.tone === 'success'
                      ? 'text-[#A8E6C3]'
                      : coverNotice.tone === 'warning'
                        ? 'text-[#F5D08A]'
                        : 'text-[#C8BCA2]'
                  }`}
                  role="status"
                >
                  {coverNotice.tone === 'warning' && (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  )}
                  <span>{coverNotice.text}</span>
                </p>
              )}

              {/* Upload, Retry, and Remove controls */}
              <div className="flex flex-wrap gap-2">
                <input
                  ref={newCoverFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleNewCoverFileChange}
                  className="sr-only"
                  id="new-event-cover-upload"
                />
                <label
                  htmlFor="new-event-cover-upload"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#1A1610] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
                >
                  {isProcessingCover ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Upload className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                  )}
                  {isProcessingCover ? 'Processing...' : 'Upload image'}
                </label>

                {hasLink && (
                  <button
                    type="button"
                    onClick={() => void handleRetryNewCover()}
                    disabled={isRetryingCover || isImporting || isPublishing}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#15120D] text-[#C8BCA2] border border-[#D4AF37]/40 hover:text-[#F5EEDB] hover:border-[#D4AF37] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isRetryingCover ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                    )}
                    Retry Facebook cover
                  </button>
                )}

                {coverImage.trim() && (
                  <button
                    type="button"
                    onClick={handleRemoveNewCover}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] bg-[#15120D] text-[#F5A8A3] border border-[#F5A8A3]/35 hover:border-[#F5A8A3] transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove cover
                  </button>
                )}
              </div>

              {/* External image URL input */}
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  value={externalCoverInput}
                  onChange={(e) => setExternalCoverInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleApplyNewExternalCoverUrl();
                    }
                  }}
                  placeholder="Or paste direct image URL (https://...)"
                  aria-label="External cover image URL"
                  className="flex-1 px-3 py-1.5 text-xs bg-[#15120D] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
                <button
                  type="button"
                  onClick={handleApplyNewExternalCoverUrl}
                  disabled={!externalCoverInput.trim()}
                  className="px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] bg-[#1A1610] text-[#F3DE9D] border border-[#D4AF37]/50 hover:border-[#F5E1A4] disabled:opacity-45 transition-colors cursor-pointer"
                >
                  Use URL
                </button>
              </div>
            </div>

            {statusMessage && (
              <p className="flex items-center gap-2 text-xs font-medium text-[#A8E6C3]" role="status">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{statusMessage}</span>
              </p>
            )}

            {error && (
              <p className="text-xs font-medium text-[#F5A8A3]" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={isPublishing || isProcessingCover}
              className="inline-flex items-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all cursor-pointer disabled:opacity-60"
            >
              {isPublishing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              {isPublishing ? 'Publishing event...' : 'Publish event'}
            </button>
          </form>

          <div className="lg:col-span-6 space-y-6">
            <div className="deco-frame bg-[#15120D] p-7 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Calendar events ({events.length})
                </h2>
                <p className="text-xs text-[#C8BCA2] mt-1">
                  Events are automatically removed once they finish. You can update or replace cover artwork for any listed event without deleting it.
                </p>
              </div>
              <div className="divide-y divide-[#D4AF37]/25">
                {events.map((ev) => {
                  const rawThumb = ev.coverImage?.trim() || '';
                  const misappliedCoop =
                    rawThumb === '/src/assets/brand/event-cover-coop.jpg' &&
                    !isCoopEventIdentity(ev.id, ev.title);
                  const brokenProxy =
                    rawThumb.startsWith('/api/event-cover') || rawThumb.startsWith('api/event-cover');
                  const showThumbPlaceholder =
                    !rawThumb || misappliedCoop || brokenProxy || Boolean(brokenListThumbIds[ev.id]);
                  const needsAttention = isLegacyOrBrokenCover(rawThumb, ev.id, ev.title) || Boolean(brokenListThumbIds[ev.id]);
                  const isEditingThis = editingCoverEventId === ev.id;

                  return (
                    <div key={ev.id} className="py-3.5 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <div className="w-20 h-14 bg-[#0B0A08] border border-[#D4AF37]/40 overflow-hidden shrink-0">
                            {showThumbPlaceholder ? (
                              <EventCoverPlaceholder compact />
                            ) : (
                              <img
                                src={rawThumb}
                                alt={ev.title}
                                onError={() =>
                                  setBrokenListThumbIds((prev) => ({ ...prev, [ev.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-[#F5EEDB] truncate">{ev.title}</p>
                            <p className="text-xs text-[#C8BCA2]">
                              {ev.fullDate} · {ev.venue}
                            </p>
                            {needsAttention && (
                              <p className="text-[11px] text-[#F5D08A] mt-0.5">
                                {brokenProxy || misappliedCoop
                                  ? 'Legacy cover needs upload — showing neutral placeholder'
                                  : 'No custom cover — showing Swing Haven placeholder'}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditCover(ev)}
                            className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/50 hover:border-[#F5E1A4] transition-colors cursor-pointer"
                          >
                            {isEditingThis ? 'Close' : 'Edit cover'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteEvent(ev.id)}
                            aria-label={`Remove ${ev.title}`}
                            className="p-2 text-[#C8BCA2] hover:text-[#F5A8A3] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isEditingThis && (
                        <div className="border border-[#D4AF37]/45 bg-[#0B0A08]/90 p-4 space-y-3">
                          <div className="relative h-32 bg-[#0B0A08] border border-[#D4AF37]/30 overflow-hidden">
                            {editCoverValue.trim() && !editCoverPreviewError ? (
                              <img
                                src={editCoverValue}
                                alt={`Cover preview for ${ev.title}`}
                                onLoad={() => setEditCoverPreviewError(false)}
                                onError={() => setEditCoverPreviewError(true)}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <EventCoverPlaceholder />
                            )}
                          </div>

                          {editCoverPreviewError && editCoverValue.trim() && (
                            <p className="flex items-start gap-2 text-xs text-[#F5A8A3]" role="alert">
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              <span>
                                That image URL failed to load in preview. Upload a file or fix the URL.
                              </span>
                            </p>
                          )}

                          {editCoverNotice && (
                            <p
                              className={`flex items-start gap-2 text-xs leading-relaxed ${
                                editCoverNotice.tone === 'success'
                                  ? 'text-[#A8E6C3]'
                                  : editCoverNotice.tone === 'warning'
                                    ? 'text-[#F5D08A]'
                                    : 'text-[#C8BCA2]'
                              }`}
                              role="status"
                            >
                              {editCoverNotice.tone === 'warning' && (
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                              )}
                              <span>{editCoverNotice.text}</span>
                            </p>
                          )}

                          <div className="flex flex-wrap gap-2">
                            <input
                              ref={editCoverFileInputRef}
                              type="file"
                              accept="image/*"
                              onChange={handleEditCoverFileChange}
                              className="sr-only"
                              id={`edit-cover-upload-${ev.id}`}
                            />
                            <label
                              htmlFor={`edit-cover-upload-${ev.id}`}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.11em] bg-[#1A1610] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors cursor-pointer"
                            >
                              {isProcessingEditCover ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <Upload className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                              )}
                              {isProcessingEditCover ? 'Processing...' : 'Upload image'}
                            </label>

                            {ev.facebookUrl && (
                              <button
                                type="button"
                                onClick={() => void handleRetryExistingEventCover(ev)}
                                disabled={isRetryingEditCover || isSavingEditCover}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.11em] bg-[#15120D] text-[#C8BCA2] border border-[#D4AF37]/40 hover:text-[#F5EEDB] hover:border-[#D4AF37] disabled:opacity-50 transition-colors cursor-pointer"
                              >
                                {isRetryingEditCover ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                  <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" aria-hidden="true" />
                                )}
                                Retry Facebook cover
                              </button>
                            )}

                            {editCoverValue.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditCoverValue('');
                                  setEditCoverUrlInput('');
                                  setEditCoverPreviewError(false);
                                  setEditCoverNotice({
                                    tone: 'neutral',
                                    text: 'Cover removed in preview. Click Save cover to display the neutral Swing Haven placeholder.',
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.11em] bg-[#15120D] text-[#F5A8A3] border border-[#F5A8A3]/35 hover:border-[#F5A8A3] transition-colors cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" aria-hidden="true" />
                                Remove cover
                              </button>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="url"
                              value={editCoverUrlInput}
                              onChange={(e) => setEditCoverUrlInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleApplyEditExternalCoverUrl();
                                }
                              }}
                              placeholder="Or paste direct image URL (https://...)"
                              aria-label={`External cover URL for ${ev.title}`}
                              className="flex-1 px-3 py-1.5 text-xs bg-[#15120D] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                            />
                            <button
                              type="button"
                              onClick={handleApplyEditExternalCoverUrl}
                              disabled={!editCoverUrlInput.trim()}
                              className="px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.11em] bg-[#1A1610] text-[#F3DE9D] border border-[#D4AF37]/50 hover:border-[#F5E1A4] disabled:opacity-45 transition-colors cursor-pointer"
                            >
                              Use URL
                            </button>
                          </div>

                          <div className="flex items-center justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingCoverEventId(null)}
                              className="px-3.5 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] bg-[#15120D] text-[#C8BCA2] border border-[#D4AF37]/30 hover:text-[#F5EEDB] cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSaveEditCover(ev.id)}
                              disabled={isSavingEditCover || isProcessingEditCover}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-55"
                            >
                              {isSavingEditCover && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              )}
                              {isSavingEditCover ? 'Saving...' : 'Save cover'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <GoogleSheetsNewsletterPanel
              subscribers={subscribers}
              newsletterSettings={newsletterSettings}
              onSaveNewsletterSettings={onSaveNewsletterSettings}
              onDeleteSubscribers={onDeleteSubscribers}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="deco-frame bg-[#15120D] p-5">
                <p className="font-display text-3xl font-semibold deco-gold-text tabular-nums">
                  {subscribers.length}
                </p>
                <p className="text-xs uppercase tracking-[0.14em] text-[#C8BCA2] mt-1">
                  Legacy Firebase sign-ups
                </p>
              </div>
              <div className="deco-frame bg-[#15120D] p-5">
                <p className="font-display text-3xl font-semibold deco-gold-text tabular-nums">
                  {volunteers.length}
                </p>
                <p className="text-xs uppercase tracking-[0.14em] text-[#C8BCA2] mt-1">
                  Volunteers
                </p>
              </div>
              <div className="deco-frame bg-[#15120D] p-5">
                <p className="font-display text-3xl font-semibold deco-gold-text tabular-nums">
                  {messages.length}
                </p>
                <p className="text-xs uppercase tracking-[0.14em] text-[#C8BCA2] mt-1">
                  Messages
                </p>
              </div>
            </div>

            {messages.length > 0 && (
              <div className="deco-frame bg-[#15120D] p-7 space-y-4">
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Recent messages ({messages.length})
                </h2>
                <div className="divide-y divide-[#D4AF37]/25">
                  {messages.map((msg) => (
                    <div key={msg.id} className="py-3.5 space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-sm text-[#F5EEDB]">
                          {msg.name}{' '}
                          <span className="font-normal text-xs text-[#F3DE9D]">({msg.email})</span>
                        </p>
                        <a
                          href={`mailto:${msg.email}?subject=${encodeURIComponent(
                            'Re: Swing Haven inquiry'
                          )}`}
                          className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#D4AF37] hover:text-[#FAF0CA] underline underline-offset-4"
                        >
                          Reply
                        </a>
                      </div>
                      <p className="text-xs sm:text-sm text-[#C8BCA2] leading-relaxed whitespace-pre-line">
                        {msg.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {subscribers.length > 0 && (
              <div className="deco-frame bg-[#15120D] p-7 space-y-4">
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Legacy Firebase sign-ups ({subscribers.length})
                </h2>
                <div className="divide-y divide-[#D4AF37]/25">
                  {subscribers.map((sub) => (
                    <div key={sub.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                      <span className="font-medium text-[#F5EEDB]">
                        {sub.firstName} {sub.lastName}
                      </span>
                      <span className="text-[#F3DE9D]">
                        {sub.email}
                        {sub.phone ? ` · ${sub.phone}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {volunteers.length > 0 && (
              <div className="deco-frame bg-[#15120D] p-7 space-y-4">
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Volunteers ({volunteers.length})
                </h2>
                <div className="divide-y divide-[#D4AF37]/25">
                  {volunteers.map((vol) => (
                    <div key={vol.id} className="py-3 space-y-1">
                      <p className="font-semibold text-sm text-[#F5EEDB]">
                        {vol.name}{' '}
                        <span className="font-normal text-xs text-[#F3DE9D]">
                          ({vol.email}
                          {vol.phone ? ` · ${vol.phone}` : ''})
                        </span>
                      </p>
                      <p className="text-xs text-[#D4AF37]">{vol.roles.join(' · ')}</p>
                      {vol.notes && (
                        <p className="text-xs text-[#C8BCA2] whitespace-pre-line">{vol.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Admin Allowlist Management */}
            <div className="deco-frame bg-[#15120D] p-7 space-y-4">
              <div>
                <h2 className="font-display text-2xl font-semibold deco-gold-text">
                  Club admins
                </h2>
                <DecoDivider />
              </div>

              <form onSubmit={handleAddAdminSubmit} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Add organizer Google email..."
                  className="flex-1 px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
                <button
                  type="submit"
                  disabled={isAddingAdmin || !newAdminEmail.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-50"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {isAddingAdmin ? 'Adding...' : 'Add admin'}
                </button>
              </form>

              {adminActionMsg && (
                <p className="text-xs text-[#A8E6C3]" role="status">
                  {adminActionMsg}
                </p>
              )}
              {adminActionErr && (
                <p className="text-xs text-[#F5A8A3]" role="alert">
                  {adminActionErr}
                </p>
              )}

              <div className="divide-y divide-[#D4AF37]/20 text-xs sm:text-sm">
                {BOOTSTRAPPED_ADMIN_EMAILS.map((email) => (
                  <div key={email} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#F5EEDB]">{email}</span>
                    <span className="text-[11px] uppercase tracking-[0.12em] text-[#D4AF37]">
                      Primary
                    </span>
                  </div>
                ))}
                {adminRecords.map((rec) => (
                  <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3">
                    <span className="text-[#F5EEDB]">{rec.email}</span>
                    <button
                      type="button"
                      onClick={() => void onRemoveAdmin(rec.id)}
                      aria-label={`Remove admin ${rec.email}`}
                      className="p-1.5 text-[#C8BCA2] hover:text-[#F5A8A3] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* External Serverless Importer Endpoint Configuration */}
            <div className="deco-frame bg-[#15120D] p-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-2xl font-semibold deco-gold-text">
                    Facebook Importer Service
                  </h2>
                  <DecoDivider />
                </div>
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#F3DE9D]">
                  {importerServiceUrl ? 'Connected' : 'Local / Not connected'}
                </span>
              </div>

              <p className="text-xs text-[#C8BCA2] leading-relaxed">
                Paste your free Cloudflare Worker URL once so automatic Facebook event &amp; cover import works directly on{' '}
                <span className="text-[#F5EEDB]">swinghavendanceclub.com</span> with no code edits or rebuilds.
              </p>

              <form onSubmit={handleSaveImporterSubmit} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={importerUrlInput}
                  onChange={(e) => setImporterUrlInput(e.target.value)}
                  placeholder="https://swing-stuff.yourname.workers.dev"
                  aria-label="Facebook Importer Service URL"
                  className="flex-1 px-3.5 py-2 text-sm bg-[#0B0A08] border border-[#D4AF37]/35 text-[#F5EEDB] placeholder:text-[#7D7461]"
                />
                <button
                  type="submit"
                  disabled={isSavingImporter}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  {isSavingImporter && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                  {isSavingImporter ? 'Saving...' : 'Save URL'}
                </button>
              </form>

              {importerSaveMsg && (
                <p className="text-xs text-[#A8E6C3]" role="status">
                  {importerSaveMsg}
                </p>
              )}
              {importerSaveErr && (
                <p className="text-xs text-[#F5A8A3]" role="alert">
                  {importerSaveErr}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
