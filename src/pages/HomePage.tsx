import React from 'react';
import {
  ArrowRight,
  GraduationCap,
  Mail,
  PartyPopper,
  Sparkles,
  Users,
} from 'lucide-react';
import { RoutePath, SITE_INFO, SwingEvent } from '../data/siteData';
import {
  AnimatedSunburstBackdrop,
  DecoCornerOrnaments,
  DecoDivider,
} from '../components/DecoMotif';
import { EventCard } from '../components/EventCard';
import { trackInteraction } from '../utils/analytics';

interface HomePageProps {
  events: SwingEvent[];
  onNavigate: (path: RoutePath) => void;
}

export function HomePage({ events, onNavigate }: HomePageProps) {
  const go = (e: React.MouseEvent, path: RoutePath) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div>
      {/* Hero Header Stage with Supplied Ballroom Graphic + Animated Art Deco Sunburst */}
      <section className="relative isolate overflow-hidden bg-[#0B0A08] text-[#F5EEDB] border-b border-[#D4AF37]/45">
        <img
          src={SITE_INFO.heroImage}
          alt="Couples swing dancing together"
          width={1312}
          height={1199}
          className="absolute inset-0 -z-20 size-full object-cover object-[50%_30%] sepia-[.55] saturate-[.75] contrast-110 brightness-[0.82] animate-deco-hero-drift"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#0B0A08] via-[#0B0A08]/72 to-[#0B0A08]/35" />

        {/* Rotating Art Deco Sunburst Graphic */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-16 -z-10 sm:right-6 sm:top-4 opacity-85"
        >
          <AnimatedSunburstBackdrop className="w-[340px] h-[340px] sm:w-[460px] sm:h-[460px]" />
        </div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 -z-10 border border-[#D4AF37]/65 sm:inset-5"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-5 -z-10 border border-[#D4AF37]/30 sm:inset-7"
        />
        <DecoCornerOrnaments />

        <div className="mx-auto flex min-h-[22rem] max-w-6xl flex-col justify-end px-8 pb-12 pt-16 sm:min-h-[26rem] sm:pb-14">
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[#F3DE9D]">
            Anderson, Indiana
          </p>
          <h1
            className="mt-3 max-w-3xl font-display text-5xl font-semibold leading-[1.02] sm:text-7xl text-[#F5EEDB]"
            style={{ textWrap: 'balance' }}
          >
            Come swing <span className="deco-gold-text">with us.</span>
          </h1>
          <p className="mt-4 max-w-xl text-lg text-[#E6DEC9]/90">
            Swing Haven is Anderson&apos;s swing dance club. Find the next dance below — no partner
            and no experience needed.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href="/events"
              onClick={(e) => go(e, '/events')}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold uppercase tracking-[0.12em] transition-colors shadow h-12 bg-[#15120D] border border-[#D4AF37]/70 px-6 text-sm sm:text-base text-[#F5EEDB] hover:border-[#F3DE9D] hover:text-[#F3DE9D] cursor-pointer"
            >
              See upcoming dances
              <ArrowRight className="w-4 h-4 text-[#D4AF37]" aria-hidden="true" />
            </a>
            <a
              href="/join"
              onClick={(e) => go(e, '/join')}
              className="inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold uppercase tracking-[0.12em] transition-all shadow deco-gold-gradient border border-[#F5E1A4]/70 h-12 px-6 text-sm sm:text-base cursor-pointer"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Join the email list
            </a>
          </div>
        </div>
      </section>

      <div aria-hidden="true" className="relative h-[2px] w-full deco-gold-rule overflow-hidden">
        <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#FAF0CA] to-transparent animate-deco-shimmer" />
      </div>

      {/* On the Calendar: Upcoming Dances */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:py-18">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              On the calendar
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold sm:text-4xl deco-gold-text">
              Upcoming dances
            </h2>
            <DecoDivider />
          </div>

          <a
            href="/events"
            onClick={(e) => go(e, '/events')}
            className="text-xs font-semibold uppercase tracking-[0.16em] text-[#F3DE9D] hover:text-[#F5EEDB] underline underline-offset-8 decoration-[#D4AF37]/60"
          >
            All events
          </a>
        </div>

        {events.length === 0 ? (
          <div className="mt-7 deco-frame bg-[#15120D] p-8 sm:p-10 text-center space-y-3">
            <h3 className="font-display text-2xl font-semibold deco-gold-text">
              New dates coming soon
            </h3>
            <p className="text-sm text-[#C8BCA2] max-w-md mx-auto">
              Join the email list to hear as soon as the next Swing Haven dance is announced.
            </p>
            <div className="pt-1">
              <a
                href="/join"
                onClick={(e) => go(e, '/join')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
              >
                <Mail className="w-4 h-4" aria-hidden="true" />
                Join the email list
              </a>
            </div>
          </div>
        ) : (
          <div className="mt-7 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>

      {/* Four Action Cards Section */}
      <section className="border-y border-[#D4AF37]/30 deco-chevron-dark">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:py-18">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* Card 1: New to swing? */}
            <div className="deco-frame deco-sunburst-panel p-8 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-[#D4AF37]">
                  <Sparkles className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
                    First time
                  </span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
                  New to swing?
                </h3>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  Learn where swing came from, the main styles, and what to expect at your first
                  dance.
                </p>
              </div>
              <div>
                <a
                  href="/learn"
                  onClick={(e) => go(e, '/learn')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
                >
                  Start learning
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Card 2: Lend a hand */}
            <div className="deco-frame deco-sunburst-panel p-8 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-[#D4AF37]">
                  <Users className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
                    Community
                  </span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
                  Lend a hand
                </h3>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  Our dances are run by volunteers. Help greet, set up, play music or spread the
                  word.
                </p>
              </div>
              <div>
                <a
                  href="/volunteers"
                  onClick={(e) => go(e, '/volunteers')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
                >
                  Volunteer with us
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Card 3: Private & group lessons */}
            <div className="deco-frame deco-sunburst-panel p-8 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-[#D4AF37]">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
                    Instruction
                  </span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
                  Private &amp; group lessons
                </h3>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  One-on-one or with a group — plus wedding dance lessons and date nights for
                  couples.
                </p>
              </div>
              <div>
                <a
                  href="/lessons"
                  onClick={(e) => go(e, '/lessons')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
                >
                  See lesson options
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Card 4: Hire our dancers */}
            <div className="deco-frame deco-sunburst-panel p-8 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5 text-[#D4AF37]">
                  <PartyPopper className="w-5 h-5" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
                    Special occasions
                  </span>
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
                  Hire our dancers
                </h3>
                <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                  Bring swing dancers to your corporate event, party or celebration.
                </p>
              </div>
              <div>
                <a
                  href="/hire"
                  onClick={(e) => go(e, '/hire')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
                >
                  Hire dancers
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Follow Swing Haven */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:py-18">
        <div className="deco-frame deco-sunburst-panel p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
              Stay connected
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
              Follow Swing Haven
            </h2>
            <p className="text-sm sm:text-base text-[#C8BCA2]">
              Photos, videos and last-minute updates on Facebook and Instagram.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <a
              href={SITE_INFO.facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackInteraction('social_link_click', {
                  platform: 'facebook',
                  location: 'homepage',
                })
              }
              className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] bg-[#0B0A08] text-[#F3DE9D] border border-[#D4AF37]/60 hover:border-[#F5E1A4] transition-colors"
            >
              Facebook
            </a>
            <a
              href={SITE_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackInteraction('social_link_click', {
                  platform: 'instagram',
                  location: 'homepage',
                })
              }
              className="inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
            >
              Instagram
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
