import { RoutePath } from '../data/siteData';

export const GA_MEASUREMENT_ID = 'G-9Z7TGX4906';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackPageView(path: RoutePath, title: string): void {
  // Exclude organizer-only area from visitor traffic stats
  if (path === '/admin') return;
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;

  try {
    window.gtag('event', 'page_view', {
      page_path: path,
      page_title: title,
      page_location: window.location.href,
    });
  } catch {
    // Ignore analytics errors so user actions are never blocked
  }
}

export function trackInteraction(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;

  try {
    window.gtag('event', eventName, params ?? {});
  } catch {
    // Ignore analytics errors
  }
}
