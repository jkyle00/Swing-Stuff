import { LEARN_FAQS, RoutePath, SITE_INFO, SwingEvent } from '../data/siteData';
import { getEventTimeBoundsMs } from './eventLinkParser';

interface RouteSeoConfig {
  title: string;
  description: string;
  noindex?: boolean;
}

export const INDIANA_SERVICE_AREAS = [
  'Anderson, IN',
  'Muncie, IN',
  'Pendleton, IN',
  'Noblesville, IN',
  'Fishers, IN',
  'Carmel, IN',
  'Westfield, IN',
  'Indianapolis, IN',
  'Greenfield, IN',
  'New Castle, IN',
  'Kokomo, IN',
  'Marion, IN',
  'Richmond, IN',
  'Fort Wayne, IN',
] as const;

const ROUTE_SEO: Record<RoutePath, RouteSeoConfig> = {
  '/': {
    title: 'Swing Haven — Swing Dancing in Anderson & Indiana',
    description:
      'Social swing dances & beginner lessons in Anderson, IN. Welcoming dancers from Muncie, Indianapolis, Noblesville, Richmond & Fort Wayne.',
  },
  '/events': {
    title: 'Upcoming Swing Dances — Swing Haven Indiana',
    description:
      'Find upcoming swing dance nights & beginner lessons in Anderson, IN — easy drive from Muncie, Fishers, Noblesville, Indianapolis, Richmond & Fort Wayne.',
  },
  '/learn': {
    title: 'Learn Swing Dancing & Beginner Guide — Swing Haven',
    description:
      'Beginner guide to East Coast Swing, Lindy Hop, Charleston & Balboa in Indiana. Learn basic steps, etiquette & what to wear before your first dance.',
  },
  '/lessons': {
    title: 'Private & Group Swing Lessons — Swing Haven IN',
    description:
      'Book private, group, wedding, or date-night swing dance lessons in Anderson, Muncie, Noblesville, Indianapolis, Richmond & Fort Wayne with Swing Haven.',
  },
  '/hire': {
    title: 'Hire Swing Dancers in Indiana — Swing Haven',
    description:
      'Hire Swing Haven performers, beginner dance instructors, and social dancers for weddings, galas & events in Anderson, Indianapolis, Richmond & Fort Wayne.',
  },
  '/volunteers': {
    title: 'Volunteer with Swing Haven — Anderson, Indiana',
    description:
      'Help keep swing dancing thriving across Anderson and Central Indiana. Volunteer to greet guests, DJ, teach basics, or assist at upcoming Swing Haven dances.',
  },
  '/contact': {
    title: 'Contact Swing Haven — Central Indiana Swing Club',
    description:
      'Questions about upcoming dances, lessons, or hiring dancers? Contact Swing Haven in Anderson, serving Muncie, Indianapolis, Richmond & Fort Wayne.',
  },
  '/join': {
    title: 'Join Swing Haven Email List — Indiana Swing Dances',
    description:
      'Join the Swing Haven email list for upcoming swing dance announcements in Anderson, IN — serving Muncie, Noblesville, Indianapolis, Richmond & Fort Wayne.',
  },
  '/admin': {
    title: 'Organizer Area — Swing Haven',
    description: 'Swing Haven organizer area for club administrators.',
    noindex: true,
  },
};

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

function getPublicBaseOrigin(): string {
  const origin = window.location.origin;
  if (origin.includes('swinghavendanceclub.com')) {
    return 'https://swinghavendanceclub.com';
  }
  return origin;
}

