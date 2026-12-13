import {
  deriveFallbackEventFromUrl,
  formatPartsFromDate,
  type ImportedEventData,
} from '../src/utils/eventLinkParser.ts';

export interface FirebaseRuntimeConfig {
  apiKey?: string;
  projectId?: string;
  firestoreDatabaseId?: string;
}

export interface ImporterSecurityOptions {
  firebaseConfig: FirebaseRuntimeConfig | null;
  checkHostSecurity?: (url: URL) => Promise<void>;
  maxHtmlBytes?: number;
  maxImageBytes?: number;
  timeoutMs?: number;
}

const BOOTSTRAPPED_ADMIN_EMAILS = new Set([
  'swinghaven2024@gmail.com',
  'kyle@swinghavendanceclub.com',
]);

const APPROVED_FACEBOOK_PAGE_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'mbasic.facebook.com',
  'web.facebook.com',
  'fb.me',
  'fb.com',
]);

const MAX_REDIRECT_HOPS = 5;
const RATE_WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const adminRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function isApprovedFacebookPageHost(hostname: string): boolean {
  return APPROVED_FACEBOOK_PAGE_HOSTS.has(hostname.trim().toLowerCase());
}

export function isApprovedCoverImageHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (APPROVED_FACEBOOK_PAGE_HOSTS.has(host)) return true;
  if (host === 'fbsbx.com' || host.endsWith('.fbsbx.com')) return true;
  if (host === 'fbcdn.net' || host.endsWith('.fbcdn.net')) return true;
  return false;
}

function isDisallowedHostnameOrIp(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localhost')
  ) {
    return true;
  }
  // Reject raw IPv4 or bracketed IPv6 literals
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return true;
  }
  return false;
}

export async function assertSafeFacebookUrl(
  rawUrl: string,
  kind: 'page' | 'image',
  checkHostSecurity?: (url: URL) => Promise<void>
): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only https:// Facebook URLs are supported.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URLs with embedded credentials are not allowed.');
  }
  if (parsed.port && parsed.port !== '443' && parsed.port !== '80') {
    throw new Error('Non-standard URL ports are not allowed.');
  }
  if (parsed.protocol === 'http:') {
    parsed.protocol = 'https:';
  }
  if (isDisallowedHostnameOrIp(parsed.hostname)) {
    throw new Error('Local or numeric IP hosts are not allowed.');
  }

  const hostOk =
    kind === 'page'
      ? isApprovedFacebookPageHost(parsed.hostname)
      : isApprovedCoverImageHost(parsed.hostname);
  if (!hostOk) {
    throw new Error(
      kind === 'page'
        ? 'Only official Facebook event and Facebook share links (facebook.com, fb.me, fb.com) are supported.'
        : 'Cover image redirects must remain on approved Facebook CDN hosts.'
    );
  }

  if (checkHostSecurity) {
    await checkHostSecurity(parsed);
  }
  return parsed;
}

