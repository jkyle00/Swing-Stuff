import React, { useEffect, useState } from 'react';
import { Clock, ExternalLink, MapPin } from 'lucide-react';
import { SwingEvent } from '../data/siteData';
import { isCoopEventIdentity } from '../utils/coverImageUtils';
import { trackInteraction } from '../utils/analytics';
import { EventCoverPlaceholder } from './EventCoverPlaceholder';

export function EventCard({ event }: { event: SwingEvent }) {
  const isFacebook = /facebook\.com|fb\.me/i.test(event.facebookUrl);
  const rawCover = event.coverImage?.trim() || '';
  const isMisappliedLegacyCoopDefault =
    rawCover === '/src/assets/brand/event-cover-coop.jpg' &&
    !isCoopEventIdentity(event.id, event.title);
  const resolvedCover = isMisappliedLegacyCoopDefault ? '' : rawCover;

  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedCover]);

  const showPlaceholder = !resolvedCover || imgFailed;

  return (
    <article className="deco-frame bg-[#15120D] overflow-hidden flex flex-col">
      {/* Event Cover Photo */}
      <div className="relative h-40 sm:h-44 bg-[#0B0A08] overflow-hidden border-b border-[#D4AF37]/30 shrink-0">
        {showPlaceholder ? (
          <EventCoverPlaceholder />
        ) : (
          <img
            src={resolvedCover}
            alt={event.title}
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0B0A08]/75 via-transparent to-transparent pointer-events-none"
        />
        {/* Art Deco Gold Stepped Date Plaque */}
        <div className="absolute top-3 left-3 bg-[#0B0A08]/95 border border-[#D4AF37] p-0.5 shadow-lg">
          <div className="border border-[#D4AF37]/45 px-3 py-1.5 text-center text-[#F5EEDB] min-w-[54px]">
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#F3DE9D] leading-tight">
              {event.monthAbbr}
            </p>
            <p className="font-display text-xl font-semibold leading-none my-0.5 tabular-nums deco-gold-text">
              {event.dayNum}
            </p>
            <p className="text-[9px] uppercase tracking-[0.16em] text-[#C8BCA2] leading-tight">
              {event.weekdayAbbr}
            </p>
          </div>
        </div>
      </div>

      {/* Full Event Details (visible without needing Facebook) */}
      <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          <h3 className="font-display text-xl sm:text-2xl font-semibold deco-gold-text leading-snug">
            {event.title}
          </h3>

          <div className="space-y-1.5 text-xs sm:text-sm text-[#C8BCA2]">
            <p className="flex items-start gap-2 font-medium text-[#F5EEDB]">
              <Clock className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {event.fullDate} · {event.timeRange}
              </span>
            </p>
            <p className="flex items-start gap-2">
              <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                {event.venue}
                {event.address ? ` · ${event.address}` : ''}
              </span>
            </p>
          </div>

          <div className="pt-2.5 border-t border-[#D4AF37]/20 space-y-1.5">
            {event.subtitle && (
              <p className="text-xs sm:text-sm font-semibold text-[#F3DE9D]">{event.subtitle}</p>
            )}
            <p className="text-xs sm:text-sm text-[#E6DEC9]/90 leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          </div>
        </div>

        <div className="pt-1">
          <a
            href={event.facebookUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() =>
              trackInteraction('view_facebook_event', {
                event_title: event.title.slice(0, 100),
                event_venue: event.venue.slice(0, 100),
              })
            }
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
          >
            {isFacebook ? 'View on Facebook' : 'View event link'}
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
}
