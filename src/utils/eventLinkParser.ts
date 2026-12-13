export type CoverRetrievalStatus =
  | 'retrieved'
  | 'unavailable'
  | 'static_host_unsupported'
  | 'not_attempted';

export interface ImportedEventData {
  title: string;
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
  timeRange: string;
  venue: string;
  address: string;
  subtitle: string;
  description: string;
  coverImage: string;
  facebookUrl: string;
  sourceNote?: string;
  detailsRetrieved?: boolean;
  coverStatus?: CoverRetrievalStatus;
  coverMessage?: string;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function titleCaseSegment(slug: string): string {
  const cleaned = decodeURIComponent(slug)
    .replace(/[-_+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned
    .split(' ')
    .map((word) => {
      const lower = word.toLowerCase();
      if (['at', 'the', 'and', 'of', 'in', 'on', 'for', 'with', 'to'].includes(lower)) {
        return lower;
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ')
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

export function formatPartsFromDate(
  dateInput: Date,
  timeZone: string = 'America/Indiana/Indianapolis'
): {
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
  timeRange: string;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).formatToParts(dateInput);

    const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value || '';
    const weekdayFull = get('weekday');
    const monthFull = get('month');
    const dayRaw = get('day');
    const year = get('year');
    const hour = get('hour');
    const minute = get('minute');
    const dayPeriod = get('dayPeriod').toUpperCase();

    const monthShortParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
    }).formatToParts(dateInput);
    const weekdayShortParts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    }).formatToParts(dateInput);

    const monthAbbr = monthShortParts.find((p) => p.type === 'month')?.value || monthFull.slice(0, 3);
    const weekdayAbbr =
      weekdayShortParts.find((p) => p.type === 'weekday')?.value || weekdayFull.slice(0, 3);
    const dayNum = String(dayRaw).padStart(2, '0');
    const timeStr = hour && minute && dayPeriod ? `${hour}:${minute} ${dayPeriod}` : '';

    return {
      monthAbbr,
      dayNum,
      weekdayAbbr,
      fullDate: `${weekdayFull}, ${monthFull} ${dayRaw}, ${year}`,
      timeRange: timeStr || '7:00 PM – 9:00 PM',
    };
  } catch {
    const monthIdx = dateInput.getMonth();
    const day = dateInput.getDate();
    const weekdayIdx = dateInput.getDay();
    const year = dateInput.getFullYear();

    const hours = dateInput.getHours();
    const minutes = dateInput.getMinutes();
    let timeStr = '';
    if (hours !== 0 || minutes !== 0) {
      const suffix = hours >= 12 ? 'PM' : 'AM';
      const hour12 = hours % 12 === 0 ? 12 : hours % 12;
      const minStr = String(minutes).padStart(2, '0');
      timeStr = `${hour12}:${minStr} ${suffix}`;
    }

    return {
      monthAbbr: MONTHS_SHORT[monthIdx],
      dayNum: String(day).padStart(2, '0'),
      weekdayAbbr: WEEKDAYS_SHORT[weekdayIdx],
      fullDate: `${WEEKDAYS_FULL[weekdayIdx]}, ${MONTHS_FULL[monthIdx]} ${day}, ${year}`,
      timeRange: timeStr || '7:00 PM – 9:00 PM',
    };
  }
}

export function getNextTuesdayDate(): Date {
  const d = new Date();
  const diff = (2 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  d.setHours(19, 0, 0, 0);
  return d;
}

export function deriveFallbackEventFromUrl(rawUrl: string): ImportedEventData {
  const trimmed = rawUrl.trim();
  const nextTue = formatPartsFromDate(getNextTuesdayDate());

  let parsed: URL | null = null;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    parsed = null;
  }

  const normalizedUrl = parsed ? parsed.toString() : trimmed;
  const host = parsed ? parsed.hostname.replace(/^www\./, '').replace(/^m\./, '') : 'event link';
  const segments = parsed
    ? parsed.pathname
        .split('/')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];

  let extractedTitle = '';
  let extractedVenue = '';

  if (parsed && host.includes('facebook.com')) {
    const eventsIdx = segments.findIndex((s) => s.toLowerCase() === 'events');
    if (eventsIdx !== -1) {
      const after = segments.slice(eventsIdx + 1).filter((s) => !/^\d{6,}$/.test(s));
      if (after.length >= 2) {
        extractedVenue = titleCaseSegment(after[0]);
        extractedTitle = titleCaseSegment(after[1]);
      } else if (after.length === 1) {
        extractedTitle = titleCaseSegment(after[0]);
      }
    }
  } else if (parsed && host.includes('eventbrite.')) {
    const eIdx = segments.findIndex((s) => s.toLowerCase() === 'e');
    const slug = eIdx !== -1 && segments[eIdx + 1] ? segments[eIdx + 1] : segments[segments.length - 1];
    if (slug) {
      extractedTitle = titleCaseSegment(slug.replace(/-(tickets|registration)?-?\d+$/i, ''));
    }
  } else if (segments.length > 0) {
    const meaningful = [...segments]
      .reverse()
      .find((s) => !/^\d+$/.test(s) && !['events', 'event', 'e', 'share'].includes(s.toLowerCase()));
    if (meaningful) {
      extractedTitle = titleCaseSegment(meaningful.replace(/\.[a-z0-9]{2,5}$/i, ''));
    }
  }

  const title = extractedTitle || `Swing Haven Event (${host})`;
  const venue = extractedVenue || 'Swing Haven Venue';
  const address = venue.toLowerCase().includes('crystal coop')
    ? '3400 W 53rd St, Anderson, IN 46011-9455, United States'
    : 'Anderson, Indiana';

