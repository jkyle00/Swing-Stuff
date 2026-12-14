import React, { useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import {
  BASIC_STEPS,
  FLOOR_ETIQUETTE,
  LEARN_FAQS,
  RoutePath,
  SWING_STYLES,
} from '../data/siteData';
import { DecoDivider, PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

interface LearnPageProps {
  onNavigate: (path: RoutePath) => void;
}

export function LearnPage({ onNavigate }: LearnPageProps) {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div>
      <PageIntro
        eyebrow="Learn"
        title="A short guide to swing dancing"
        description="Swing is a family of partner dances that grew up alongside swing jazz. Here's the story, the styles and everything you need for your first night out."
      />

      <article className="mx-auto max-w-4xl space-y-14 px-4 py-12 sm:py-16">
        {/* History */}
        <section aria-labelledby="history">
          <h2 id="history" className="font-display text-3xl font-semibold deco-gold-text">
            Where swing came from
          </h2>
          <DecoDivider />
          <div className="mt-5 space-y-4 text-base text-[#E6DEC9]/90 leading-relaxed">
            <p>
              Swing dancing began in the Black communities of Harlem, New York, in the late 1920s.
              Dancers at places like the Savoy Ballroom blended Charleston, tap and earlier partner
              dances into something new to match the driving rhythm of big-band jazz. They called it
              the Lindy Hop.
            </p>
            <p>
              Through the 1930s and 40s the dance spread across the country and branched into new
              styles. It faded as musical tastes changed, then came roaring back in the 1980s and
              90s when a new generation sought out the original dancers and learned from them. Today
              there are swing dance communities all over the world — including right here in
              Anderson.
            </p>
          </div>
        </section>

        {/* Main Styles */}
        <section aria-labelledby="styles">
          <h2 id="styles" className="font-display text-3xl font-semibold deco-gold-text">
            The main styles
          </h2>
          <DecoDivider />
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {SWING_STYLES.map((style) => (
              <div
                key={style.name}
                className="deco-frame deco-sunburst-panel p-7 sm:p-8 space-y-2.5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#F3DE9D]">
                  {style.era}
                </p>
                <h3 className="font-display text-2xl font-semibold text-[#F5EEDB]">
                  {style.name}
                </h3>
                <p className="text-sm text-[#C8BCA2] leading-relaxed">{style.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* First Basic Step */}
        <section aria-labelledby="basic-step">
          <h2 id="basic-step" className="font-display text-3xl font-semibold deco-gold-text">
            Your first basic step
          </h2>
          <DecoDivider />
          <p className="mt-4 text-base text-[#E6DEC9]/90">
            The East Coast Swing basic takes six counts. Try it at home to any mid-tempo swing song:
          </p>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {BASIC_STEPS.map((step) => (
              <div
                key={step.counts}
                className="deco-frame bg-[#15120D] p-6 space-y-2"
              >
                <p className="font-mono text-sm font-semibold text-[#F3DE9D] tabular-nums">
                  {step.counts}
                </p>
                <h3 className="font-display text-xl font-semibold text-[#F5EEDB]">{step.name}</h3>
                <p className="text-sm text-[#C8BCA2]">{step.detail}</p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-sm font-medium text-[#C8BCA2]">
            Say it out loud as you go: &ldquo;rock step, tri-ple step, tri-ple step.&rdquo; Keep
            your knees soft and your steps small.
          </p>
        </section>

        {/* Common Questions */}
        <section aria-labelledby="faq">
          <h2 id="faq" className="font-display text-3xl font-semibold deco-gold-text">
            Your first dance: common questions
          </h2>
          <DecoDivider />
          <div className="mt-6 divide-y divide-[#D4AF37]/25 border border-[#D4AF37]/35 bg-[#15120D]">
            {LEARN_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      if (!isOpen) {
                        trackInteraction('faq_expand', { question: item.q.slice(0, 100) });
                      }
                      setOpenFaq(isOpen ? null : idx);
                    }}
                    className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left font-medium text-[#F5EEDB] hover:bg-[#1D1912] transition-colors cursor-pointer"
                  >
                    <span className="font-display text-lg font-semibold">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#D4AF37] shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[#C8BCA2] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Dance Floor Etiquette */}
        <section aria-labelledby="etiquette">
          <h2 id="etiquette" className="font-display text-3xl font-semibold deco-gold-text">
            Dance floor etiquette
          </h2>
          <DecoDivider />
          <ul className="mt-6 space-y-3 deco-frame bg-[#15120D] p-7 sm:p-9">
            {FLOOR_ETIQUETTE.map((rule, i) => (
              <li
                key={rule}
                className="flex items-start gap-4 text-sm sm:text-base text-[#E6DEC9]/90"
              >
                <span className="font-display font-semibold text-[#F3DE9D] tabular-nums shrink-0">
                  0{i + 1}.
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* CTA Box */}
        <section className="deco-frame deco-sunburst-panel p-8 sm:p-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold deco-gold-text">
              Ready to try it?
            </h2>
            <p className="text-sm sm:text-base text-[#C8BCA2]">
              The best way to learn is to come dance.
            </p>
          </div>
          <a
            href="/events"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/events');
            }}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all whitespace-nowrap shrink-0"
          >
            See upcoming dances
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </section>
      </article>
    </div>
  );
}
