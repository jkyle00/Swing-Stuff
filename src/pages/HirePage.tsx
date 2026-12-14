import React from 'react';
import { Mail } from 'lucide-react';
import { HIRE_EVENT_TYPES, HIRE_OFFERINGS, SITE_INFO } from '../data/siteData';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

export function HirePage() {
  return (
    <div>
      <PageIntro
        eyebrow="Hire dancers"
        title="Bring swing to your event"
        description="Swing Haven dancers are available across Anderson, Central Indiana, Richmond, and Fort Wayne — for corporate events, weddings, or anything else you have in mind."
      />

      <section className="mx-auto max-w-4xl space-y-14 px-4 py-12 sm:py-16">
        {/* Events we dance at */}
        <div>
          <h2 className="font-display text-3xl font-semibold deco-gold-text">
            Events we dance at
          </h2>
          <DecoDivider />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {HIRE_EVENT_TYPES.map((item) => (
              <div
                key={item.title}
                className="deco-frame deco-sunburst-panel p-7 space-y-2"
              >
                <h3 className="font-display text-xl font-semibold text-[#F5EEDB]">
                  {item.title}
                </h3>
                <p className="text-sm text-[#C8BCA2] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-[#C8BCA2]">
            Have something else in mind? Ask us — we&apos;re happy to talk it through.
          </p>
        </div>

        {/* What we can bring */}
        <div>
          <h2 className="font-display text-3xl font-semibold deco-gold-text">
            What we can bring
          </h2>
          <DecoDivider />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {HIRE_OFFERINGS.map((item) => (
              <div
                key={item.title}
                className="deco-frame deco-sunburst-panel p-7 space-y-2"
              >
                <h3 className="font-display text-xl font-semibold text-[#F5EEDB]">
                  {item.title}
                </h3>
                <p className="text-sm text-[#C8BCA2] leading-relaxed">{item.description}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA Block */}
        <div className="deco-frame deco-sunburst-panel p-8 sm:p-10 space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
              Planning an event?
            </h2>
            <p className="text-sm sm:text-base text-[#C8BCA2]">
              Email us with the date, the place and what you have in mind, and we&apos;ll get back
              to you.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#D4AF37]/25">
            <p className="font-mono text-sm text-[#F3DE9D]">{SITE_INFO.email}</p>
            <a
              href={`mailto:${SITE_INFO.email}?subject=Hiring%20dancers%20for%20an%20event`}
              onClick={() => trackInteraction('contact_email_click', { inquiry_type: 'hire_dancers' })}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all whitespace-nowrap shrink-0"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Email us about your event
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