async function readResponseBytesBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get('content-length') || '0');
  if (declared > maxBytes) {
    throw new Error(`Remote response exceeds ${maxBytes} byte limit.`);
  }

  if (!response.body) {
    const ab = await response.arrayBuffer();
    if (ab.byteLength > maxBytes) {
      throw new Error(`Remote response exceeds ${maxBytes} byte limit.`);
    }
    return new Uint8Array(ab);
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error(`Remote response exceeds ${maxBytes} byte limit.`);
    }
    chunks.push(value);
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function fetchWithValidatedRedirects(
  initialUrl: URL,
  kind: 'page' | 'image',
  headers: Record<string, string>,
  timeoutMs: number,
  checkHostSecurity?: (url: URL) => Promise<void>
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    const resp = await fetch(currentUrl.toString(), {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (resp.status >= 300 && resp.status < 400) {
      const location = resp.headers.get('location');
      if (!location) {
        return { response: resp, finalUrl: currentUrl.toString() };
      }
      const nextRaw = new URL(location, currentUrl).toString();
      currentUrl = await assertSafeFacebookUrl(nextRaw, kind, checkHostSecurity);
      continue;
    }

    return { response: resp, finalUrl: currentUrl.toString() };
  }

  throw new Error('Too many redirects while resolving Facebook link.');
}

async function checkFirestoreAdminDoc(
  projectId: string,
  databaseId: string,
  docId: string,
  idToken: string
): Promise<boolean> {
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/admins/${encodeURIComponent(docId)}`;
    const resp = await fetch(url, {
      headers: { Authorization: `Bearer ${idToken}` },
      signal: AbortSignal.timeout(5000),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

export async function verifyFirebaseAdminRequest(
  authHeader: string | null | undefined,
  cfg: FirebaseRuntimeConfig | null
): Promise<{ ok: true; uid: string; email: string } | { ok: false; status: number; error: string }> {
  if (!cfg?.apiKey) {
    return { ok: false, status: 500, error: 'Firebase authentication configuration is missing.' };
  }
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Verified admin sign-in is required.' };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }

  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!resp.ok) {
      return { ok: false, status: 401, error: 'Admin sign-in token expired or is invalid.' };
    }
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean; email?: string }>;
    };
    const user = data.users?.[0];
    if (!user || user.emailVerified !== true || !user.email || !user.localId) {
      return { ok: false, status: 401, error: 'Verified Google email is required.' };
    }

    const lowerEmail = user.email.trim().toLowerCase();
    if (BOOTSTRAPPED_ADMIN_EMAILS.has(lowerEmail)) {
      return { ok: true, uid: user.localId, email: lowerEmail };
    }

    if (cfg.projectId && cfg.firestoreDatabaseId) {
      const emailKey = lowerEmail.replace(/[^a-z0-9_-]/g, '_');
      if (await checkFirestoreAdminDoc(cfg.projectId, cfg.firestoreDatabaseId, emailKey, idToken)) {
        return { ok: true, uid: user.localId, email: lowerEmail };
      }
      if (await checkFirestoreAdminDoc(cfg.projectId, cfg.firestoreDatabaseId, user.localId, idToken)) {
        return { ok: true, uid: user.localId, email: lowerEmail };
      }
    }

    return { ok: false, status: 403, error: 'Your account is not on the Swing Haven admin allowlist.' };
  } catch {
    return { ok: false, status: 502, error: 'Could not verify administrator credentials.' };
  }
}

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const existing = adminRateBuckets.get(uid);
  if (!existing || now > existing.resetAt) {
    adminRateBuckets.set(uid, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (existing.count >= MAX_REQUESTS_PER_WINDOW) {
    return false;
  }
  existing.count += 1;
  return true;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMetaTag(html: string, key: string): string {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${escaped}["']`, 'i'),
  ];
  for (const regex of patterns) {
    const match = html.match(regex);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1]);
    }
  }
  return '';
}

function extractTitleTag(html: string): string {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1]) : '';
}

function extractCanonicalLink(html: string): string {
  const m1 = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
  if (m1?.[1]) return decodeHtmlEntities(m1[1]);
  const m2 = html.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["']/i);
  return m2?.[1] ? decodeHtmlEntities(m2[1]) : '';
}

function extractEventIdFromUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl) return null;
  const pathMatch = rawUrl.match(/\/events\/(?:[^/?#]+\/[^/?#]+\/)?(\d{6,30})/);
  if (pathMatch?.[1]) return pathMatch[1];
  const queryMatch = rawUrl.match(/[?&]event_id=(\d{6,30})/);
  return queryMatch?.[1] ?? null;
}

function isGenericFacebookAssetUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return true;
  const lower = rawUrl.toLowerCase();
  return (
    lower.includes('/rsrc.php') ||
    lower.includes('fb_icon') ||
    lower.includes('facebook.com/images/') ||
    lower.includes('/assets/brand/event-cover-coop')
  );
}

interface JsonLdNode {
  '@type'?: string | string[];
  '@graph'?: JsonLdNode[];
  name?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  image?: string | string[] | { url?: string };
  location?: {
    name?: string;
    address?:
      | string
      | {
          streetAddress?: string;
          addressLocality?: string;
          addressRegion?: string;
          postalCode?: string;
        };
  };
}

function findJsonLdEvent(node: unknown): JsonLdNode | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findJsonLdEvent(item);
      if (found) return found;
    }
    return null;
  }
  const obj = node as JsonLdNode;
  const types = Array.isArray(obj['@type']) ? obj['@type'] : obj['@type'] ? [obj['@type']] : [];
  if (types.some((t) => typeof t === 'string' && t.toLowerCase().includes('event'))) {
    return obj;
  }
  if (Array.isArray(obj['@graph'])) {
    return findJsonLdEvent(obj['@graph']);
  }
  return null;
}

