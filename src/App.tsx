import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { EventsPage } from './pages/EventsPage';
import { LearnPage } from './pages/LearnPage';
import { LessonsPage } from './pages/LessonsPage';
import { HirePage } from './pages/HirePage';
import { VolunteersPage, VolunteerSubmission } from './pages/VolunteersPage';
import { ContactPage, ContactSubmission } from './pages/ContactPage';
import { JoinPage, EmailSubscriber } from './pages/JoinPage';
import { AdminPage, type AdminRecordEntry } from './pages/AdminPage';
import { INITIAL_EVENTS, RoutePath, SwingEvent } from './data/siteData';
import {
  ALLOWED_VOLUNTEER_ROLES,
  auth,
  BOOTSTRAPPED_ADMIN_EMAILS,
  db,
  EMAIL_PATTERN,
  emailToAdminKey,
  handleFirestoreError,
  isBootstrappedAdminUser,
  makeSafeDocId,
  OperationType,
  SCHEMA_LIMITS,
} from './firebase';
import { getEventStartTimestampMs, isEventFinished } from './utils/eventLinkParser';
import { applyRouteSeo } from './utils/seoManager';
import { trackPageView } from './utils/analytics';
import {
  EMPTY_NEWSLETTER_SETTINGS,
  isAllowedNewsletterUrl,
  submitNewsletterToGoogle,
  type NewsletterDestinationMode,
  type NewsletterSettings,
} from './utils/newsletterSubmit';

const VALID_PATHS: RoutePath[] = [
  '/',
  '/events',
  '/learn',
  '/lessons',
  '/hire',
  '/volunteers',
  '/contact',
  '/join',
  '/admin',
];

const BASE_PREFIX = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');

function normalizePath(pathname: string): RoutePath {
  let clean = pathname;
  if (BASE_PREFIX && clean.startsWith(BASE_PREFIX)) {
    clean = clean.slice(BASE_PREFIX.length) || '/';
  }
  clean = clean.replace(/\/+$/, '') || '/';
  return (VALID_PATHS.includes(clean as RoutePath) ? clean : '/') as RoutePath;
}

function formatCreatedAt(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    return value;
  }
  return new Date().toISOString();
}

