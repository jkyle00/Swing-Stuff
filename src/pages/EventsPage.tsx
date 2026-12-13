import React from 'react';
import { Mail } from 'lucide-react';
import { RoutePath, SwingEvent } from '../data/siteData';
import { PageIntro } from '../components/DecoMotif';
import { EventCard } from '../components/EventCard';

interface EventsPageProps {
  events: SwingEvent[];
  onNavigate: (path: RoutePath) => void;
}

export function EventsPage({ events, onNavigate }: EventsPageProps) {
  return (
    <div>
      <PageIntro
        eyebrow="Events"
        title="Upcoming dances"
        description="Everything on the Swing Haven calendar, soonest first."
        action={
          <a
            href="/join"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/join');
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all whitespace-nowrap"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            Join the email list
          </a>
        }
      />

      <section className="mx-auto max-w-6xl px-4 py-12 sm:py-16">
        {events.length === 0 ? (
          <div className="deco-frame bg-[#15120D] p-10 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold deco-gold-text">
              New dates coming soon
            </h2>
            <p className="text-sm text-[#C8BCA2]">
              Join the email list to hear as soon as the next dance is announced.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