function extractJsonLdEvent(html: string): JsonLdNode | null {
  const scriptRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      const eventNode = findJsonLdEvent(parsed);
      if (eventNode) return eventNode;
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

interface FacebookRelayEventData {
  name?: string;
  dayTimeSentence?: string;
  startTimestamp?: number;
  endTimestamp?: number;
  venue?: string;
  address?: string;
  description?: string;
  coverMediaId?: string;
  coverDirectUrl?: string;
  lockedFromTarget?: boolean;
}

function normalizeUnicodeSpaces(input: string): string {
  return input.replace(/[\u202f\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseFacebookDayTimeSentence(sentence: string): {
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
  timeRange: string;
} | null {
  const clean = normalizeUnicodeSpaces(sentence);
  const atSplit = clean.split(/\s+at\s+/i);
  const datePart = atSplit[0]?.trim() || '';
  const rawTimePart = atSplit.slice(1).join(' at ').trim();

  const m = datePart.match(/^(?:([A-Za-z]+),\s*)?([A-Za-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?/);
  if (!m) return null;

  const year = m[4] ? Number(m[4]) : new Date().getFullYear();
  const monthToken = m[2];
  const dayInt = Number(m[3]);
  const parsedDate = new Date(`${monthToken} ${dayInt}, ${year} 12:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return null;

  const parts = formatPartsFromDate(parsedDate);
  const timeRange = rawTimePart
    .replace(/\s+(?:EST|EDT|CST|CDT|MST|MDT|PST|PDT|UTC|GMT|[A-Z]{2,5})$/, '')
    .trim();

  return {
    monthAbbr: parts.monthAbbr,
    dayNum: parts.dayNum,
    weekdayAbbr: parts.weekdayAbbr,
    fullDate: parts.fullDate,
    timeRange: timeRange || parts.timeRange,
  };
}

function parseDateFromOgDescription(desc: string): {
  monthAbbr: string;
  dayNum: string;
  weekdayAbbr: string;
  fullDate: string;
} | null {
  const m = desc.match(/\bon\s+(?:[A-Za-z]+,\s+)?([A-Za-z]+)\s+(\d{1,2})(?:,?\s*(\d{4}))/i);
  if (!m) return null;
  const parsedDate = new Date(`${m[1]} ${Number(m[2])}, ${Number(m[3])} 12:00:00`);
  if (Number.isNaN(parsedDate.getTime())) return null;
  const parts = formatPartsFromDate(parsedDate);
  return {
    monthAbbr: parts.monthAbbr,
    dayNum: parts.dayNum,
    weekdayAbbr: parts.weekdayAbbr,
    fullDate: parts.fullDate,
  };
}

function extractFacebookMediaId(urlOrUri: string | undefined): string | undefined {
  if (!urlOrUri) return undefined;
  const match = urlOrUri.match(/[?&]media_id=(\d{6,30})/);
  return match?.[1];
}

function extractCoverFromPhotoNode(photo: Record<string, unknown>): {
  coverMediaId?: string;
  coverDirectUrl?: string;
} {
  let coverMediaId: string | undefined;
  let coverDirectUrl: string | undefined;

  if (typeof photo.id === 'string' && /^\d{6,30}$/.test(photo.id)) {
    coverMediaId = photo.id;
  }

  const imageKeys = ['full_image', 'large_image', 'image', 'viewer_image', 'small_image'] as const;
  for (const key of imageKeys) {
    const imgObj = photo[key] as Record<string, unknown> | undefined;
    const uri = typeof imgObj?.uri === 'string' ? imgObj.uri : '';
    if (!uri) continue;
    if (!coverMediaId) {
      coverMediaId = extractFacebookMediaId(uri);
    }
    if (
      !coverDirectUrl &&
      /^https?:\/\//i.test(uri) &&
      !isGenericFacebookAssetUrl(uri) &&
      !uri.includes('lookaside.fbsbx.com/lookaside/crawler')
    ) {
      coverDirectUrl = uri;
    }
  }

  if (typeof photo.url === 'string' && !coverMediaId) {
    coverMediaId = extractFacebookMediaId(photo.url);
  }

  return { coverMediaId, coverDirectUrl };
}

function walkFacebookJson(node: unknown, targetEventId: string | null, out: FacebookRelayEventData): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walkFacebookJson(item, targetEventId, out);
    return;
  }

  const obj = node as Record<string, unknown>;
  const nodeUrl =
    (typeof obj.url === 'string' && obj.url) ||
    (typeof obj.event_url === 'string' && obj.event_url) ||
    (typeof obj.permalink === 'string' && obj.permalink) ||
    '';
  const urlEventId = extractEventIdFromUrl(nodeUrl);
  const directId =
    typeof obj.id === 'string' &&
    /^\d{6,30}$/.test(obj.id) &&
    (obj.__typename === 'Event' ||
      typeof obj.day_time_sentence === 'string' ||
      typeof obj.start_timestamp === 'number' ||
      typeof obj.event_place === 'object' ||
      typeof obj.cover_media_renderer === 'object')
      ? obj.id
      : null;
  const nodeEventId = urlEventId || directId;

  if (targetEventId && nodeEventId && nodeEventId !== targetEventId) {
    return;
  }

  const isTargetMatch = Boolean(
    targetEventId && (nodeEventId === targetEventId || nodeUrl.includes(targetEventId))
  );

  if (typeof obj.day_time_sentence === 'string' && obj.day_time_sentence.trim()) {
    const canWrite = isTargetMatch || (!out.lockedFromTarget && !out.dayTimeSentence);
    if (canWrite) {
      out.dayTimeSentence = obj.day_time_sentence;
      if (isTargetMatch) out.lockedFromTarget = true;
    }
    if (typeof obj.name === 'string' && obj.name.trim() && (isTargetMatch || !out.name)) {
      out.name = obj.name.trim();
    }
    if (typeof obj.start_timestamp === 'number' && (isTargetMatch || !out.startTimestamp)) {
      out.startTimestamp = obj.start_timestamp;
    }
    if (typeof obj.end_timestamp === 'number' && (isTargetMatch || !out.endTimestamp)) {
      out.endTimestamp = obj.end_timestamp;
    }
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName && (isTargetMatch || !out.venue)) out.venue = placeName;
    }
    const coverRenderer = obj.cover_media_renderer as Record<string, unknown> | undefined;
    const coverPhoto = coverRenderer?.cover_photo as Record<string, unknown> | undefined;
    const photo = coverPhoto?.photo as Record<string, unknown> | undefined;
    if (photo && typeof photo === 'object') {
      const extracted = extractCoverFromPhotoNode(photo);
      if (extracted.coverMediaId && (isTargetMatch || !out.coverMediaId)) {
        out.coverMediaId = extracted.coverMediaId;
      }
      if (extracted.coverDirectUrl && (isTargetMatch || !out.coverDirectUrl)) {
        out.coverDirectUrl = extracted.coverDirectUrl;
      }
    }
  }

  if (isTargetMatch) {
    out.lockedFromTarget = true;
    const coverRenderer = obj.cover_media_renderer as Record<string, unknown> | undefined;
    const coverPhoto = coverRenderer?.cover_photo as Record<string, unknown> | undefined;
    const photo = coverPhoto?.photo as Record<string, unknown> | undefined;
    if (photo && typeof photo === 'object') {
      const extracted = extractCoverFromPhotoNode(photo);
      if (extracted.coverMediaId) out.coverMediaId = extracted.coverMediaId;
      if (extracted.coverDirectUrl) out.coverDirectUrl = extracted.coverDirectUrl;
    }
  }

  const descObj = obj.event_description as Record<string, unknown> | undefined;
  if (
    descObj &&
    typeof descObj === 'object' &&
    typeof descObj.text === 'string' &&
    descObj.text.trim() &&
    (isTargetMatch || !out.description)
  ) {
    out.description = descObj.text.trim();
  }

  if (typeof obj.one_line_address === 'string' && obj.one_line_address.trim() && (isTargetMatch || !out.address)) {
    out.address = obj.one_line_address.trim();
    const place = obj.event_place as Record<string, unknown> | undefined;
    if (place && typeof place === 'object') {
      const placeName =
        (typeof place.name === 'string' && place.name.trim()) ||
        (typeof place.contextual_name === 'string' && place.contextual_name.trim()) ||
        '';
      if (placeName && (isTargetMatch || !out.venue)) out.venue = placeName;
    }
  }

  if (isTargetMatch && typeof obj.name === 'string' && obj.name.trim() && !out.name) {
    out.name = obj.name.trim();
  }
  if (isTargetMatch && typeof obj.start_timestamp === 'number' && !out.startTimestamp) {
    out.startTimestamp = obj.start_timestamp;
  }
  if (isTargetMatch && typeof obj.end_timestamp === 'number' && !out.endTimestamp) {
    out.endTimestamp = obj.end_timestamp;
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      walkFacebookJson(val, targetEventId, out);
    }
  }
}

function extractFacebookRelayEvent(
  html: string,
  sourceUrl: string,
  extraUrlCandidates: string[] = []
): FacebookRelayEventData | null {
  let targetEventId = extractEventIdFromUrl(sourceUrl);
  if (!targetEventId) {
    for (const candidate of extraUrlCandidates) {
      targetEventId = extractEventIdFromUrl(candidate);
      if (targetEventId) break;
    }
  }

  const scriptRegex = /<script[^>]+type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const collected: FacebookRelayEventData = {};
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      walkFacebookJson(parsed, targetEventId, collected);
    } catch {
      // Ignore non-event JSON blocks
    }
  }

  if (
    collected.name ||
    collected.dayTimeSentence ||
    collected.description ||
    collected.venue ||
    collected.address ||
    collected.startTimestamp ||
    collected.coverMediaId ||
    collected.coverDirectUrl
  ) {
    return collected;
  }
  return null;
}

function deriveSubtitleFromDescription(description: string, venue: string): string {
  const firstLine = description
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 6 && l.length <= 130);
  if (firstLine) return firstLine;
  if (venue && venue !== 'Swing Haven Venue') {
    return `${venue} — Swing Haven Social Dance`;
  }
  return 'Swing Haven — Lesson & Social Dance';
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function fetchImageAsDataUri(
  imageUrl: string,
  maxImageBytes: number,
  timeoutMs: number,
  checkHostSecurity?: (url: URL) => Promise<void>
): Promise<string | null> {
  try {
    const safeImgUrl = await assertSafeFacebookUrl(imageUrl, 'image', checkHostSecurity);
    const { response: upstream } = await fetchWithValidatedRedirects(
      safeImgUrl,
      'image',
      {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        Accept: 'image/webp,image/jpeg,image/png,image/*,*/*;q=0.8',
      },
      timeoutMs,
      checkHostSecurity
    );

    const rawContentType = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!upstream.ok || !rawContentType.startsWith('image/') || rawContentType === 'image/svg+xml') {
      return null;
    }

    const bytes = await readResponseBytesBounded(upstream, maxImageBytes);
    if (bytes.byteLength === 0) {
      return null;
    }

    const mime = rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;
    return `data:${mime};base64,${bytesToBase64(bytes)}`;
  } catch {
    return null;
  }
}

export async function parseAndHydrateFacebookEvent(
  html: string,
  originalSubmittedUrl: string,
  finalResolvedUrl: string,
  opts: {
    maxImageBytes: number;
    timeoutMs: number;
    checkHostSecurity?: (url: URL) => Promise<void>;
  }
): Promise<ImportedEventData> {
  const base = deriveFallbackEventFromUrl(originalSubmittedUrl);
  const result: ImportedEventData = {
    ...base,
    facebookUrl: originalSubmittedUrl,
    coverImage: '',
    detailsRetrieved: false,
    coverStatus: 'unavailable',
  };

  let foundLiveMeta = false;
  let extractedDate = false;
  let extractedVenue = false;

  const ogUrl = extractMetaTag(html, 'og:url');
  const canonicalUrl = extractCanonicalLink(html);
  const targetEventId =
    extractEventIdFromUrl(finalResolvedUrl) ||
    extractEventIdFromUrl(originalSubmittedUrl) ||
    extractEventIdFromUrl(ogUrl) ||
    extractEventIdFromUrl(canonicalUrl);

  const coverCandidateUrls: string[] = [];
  const queueCoverCandidate = (candidate: string | undefined) => {
    if (!candidate) return;
    if (!coverCandidateUrls.includes(candidate)) {
      coverCandidateUrls.push(candidate);
    }
  };

  const fbData = extractFacebookRelayEvent(html, finalResolvedUrl, [
    originalSubmittedUrl,
    ogUrl,
    canonicalUrl,
  ]);

  if (fbData) {
    if (fbData.name) {
      result.title = fbData.name.slice(0, 200);
      foundLiveMeta = true;
    }
    if (fbData.dayTimeSentence) {
      const dt = parseFacebookDayTimeSentence(fbData.dayTimeSentence);
      if (dt) {
        result.monthAbbr = dt.monthAbbr;
        result.dayNum = dt.dayNum;
        result.weekdayAbbr = dt.weekdayAbbr;
        result.fullDate = dt.fullDate;
        result.timeRange = dt.timeRange;
        extractedDate = true;
        foundLiveMeta = true;
      }
    } else if (fbData.startTimestamp) {
      const startParts = formatPartsFromDate(new Date(fbData.startTimestamp * 1000));
      result.monthAbbr = startParts.monthAbbr;
      result.dayNum = startParts.dayNum;
      result.weekdayAbbr = startParts.weekdayAbbr;
      result.fullDate = startParts.fullDate;
      result.timeRange = startParts.timeRange;
      if (fbData.endTimestamp && fbData.endTimestamp > fbData.startTimestamp) {
        const endParts = formatPartsFromDate(new Date(fbData.endTimestamp * 1000));
        result.timeRange = `${startParts.timeRange} – ${endParts.timeRange}`;
      }
      extractedDate = true;
      foundLiveMeta = true;
    }

    if (fbData.venue) {
      result.venue = fbData.venue.slice(0, 160);
      extractedVenue = true;
      foundLiveMeta = true;
    }
    if (fbData.address) {
      result.address = fbData.address.slice(0, 300);
      foundLiveMeta = true;
    } else if (extractedVenue && result.venue.toLowerCase().includes('crystal coop')) {
      result.address = '3400 W 53rd St, Anderson, IN 46011-9455, United States';
    } else if (extractedVenue) {
      result.address = 'Anderson, Indiana';
    }

    if (fbData.description) {
      result.description = fbData.description.slice(0, 1900);
      result.subtitle = deriveSubtitleFromDescription(fbData.description, result.venue).slice(0, 250);
      foundLiveMeta = true;
    } else if (extractedVenue) {
      result.subtitle = `${result.venue} — Swing Haven Event`.slice(0, 250);
    }

    if (fbData.coverDirectUrl) {
      queueCoverCandidate(fbData.coverDirectUrl);
    }
    if (fbData.coverMediaId) {
      queueCoverCandidate(`https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${fbData.coverMediaId}`);
    }
  }

  const jsonEvent = extractJsonLdEvent(html);
  if (jsonEvent) {
    if (typeof jsonEvent.name === 'string' && jsonEvent.name.trim() && !fbData?.name) {
      result.title = decodeHtmlEntities(jsonEvent.name).slice(0, 200);
      foundLiveMeta = true;
    }
    if (typeof jsonEvent.description === 'string' && jsonEvent.description.trim() && !fbData?.description) {
      result.description = decodeHtmlEntities(jsonEvent.description).slice(0, 1900);
      foundLiveMeta = true;
    }
    if (jsonEvent.startDate && !extractedDate) {
      const start = new Date(jsonEvent.startDate);
      if (!Number.isNaN(start.getTime())) {
        const parts = formatPartsFromDate(start);
        result.monthAbbr = parts.monthAbbr;
        result.dayNum = parts.dayNum;
        result.weekdayAbbr = parts.weekdayAbbr;
        result.fullDate = parts.fullDate;
        result.timeRange = parts.timeRange;
        if (jsonEvent.endDate) {
          const end = new Date(jsonEvent.endDate);
          if (!Number.isNaN(end.getTime())) {
            const endParts = formatPartsFromDate(end);
            result.timeRange = `${parts.timeRange} – ${endParts.timeRange}`;
          }
        }
        extractedDate = true;
        foundLiveMeta = true;
      }
    }
    if (jsonEvent.location?.name && !extractedVenue) {
      result.venue = decodeHtmlEntities(jsonEvent.location.name).slice(0, 160);
      extractedVenue = true;
      foundLiveMeta = true;
    }
    const addr = jsonEvent.location?.address;
    if (!fbData?.address) {
      if (typeof addr === 'string' && addr.trim()) {
        result.address = decodeHtmlEntities(addr).slice(0, 300);
      } else if (addr && typeof addr === 'object') {
        const addrParts = [addr.streetAddress, addr.addressLocality, addr.addressRegion, addr.postalCode]
          .filter(Boolean)
          .join(', ');
        if (addrParts) result.address = decodeHtmlEntities(addrParts).slice(0, 300);
      }
    }
    const img = jsonEvent.image;
    if (!fbData?.coverMediaId && !fbData?.coverDirectUrl) {
      if (typeof img === 'string' && img.startsWith('http')) {
        queueCoverCandidate(img);
      } else if (Array.isArray(img) && typeof img[0] === 'string' && img[0].startsWith('http')) {
        queueCoverCandidate(img[0]);
      } else if (img && typeof img === 'object' && !Array.isArray(img) && typeof img.url === 'string' && img.url.startsWith('http')) {
        queueCoverCandidate(img.url);
      }
    }
  }

  const ogTitle = extractMetaTag(html, 'og:title');
  const htmlTitle = extractTitleTag(html);
  const candidateTitle = ogTitle || htmlTitle;
  const genericWallTitles = ['log in', 'log into facebook', 'facebook', 'just a moment', 'access denied', 'error'];
  const isWallTitle =
    Boolean(candidateTitle) &&
    genericWallTitles.some((g) => candidateTitle.toLowerCase() === g || candidateTitle.toLowerCase().includes('log in'));

  const ogDesc = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
  const isLoginDesc = Boolean(ogDesc) && ogDesc.toLowerCase().includes('log in to facebook');
  const parsedOgDate = ogDesc && !isLoginDesc ? parseDateFromOgDescription(ogDesc) : null;
  const ogStartTime = extractMetaTag(html, 'event:start_time');

  // Ensure a general Facebook Page link (e.g. Page profile photo) cannot masquerade as an event cover
  const hasEventContext = Boolean(
    targetEventId ||
      fbData?.dayTimeSentence ||
      fbData?.startTimestamp ||
      fbData?.description ||
      jsonEvent ||
      ogStartTime ||
      parsedOgDate
  );

  if (candidateTitle && !isWallTitle && hasEventContext && !fbData?.name && !jsonEvent?.name) {
    result.title = candidateTitle.replace(/\s*\|\s*Facebook$/i, '').trim().slice(0, 200);
    foundLiveMeta = true;
  }

  if (ogDesc && !isLoginDesc && hasEventContext) {
    if (!fbData?.description && !jsonEvent?.description) {
      result.description = ogDesc.slice(0, 1900);
      foundLiveMeta = true;
    }
    if (!extractedDate && parsedOgDate) {
      result.monthAbbr = parsedOgDate.monthAbbr;
      result.dayNum = parsedOgDate.dayNum;
      result.weekdayAbbr = parsedOgDate.weekdayAbbr;
      result.fullDate = parsedOgDate.fullDate;
      extractedDate = true;
      foundLiveMeta = true;
    }
  }

  const isLoginWall = Boolean(!fbData && !jsonEvent && (isWallTitle || isLoginDesc));
  const ogUrlEventId = extractEventIdFromUrl(ogUrl);
  const ogMatchesOtherEvent = Boolean(targetEventId && ogUrlEventId && ogUrlEventId !== targetEventId);

  const ogImage = extractMetaTag(html, 'og:image');
  if (
    hasEventContext &&
    !isLoginWall &&
    !ogMatchesOtherEvent &&
    ogImage &&
    ogImage.startsWith('http') &&
    !isGenericFacebookAssetUrl(ogImage)
  ) {
    const mediaId = extractFacebookMediaId(ogImage);
    if (!fbData?.coverDirectUrl && !fbData?.coverMediaId) {
      if (mediaId) {
        queueCoverCandidate(`https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${mediaId}`);
      } else {
        queueCoverCandidate(ogImage);
      }
    }
  }

  if (ogStartTime && !extractedDate) {
    const start = new Date(ogStartTime);
    if (!Number.isNaN(start.getTime())) {
      const parts = formatPartsFromDate(start);
      result.monthAbbr = parts.monthAbbr;
      result.dayNum = parts.dayNum;
      result.weekdayAbbr = parts.weekdayAbbr;
      result.fullDate = parts.fullDate;
      result.timeRange = parts.timeRange;
      foundLiveMeta = true;
    }
  }

  let resolvedCoverDataUri: string | null = null;
  if (hasEventContext && !isLoginWall) {
    for (const candidate of coverCandidateUrls) {
      resolvedCoverDataUri = await fetchImageAsDataUri(
        candidate,
        opts.maxImageBytes,
        opts.timeoutMs,
        opts.checkHostSecurity
      );
      if (resolvedCoverDataUri) break;
    }
  }

  if (!hasEventContext) {
    result.coverImage = '';
    result.coverStatus = 'unavailable';
    result.detailsRetrieved = false;
    result.coverMessage =
      'That URL resolved to a Facebook page rather than an individual Facebook event. Paste the specific event URL (facebook.com/events/... or event share link).';
    result.sourceNote =
      'Could not identify an individual Facebook event from that link. Review the fields and paste a direct Facebook event URL.';
    return result;
  }

  if (resolvedCoverDataUri) {
    result.coverImage = resolvedCoverDataUri;
    result.coverStatus = 'retrieved';
    result.coverMessage = 'Event-specific cover artwork retrieved from Facebook.';
    foundLiveMeta = true;
  } else {
    result.coverImage = '';
    result.coverStatus = 'unavailable';
    result.coverMessage = isLoginWall
      ? 'Facebook returned a login wall and did not expose this event publicly. Upload the cover artwork manually or paste a direct image URL.'
      : 'Event details imported, but the cover image could not be retrieved from Facebook. Upload the cover artwork manually or paste a direct image URL.';
  }

  result.detailsRetrieved = foundLiveMeta;
  if (foundLiveMeta) {
    result.sourceNote = resolvedCoverDataUri
      ? 'Imported event title, schedule, venue, description, and cover artwork from Facebook.'
      : 'Imported event text details, but the cover image could not be retrieved automatically.';
  } else {
    result.sourceNote =
      'Facebook did not expose public metadata for this link. Review the fields and upload the cover image below.';
  }

  return result;
}

export async function handleFacebookEventImport(
  rawUrl: string,
  authHeader: string | null | undefined,
  options: ImporterSecurityOptions
): Promise<{ status: number; body: Record<string, unknown> }> {
  const authResult = await verifyFirebaseAdminRequest(authHeader, options.firebaseConfig);
  if (authResult.ok === false) {
    return { status: authResult.status, body: { error: authResult.error } };
  }

  if (!checkRateLimit(authResult.uid)) {
    return { status: 429, body: { error: 'Too many event import requests. Please wait a minute and try again.' } };
  }

  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { status: 400, body: { error: 'Please provide a valid Facebook event URL.' } };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let safeUrl: URL;
  try {
    safeUrl = await assertSafeFacebookUrl(withProtocol, 'page', options.checkHostSecurity);
  } catch (err) {
    return {
      status: 400,
      body: { error: err instanceof Error ? err.message : 'Invalid Facebook event URL.' },
    };
  }

  const maxHtmlBytes = options.maxHtmlBytes ?? 2_500_000;
  const maxImageBytes = options.maxImageBytes ?? 3_000_000;
  const timeoutMs = options.timeoutMs ?? 8000;

  try {
    const { response, finalUrl } = await fetchWithValidatedRedirects(
      safeUrl,
      'page',
      {
        'User-Agent': 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
        Accept: 'text/html,application/xhtml+xml',
      },
      timeoutMs,
      options.checkHostSecurity
    );

    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('text/html')) {
      const htmlBytes = await readResponseBytesBounded(response, maxHtmlBytes);
      const html = new TextDecoder('utf-8', { fatal: false }).decode(htmlBytes);
      const parsed = await parseAndHydrateFacebookEvent(html, safeUrl.toString(), finalUrl, {
        maxImageBytes,
        timeoutMs,
        checkHostSecurity: options.checkHostSecurity,
      });
      return { status: 200, body: parsed as unknown as Record<string, unknown> };
    }
  } catch {
    // Graceful honest fallback when remote fetch fails or is blocked
  }

  const fallback = deriveFallbackEventFromUrl(safeUrl.toString());
  return {
    status: 200,
    body: {
      ...fallback,
      coverImage: '',
      detailsRetrieved: false,
      coverStatus: 'unavailable',
      coverMessage:
        'Could not retrieve the Facebook cover image for that link. Upload the artwork manually or paste a direct image URL below.',
      sourceNote:
        'Could not read live details from Facebook for that link. Review the fields and upload the cover image below.',
    },
  };
}