export default function App() {
  const [currentPath, setCurrentPath] = useState<RoutePath>(() =>
    normalizePath(window.location.pathname)
  );

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [adminCheckDone, setAdminCheckDone] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [firestoreEvents, setFirestoreEvents] = useState<SwingEvent[]>([]);
  const [eventsLoaded, setEventsLoaded] = useState(false);
  const [eventsSeeded, setEventsSeeded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [subscribers, setSubscribers] = useState<EmailSubscriber[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerSubmission[]>([]);
  const [messages, setMessages] = useState<ContactSubmission[]>([]);
  const [adminRecords, setAdminRecords] = useState<AdminRecordEntry[]>([]);
  const [firestoreImporterUrl, setFirestoreImporterUrl] = useState('');
  const [newsletterSettings, setNewsletterSettings] = useState<NewsletterSettings>(
    EMPTY_NEWSLETTER_SETTINGS
  );

  const seedAttemptedRef = useRef(false);
  const autoCleanedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const handlePop = () => {
      setCurrentPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  // Auth Readiness Gate + Admin Role Check
  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        setIsAdmin(false);
        setAdminCheckDone(true);
        return;
      }

      if (isBootstrappedAdminUser(nextUser)) {
        setIsAdmin(true);
        setAdminCheckDone(true);
        return;
      }

      setAdminCheckDone(false);
      try {
        const uidSnap = await getDoc(doc(db, 'admins', nextUser.uid));
        if (!active) return;
        if (uidSnap.exists()) {
          setIsAdmin(true);
          setAdminCheckDone(true);
          return;
        }

        if (nextUser.email) {
          const emailKey = emailToAdminKey(nextUser.email);
          const emailSnap = await getDoc(doc(db, 'admins', emailKey));
          if (!active) return;
          setIsAdmin(emailSnap.exists());
        } else {
          setIsAdmin(false);
        }
      } catch (err) {
        if (!active) return;
        setIsAdmin(false);
        handleFirestoreError(err, OperationType.GET, 'admins');
      } finally {
        if (active) setAdminCheckDone(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Public Events Listener & Seed Sentinel Read
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const markerSnap = await getDoc(doc(db, 'meta', 'events_seeded'));
        if (active) {
          setEventsSeeded(markerSnap.exists());
        }
      } catch (err) {
        if (active) {
          handleFirestoreError(err, OperationType.GET, 'meta/events_seeded');
        }
      }
    })();

    const eventsQuery = query(
      collection(db, 'events'),
      orderBy('createdAt', 'asc'),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      eventsQuery,
      (snapshot) => {
        const loaded: SwingEvent[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            monthAbbr: String(data.monthAbbr ?? ''),
            dayNum: String(data.dayNum ?? ''),
            weekdayAbbr: String(data.weekdayAbbr ?? ''),
            title: String(data.title ?? ''),
            fullDate: String(data.fullDate ?? ''),
            timeRange: String(data.timeRange ?? ''),
            venue: String(data.venue ?? ''),
            address: String(data.address ?? ''),
            subtitle: String(data.subtitle ?? ''),
            description: String(data.description ?? ''),
            coverImage: String(data.coverImage ?? ''),
            facebookUrl: String(data.facebookUrl ?? ''),
          };
        });
        setFirestoreEvents(loaded);
        setEventsLoaded(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'events');
      }
    );

    const unsubNewsletter = onSnapshot(
      doc(db, 'settings', 'newsletter'),
      (snap) => {
        if (!snap.exists()) {
          setNewsletterSettings(EMPTY_NEWSLETTER_SETTINGS);
          return;
        }
        const data = snap.data();
        const rawMode = String(data.mode ?? 'unconfigured');
        const mode: NewsletterDestinationMode =
          rawMode === 'apps_script' ||
          rawMode === 'google_form_post' ||
          rawMode === 'google_form_embed'
            ? rawMode
            : 'unconfigured';
        const destinationUrl = String(data.destinationUrl ?? '').trim();
        if (mode === 'unconfigured' || !destinationUrl) {
          setNewsletterSettings(EMPTY_NEWSLETTER_SETTINGS);
          return;
        }
        setNewsletterSettings({
          mode,
          title: String(data.title ?? 'Swing Haven Contact List'),
          sheetId: String(data.sheetId ?? ''),
          sheetTab: String(data.sheetTab ?? ''),
          formId: String(data.formId ?? ''),
          destinationUrl,
          firstNameEntryId: String(data.firstNameEntryId ?? ''),
          lastNameEntryId: String(data.lastNameEntryId ?? ''),
          fullNameEntryId: String(data.fullNameEntryId ?? ''),
          emailEntryId: String(data.emailEntryId ?? ''),
          phoneEntryId: String(data.phoneEntryId ?? ''),
        });
      },
      (error) => {
        console.warn('Could not load newsletter destination settings:', error);
      }
    );

    return () => {
      active = false;
      unsubscribe();
      unsubNewsletter();
    };
  }, []);

  // Guarded one-time seed when an admin signs in to a fresh database
  useEffect(() => {
    if (!authReady || !isAdmin || !user || seedAttemptedRef.current) return;
    seedAttemptedRef.current = true;

    (async () => {
      try {
        const markerRef = doc(db, 'meta', 'events_seeded');
        const markerSnap = await getDoc(markerRef);
        if (markerSnap.exists()) {
          setEventsSeeded(true);
          return;
        }

        const existingEvents = await getDocs(query(collection(db, 'events'), limit(1)));
        const batch = writeBatch(db);

        if (
          existingEvents.empty &&
          INITIAL_EVENTS.length > 0 &&
          !isEventFinished(INITIAL_EVENTS[0])
        ) {
          const seedEvent = INITIAL_EVENTS[0];
          batch.set(doc(db, 'events', seedEvent.id), {
            monthAbbr: seedEvent.monthAbbr,
            dayNum: seedEvent.dayNum,
            weekdayAbbr: seedEvent.weekdayAbbr,
            title: seedEvent.title,
            fullDate: seedEvent.fullDate,
            timeRange: seedEvent.timeRange,
            venue: seedEvent.venue,
            address: seedEvent.address,
            subtitle: seedEvent.subtitle,
            description: seedEvent.description,
            coverImage: seedEvent.coverImage,
            facebookUrl: seedEvent.facebookUrl,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
          });
        }

        batch.set(markerRef, {
          seededBy: user.uid,
          createdAt: serverTimestamp(),
        });

        await batch.commit();
        setEventsSeeded(true);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'events');
      }
    })();
  }, [authReady, isAdmin, user?.uid]);

  // Admin-Only Listeners (PII isolated strictly behind verified admin state)
  useEffect(() => {
    if (!authReady || !isAdmin || !user) {
      setSubscribers([]);
      setVolunteers([]);
      setMessages([]);
      setAdminRecords([]);
      setFirestoreImporterUrl('');
      return;
    }

    const unsubSubs = onSnapshot(
      query(collection(db, 'subscribers'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        setSubscribers(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              firstName: String(data.firstName ?? ''),
              lastName: String(data.lastName ?? ''),
              email: String(data.email ?? ''),
              phone: String(data.phone ?? ''),
              createdAt: formatCreatedAt(data.createdAt),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'subscribers');
      }
    );

    const unsubVols = onSnapshot(
      query(collection(db, 'volunteers'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        setVolunteers(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              email: String(data.email ?? ''),
              phone: String(data.phone ?? ''),
              roles: Array.isArray(data.roles) ? data.roles.map(String) : [],
              notes: String(data.notes ?? ''),
              createdAt: formatCreatedAt(data.createdAt),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'volunteers');
      }
    );

    const unsubMsgs = onSnapshot(
      query(collection(db, 'contact_messages'), orderBy('createdAt', 'desc'), limit(100)),
      (snapshot) => {
        setMessages(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name ?? ''),
              email: String(data.email ?? ''),
              message: String(data.message ?? ''),
              createdAt: formatCreatedAt(data.createdAt),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'contact_messages');
      }
    );

    const unsubAdmins = onSnapshot(
      query(collection(db, 'admins'), orderBy('createdAt', 'desc'), limit(50)),
      (snapshot) => {
        setAdminRecords(
          snapshot.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              email: String(data.email ?? ''),
              addedBy: String(data.addedBy ?? ''),
              createdAt: formatCreatedAt(data.createdAt),
            };
          })
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'admins');
      }
    );

    const unsubImporter = onSnapshot(
      doc(db, 'settings', 'importer'),
      (snap) => {
        if (snap.exists()) {
          setFirestoreImporterUrl(String(snap.data().endpointUrl ?? '').trim());
        } else {
          setFirestoreImporterUrl('');
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, 'settings/importer');
      }
    );

    return () => {
      unsubSubs();
      unsubVols();
      unsubMsgs();
      unsubAdmins();
      unsubImporter();
    };
  }, [authReady, isAdmin, user?.uid]);

  // Automatically remove finished events from Firestore when an admin is signed in
  useEffect(() => {
    if (!authReady || !isAdmin || !user || firestoreEvents.length === 0) return;

    const finished = firestoreEvents.filter(
      (ev) => isEventFinished(ev, nowMs) && !autoCleanedIdsRef.current.has(ev.id)
    );
    if (finished.length === 0) return;

    finished.forEach((ev) => autoCleanedIdsRef.current.add(ev.id));

    (async () => {
      try {
        const batch = writeBatch(db);
        finished.forEach((ev) => {
          batch.delete(doc(db, 'events', ev.id));
        });
        await batch.commit();
      } catch (err) {
        finished.forEach((ev) => autoCleanedIdsRef.current.delete(ev.id));
        handleFirestoreError(err, OperationType.DELETE, 'events');
      }
    })();
  }, [authReady, isAdmin, user?.uid, firestoreEvents, nowMs]);

  const rawEvents: SwingEvent[] =
    firestoreEvents.length > 0 || (eventsLoaded && eventsSeeded)
      ? firestoreEvents
      : INITIAL_EVENTS;

  const events: SwingEvent[] = rawEvents
    .filter((ev) => !isEventFinished(ev, nowMs))
    .sort((a, b) => getEventStartTimestampMs(a) - getEventStartTimestampMs(b));

  useEffect(() => {
    applyRouteSeo(currentPath, events);
  }, [currentPath, events]);

  useEffect(() => {
    trackPageView(currentPath, document.title);
  }, [currentPath]);

  const navigate = (path: RoutePath) => {
    if (path !== currentPath) {
      const targetUrl = path === '/' ? BASE_PREFIX || '/' : `${BASE_PREFIX}${path}`;
      window.history.pushState({}, '', targetUrl);
      setCurrentPath(path);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJoinList = async (entry: Omit<EmailSubscriber, 'id' | 'createdAt'>) => {
    await submitNewsletterToGoogle(newsletterSettings, entry);
  };

  const handleSaveNewsletterSettings = async (next: NewsletterSettings) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required.');
    }
    const cleanUrl = next.destinationUrl.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.destinationUrl);
    if (!isAllowedNewsletterUrl(cleanUrl, next.mode)) {
      throw new Error('Please enter a valid Google Sheets Apps Script or Google Form URL.');
    }
    try {
      await setDoc(doc(db, 'settings', 'newsletter'), {
        mode: next.mode,
        title: next.title.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.title),
        sheetId: next.sheetId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.sheetId),
        sheetTab: next.sheetTab.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.sheetTab),
        formId: next.formId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.formId),
        destinationUrl: cleanUrl,
        firstNameEntryId: next.firstNameEntryId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.entryId),
        lastNameEntryId: next.lastNameEntryId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.entryId),
        fullNameEntryId: next.fullNameEntryId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.entryId),
        emailEntryId: next.emailEntryId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.entryId),
        phoneEntryId: next.phoneEntryId.trim().slice(0, SCHEMA_LIMITS.newsletterSettings.entryId),
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/newsletter');
    }
  };

  const handleDeleteSubscribers = async (ids: string[]) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required.');
    }
    if (ids.length === 0) return;
    try {
      const batch = writeBatch(db);
      for (const id of ids) {
        batch.delete(doc(db, 'subscribers', id));
      }
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, 'subscribers');
    }
  };

  const handleSubmitVolunteer = async (
    entry: Omit<VolunteerSubmission, 'id' | 'createdAt'>
  ) => {
    const id = makeSafeDocId('vol');
    const validRoles = entry.roles
      .filter((r) => (ALLOWED_VOLUNTEER_ROLES as readonly string[]).includes(r))
      .slice(0, 6);
    if (validRoles.length === 0) {
      throw new Error('Select at least one volunteer role.');
    }
    const payload = {
      name: entry.name.trim().slice(0, SCHEMA_LIMITS.volunteer.name),
      email: entry.email.trim().slice(0, SCHEMA_LIMITS.volunteer.email),
      phone: entry.phone.trim().slice(0, SCHEMA_LIMITS.volunteer.phone),
      roles: validRoles,
      notes: entry.notes.trim().slice(0, SCHEMA_LIMITS.volunteer.notes),
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'volunteers', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `volunteers/${id}`);
    }
  };

  const handleSubmitContact = async (entry: Omit<ContactSubmission, 'id' | 'createdAt'>) => {
    const id = makeSafeDocId('msg');
    const payload = {
      name: entry.name.trim().slice(0, SCHEMA_LIMITS.contactMessage.name),
      email: entry.email.trim().slice(0, SCHEMA_LIMITS.contactMessage.email),
      message: entry.message.trim().slice(0, SCHEMA_LIMITS.contactMessage.message),
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'contact_messages', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `contact_messages/${id}`);
    }
  };

  const handleAddEvent = async (ev: Omit<SwingEvent, 'id'>) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required to publish events.');
    }
    const id = makeSafeDocId('ev');
    const payload = {
      monthAbbr: ev.monthAbbr.trim().slice(0, SCHEMA_LIMITS.event.monthAbbr) || 'TBD',
      dayNum: ev.dayNum.trim().slice(0, SCHEMA_LIMITS.event.dayNum) || '01',
      weekdayAbbr: ev.weekdayAbbr.trim().slice(0, SCHEMA_LIMITS.event.weekdayAbbr) || 'Tue',
      title: ev.title.trim().slice(0, SCHEMA_LIMITS.event.title),
      fullDate: ev.fullDate.trim().slice(0, SCHEMA_LIMITS.event.fullDate),
      timeRange: ev.timeRange.trim().slice(0, SCHEMA_LIMITS.event.timeRange),
      venue: ev.venue.trim().slice(0, SCHEMA_LIMITS.event.venue),
      address: ev.address.trim().slice(0, SCHEMA_LIMITS.event.address),
      subtitle: ev.subtitle.trim().slice(0, SCHEMA_LIMITS.event.subtitle),
      description: ev.description.trim().slice(0, SCHEMA_LIMITS.event.description),
      coverImage: ev.coverImage.trim().slice(0, SCHEMA_LIMITS.event.coverImage),
      facebookUrl: ev.facebookUrl.trim().slice(0, SCHEMA_LIMITS.event.facebookUrl),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'events', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `events/${id}`);
    }
  };

  const handleUpdateEventCover = async (id: string, coverImage: string) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required to update event covers.');
    }
    const cleanCover = coverImage.trim();
    if (cleanCover.length > SCHEMA_LIMITS.event.coverImage) {
      throw new Error('Cover image exceeds maximum storage size. Please choose a smaller image.');
    }
    try {
      await updateDoc(doc(db, 'events', id), { coverImage: cleanCover });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `events/${id}`);
    }
  };

  const handleDeleteEvent = async (id: string) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required to remove events.');
    }
    try {
      await deleteDoc(doc(db, 'events', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `events/${id}`);
    }
  };

  const handleAddAdmin = async (emailRaw: string) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required.');
    }
    const normalized = emailRaw.trim().toLowerCase().slice(0, SCHEMA_LIMITS.admin.email);
    if (!EMAIL_PATTERN.test(normalized)) {
      throw new Error('Please enter a valid email address.');
    }
    if ((BOOTSTRAPPED_ADMIN_EMAILS as readonly string[]).includes(normalized)) {
      throw new Error('That email is already a primary club admin.');
    }
    const adminKey = emailToAdminKey(normalized);
    if (!adminKey) {
      throw new Error('Invalid email format.');
    }
    try {
      await setDoc(doc(db, 'admins', adminKey), {
        email: normalized,
        addedBy: (user.email || user.uid).slice(0, SCHEMA_LIMITS.admin.addedBy),
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `admins/${adminKey}`);
    }
  };

  const handleRemoveAdmin = async (id: string) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required.');
    }
    try {
      await deleteDoc(doc(db, 'admins', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${id}`);
    }
  };

  const handleSaveImporterUrl = async (rawUrl: string) => {
    if (!user || !isAdmin) {
      throw new Error('Admin sign-in is required.');
    }
    let cleaned = rawUrl
      .trim()
      .replace(/\/(?:api\/import-event|health)\/?$/i, '')
      .replace(/\/+$/, '');
    if (cleaned) {
      if (/^http:\/\//i.test(cleaned)) {
        cleaned = cleaned.replace(/^http:\/\//i, 'https://');
      } else if (!/^https:\/\//i.test(cleaned)) {
        cleaned = `https://${cleaned}`;
      }
      let parsed: URL;
      try {
        parsed = new URL(cleaned);
      } catch {
        throw new Error('Please enter a valid Worker URL (for example, https://swing-stuff.yourname.workers.dev).');
      }
      if (parsed.protocol !== 'https:' || !parsed.hostname.includes('.')) {
        throw new Error('The importer endpoint must be a valid https:// URL.');
      }
      cleaned = `${parsed.origin}${parsed.pathname.replace(/\/(?:api\/import-event|health)\/?$/i, '').replace(/\/+$/, '')}`;
      if (cleaned.length > SCHEMA_LIMITS.importerSettings.endpointUrl) {
        throw new Error('Importer URL is too long (maximum 300 characters).');
      }
    }

    try {
      await setDoc(doc(db, 'settings', 'importer'), {
        endpointUrl: cleaned,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/importer');
    }
  };

  const envImporterUrl = (import.meta.env.VITE_EVENT_IMPORT_URL || '')
    .trim()
    .replace(/\/api\/import-event\/?$/i, '')
    .replace(/\/+$/, '');
  const importerServiceUrl = firestoreImporterUrl || envImporterUrl;

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0A08] text-[#F5EEDB] deco-fluted-dark">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 deco-gold-gradient focus:px-4 focus:py-2"
      >
        Skip to content
      </a>

      <Navbar currentPath={currentPath} onNavigate={navigate} />

      <main id="main" className="flex-1">
        {currentPath === '/' && <HomePage events={events} onNavigate={navigate} />}
        {currentPath === '/events' && <EventsPage events={events} onNavigate={navigate} />}
        {currentPath === '/learn' && <LearnPage onNavigate={navigate} />}
        {currentPath === '/lessons' && <LessonsPage />}
        {currentPath === '/hire' && <HirePage />}
        {currentPath === '/volunteers' && (
          <VolunteersPage onSubmitVolunteer={handleSubmitVolunteer} />
        )}
        {currentPath === '/contact' && <ContactPage onSubmitContact={handleSubmitContact} />}
        {currentPath === '/join' && (
          <JoinPage
            newsletterSettings={newsletterSettings}
            onJoinList={handleJoinList}
          />
        )}
        {currentPath === '/admin' && (
          <AdminPage
            authReady={authReady}
            adminCheckDone={adminCheckDone}
            user={user}
            isAdmin={isAdmin}
            events={events}
            subscribers={subscribers}
            volunteers={volunteers}
            messages={messages}
            adminRecords={adminRecords}
            importerServiceUrl={importerServiceUrl}
            newsletterSettings={newsletterSettings}
            onSaveImporterUrl={handleSaveImporterUrl}
            onSaveNewsletterSettings={handleSaveNewsletterSettings}
            onDeleteSubscribers={handleDeleteSubscribers}
            onNavigate={navigate}
            onAddEvent={handleAddEvent}
            onUpdateEventCover={handleUpdateEventCover}
            onDeleteEvent={handleDeleteEvent}
            onAddAdmin={handleAddAdmin}
            onRemoveAdmin={handleRemoveAdmin}
          />
        )}
      </main>

      <Footer onNavigate={navigate} />
    </div>
  );
}