function buildRouteJsonLd(
  path: RoutePath,
  events: SwingEvent[],
  canonicalUrl: string,
  baseOrigin: string
): Record<string, unknown> | null {
  const ogImageUrl = `${baseOrigin}/og-image.jpg`;

  if (path === '/' || path === '/events') {
    const eventSchemas = events.slice(0, 12).map((ev) => {
      const bounds = getEventTimeBoundsMs(ev);
      const imageUrl =
        ev.coverImage && /^https?:\/\//i.test(ev.coverImage) ? ev.coverImage : ogImageUrl;

      return {
        '@type': 'DanceEvent',
        name: ev.title,
        description: ev.description,
        ...(bounds
          ? {
              startDate: new Date(bounds.startMs).toISOString(),
              endDate: new Date(bounds.endMs).toISOString(),
            }
          : {}),
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        location: {
          '@type': 'Place',
          name: ev.venue,
          address: {
            '@type': 'PostalAddress',
            streetAddress: ev.address,
            addressRegion: 'IN',
            addressCountry: 'US',
          },
        },
        image: [imageUrl],
        url: ev.facebookUrl || canonicalUrl,
        organizer: {
          '@type': 'Organization',
          name: SITE_INFO.name,
          url: baseOrigin,
        },
      };
    });

    if (eventSchemas.length === 0) {
      return {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: ROUTE_SEO[path].title,
        description: ROUTE_SEO[path].description,
        url: canonicalUrl,
      };
    }

    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'Upcoming Swing Haven Dances',
      url: canonicalUrl,
      itemListElement: eventSchemas.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        item,
      })),
    };
  }

  if (path === '/learn') {
    return {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: LEARN_FAQS.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.a,
        },
      })),
    };
  }

  if (path === '/lessons') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'Swing Dance Lessons — Private, Group, Wedding & Date Night',
      serviceType: 'Swing Dance Instruction',
      description: ROUTE_SEO['/lessons'].description,
      url: canonicalUrl,
      provider: {
        '@type': 'Organization',
        name: SITE_INFO.name,
        email: SITE_INFO.email,
        url: baseOrigin,
      },
      areaServed: INDIANA_SERVICE_AREAS.map((city) => ({
        '@type': 'City',
        name: city,
      })),
    };
  }

  if (path === '/hire') {
    return {
      '@context': 'https://schema.org',
      '@type': 'Service',
      name: 'Hire Swing Dancers & Performances',
      serviceType: 'Event Entertainment & Swing Dance Performance',
      description: ROUTE_SEO['/hire'].description,
      url: canonicalUrl,
      provider: {
        '@type': 'Organization',
        name: SITE_INFO.name,
        email: SITE_INFO.email,
        url: baseOrigin,
      },
      areaServed: INDIANA_SERVICE_AREAS.map((city) => ({
        '@type': 'City',
        name: city,
      })),
    };
  }

  return null;
}

export function applyRouteSeo(path: RoutePath, events: SwingEvent[]): void {
  const cfg = ROUTE_SEO[path] || ROUTE_SEO['/'];
  const baseOrigin = getPublicBaseOrigin();
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  const ogImageUrl = `${baseOrigin}/og-image.jpg`;

  document.title = cfg.title;
  upsertCanonical(canonicalUrl);

  upsertMetaTag('name', 'description', cfg.description);
  upsertMetaTag(
    'name',
    'robots',
    cfg.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'
  );

  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:site_name', SITE_INFO.name);
  upsertMetaTag('property', 'og:url', canonicalUrl);
  upsertMetaTag('property', 'og:title', cfg.title);
  upsertMetaTag('property', 'og:description', cfg.description);
  upsertMetaTag('property', 'og:image', ogImageUrl);

  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', cfg.title);
  upsertMetaTag('name', 'twitter:description', cfg.description);
  upsertMetaTag('name', 'twitter:image', ogImageUrl);

  const scriptId = 'swing-haven-route-jsonld';
  const existing = document.getElementById(scriptId);
  const schemaData = cfg.noindex ? null : buildRouteJsonLd(path, events, canonicalUrl, baseOrigin);

  if (!schemaData) {
    existing?.remove();
    return;
  }

  const script = existing || document.createElement('script');
  script.id = scriptId;
  script.setAttribute('type', 'application/ld+json');
  script.textContent = JSON.stringify(schemaData);
  if (!existing) {
    document.head.appendChild(script);
  }
}