  return {
    title,
    monthAbbr: nextTue.monthAbbr,
    dayNum: nextTue.dayNum,
    weekdayAbbr: nextTue.weekdayAbbr,
    fullDate: nextTue.fullDate,
    timeRange: nextTue.timeRange,
    venue,
    address,
    subtitle: `Swing Haven — Lesson & Social Dance`,
    description: `Event details linked from ${normalizedUrl}. Click the event link button for full schedule, updates, and RSVP details.`,
    coverImage: '',
    facebookUrl: normalizedUrl,
    sourceNote: `Created from link details (${host})`,
    detailsRetrieved: false,
    coverStatus: 'not_attempted',
  };
}

function resolveMonthIndex(token: string): number {
  const short = token.trim().slice(0, 3).toLowerCase();
  return MONTHS_SHORT.findIndex((m) => m.toLowerCase() === short);
}

function parseClockToken(token: string): { hour: number; minute: number } | null {
  const m = token.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = m[2] ? Number(m[2]) : 0;
  const period = m[3]?.toUpperCase();
  if (Number.isNaN(hour) || Number.isNaN(minute) || minute > 59) return null;

  if (period === 'PM') {
    if (hour < 12) hour += 12;
  } else if (period === 'AM') {
    if (hour === 12) hour = 0;
  } else if (hour >= 1 && hour <= 11) {
    // Unmarked evening dance hours (e.g. "7:00 – 9:00") default to PM for 5..11
    if (hour >= 5) hour += 12;
  }
  if (hour > 23) return null;
  return { hour, minute };
}

function indianaWallClockToUtcMs(
  year: number,
  monthIdx: number,
  day: number,
  hour: number,
  minute: number
): number {
  const guess = Date.UTC(year, monthIdx, day, hour, minute, 0);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Indiana/Indianapolis',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hour12: false,
    }).formatToParts(new Date(guess));

    const getNum = (t: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((p) => p.type === t)?.value || 0);
    const renderedHour = getNum('hour') % 24;
    const renderedUtc = Date.UTC(
      getNum('year'),
      getNum('month') - 1,
      getNum('day'),
      renderedHour,
      getNum('minute'),
      0
    );
    return guess + (guess - renderedUtc);
  } catch {
    // Fallback EST (-05:00)
    return guess + 5 * 60 * 60 * 1000;
  }
}

export function getEventTimeBoundsMs(event: {
  fullDate: string;
  monthAbbr?: string;
  dayNum?: string;
  timeRange?: string;
}): { startMs: number; endMs: number } | null {
  let year: number | null = null;
  let monthIdx = -1;
  let day = -1;

  const isoMatch = event.fullDate.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    year = Number(isoMatch[1]);
    monthIdx = Number(isoMatch[2]) - 1;
    day = Number(isoMatch[3]);
  } else {
    const textMatch = event.fullDate
      .trim()
      .match(/(?:[A-Za-z]+,\s*)?([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?/i);
    if (textMatch) {
      monthIdx = resolveMonthIndex(textMatch[1]);
      day = Number(textMatch[2]);
      year = textMatch[3] ? Number(textMatch[3]) : new Date().getFullYear();
    } else if (event.monthAbbr && event.dayNum) {
      const mIdx = resolveMonthIndex(event.monthAbbr);
      const dNum = Number(event.dayNum);
      if (mIdx !== -1 && !Number.isNaN(dNum) && dNum >= 1 && dNum <= 31) {
        monthIdx = mIdx;
        day = dNum;
        year = new Date().getFullYear();
      }
    }
  }

  if (year === null || monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) {
    return null;
  }

  const timeTokens = (event.timeRange || '').match(/\d{1,2}(?::\d{2})?\s*(?:AM|PM)?/gi) || [];
  const parsedTimes = timeTokens
    .map(parseClockToken)
    .filter((t): t is { hour: number; minute: number } => t !== null);

  if (parsedTimes.length >= 2) {
    const startT = parsedTimes[0];
    const endT = parsedTimes[parsedTimes.length - 1];
    const startMs = indianaWallClockToUtcMs(year, monthIdx, day, startT.hour, startT.minute);
    let endMs = indianaWallClockToUtcMs(year, monthIdx, day, endT.hour, endT.minute);
    if (endMs <= startMs) {
      // Overnight event ending after midnight
      endMs += 24 * 60 * 60 * 1000;
    }
    return { startMs, endMs };
  }

  if (parsedTimes.length === 1) {
    const startT = parsedTimes[0];
    const startMs = indianaWallClockToUtcMs(year, monthIdx, day, startT.hour, startT.minute);
    return { startMs, endMs: startMs + 3 * 60 * 60 * 1000 };
  }

  const startMs = indianaWallClockToUtcMs(year, monthIdx, day, 19, 0);
  const endMs = indianaWallClockToUtcMs(year, monthIdx, day, 23, 59);
  return { startMs, endMs };
}

export function getEventStartTimestampMs(event: {
  fullDate: string;
  monthAbbr?: string;
  dayNum?: string;
  timeRange?: string;
}): number {
  return getEventTimeBoundsMs(event)?.startMs ?? Number.MAX_SAFE_INTEGER;
}

export function isEventFinished(
  event: {
    fullDate: string;
    monthAbbr?: string;
    dayNum?: string;
    timeRange?: string;
  },
  nowMs: number = Date.now()
): boolean {
  const bounds = getEventTimeBoundsMs(event);
  return bounds !== null && nowMs > bounds.endMs;
}
