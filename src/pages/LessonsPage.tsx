import React from 'react';
import { Mail } from 'lucide-react';
import { LESSON_TYPES, SITE_INFO } from '../data/siteData';
import { PageIntro } from '../components/DecoMotif';
import { trackInteraction } from '../utils/analytics';

export function LessonsPage() {
  return (
    <div>
      <PageIntro
        eyebrow="Lessons"
        title="Private & group lessons"
        description="Learn to swing on your own schedule in Anderson and surrounding Indiana communities — including Muncie, Noblesville, Fishers, Indianapolis, Richmond, and Fort Wayne."
      />

      <section className="mx-auto max-w-4xl space-y-12 px-4 py-12 sm:py-16">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
          {LESSON_TYPES.map((lesson) => (
            <div
              key={lesson.title}
              className="deco-frame deco-sunburst-panel p-8 space-y-2.5"
            >
              <h2 className="font-display text-2xl font-semibold deco-gold-text">
                {lesson.title}
              </h2>
              <p className="text-sm sm:text-base text-[#C8BCA2] leading-relaxed">
                {lesson.description}
              </p>
            </div>
          ))}
        </div>

        <div className="deco-frame deco-sunburst-panel p-8 sm:p-10 space-y-5">
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F5EEDB]">
              Ready to book a lesson?
            </h2>
            <p className="text-sm sm:text-base text-[#C8BCA2]">
              Email us for more information and to schedule a time. Let us know which kind of
              lesson you&apos;re interested in.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-[#D4AF37]/25">
            <p className="font-mono text-sm text-[#F3DE9D]">{SITE_INFO.email}</p>
            <a
              href={`mailto:${SITE_INFO.email}?subject=Swing%20dance%20lessons`}
              onClick={() => trackInteraction('contact_email_click', { inquiry_type: 'lessons' })}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all whitespace-nowrap shrink-0"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Email us about lessons
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
