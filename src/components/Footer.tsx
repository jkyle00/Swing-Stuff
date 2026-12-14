import React from 'react';
import { Lock, Mail } from 'lucide-react';
import { RoutePath, SITE_INFO } from '../data/siteData';
import { trackInteraction } from '../utils/analytics';

interface FooterProps {
  onNavigate: (path: RoutePath) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const go = (e: React.MouseEvent, path: RoutePath) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="deco-chevron-dark text-[#F5EEDB]">
      <div aria-hidden="true" className="h-[1px] w-full bg-[#D4AF37]/40" />
      <div aria-hidden="true" className="h-[3px] w-full bg-[#0B0A08]" />
      <div aria-hidden="true" className="h-[2px] w-full deco-gold-rule" />

      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <a
              href="/"
              onClick={(e) => go(e, '/')}
              className="inline-block"
              aria-label="Swing Haven home"
            >
              <img
                src={SITE_INFO.logoOnDark}
                alt="Swing Haven"
                width={900}
                height={540}
                className="h-14 w-auto"
              />
            </a>
            <p className="text-sm text-[#C8BCA2] max-w-sm leading-relaxed">
              A swing dance club based in Anderson, Indiana — welcoming dancers from Muncie,
              Noblesville, Fishers, Indianapolis, Kokomo, Marion, Richmond, and Fort Wayne. No
              partner or experience needed.
            </p>
            <div className="flex items-center gap-4 text-xs uppercase tracking-[0.16em]">
              <a
                href={SITE_INFO.facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackInteraction('social_link_click', {
                    platform: 'facebook',
                    location: 'footer',
                  })
                }
                className="text-[#F3DE9D] hover:underline underline-offset-4"
              >
                Facebook
              </a>
              <span aria-hidden="true" className="text-[#D4AF37]/45">
                ◆
              </span>
              <a
                href={SITE_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackInteraction('social_link_click', {
                    platform: 'instagram',
                    location: 'footer',
                  })
                }
                className="text-[#F3DE9D] hover:underline underline-offset-4"
              >
                Instagram
              </a>
            </div>
          </div>

          <div className="md:col-span-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
              Explore
            </p>
            <nav className="grid grid-cols-2 gap-2.5 text-sm text-[#E6DEC9]/85">
              <a href="/events" onClick={(e) => go(e, '/events')} className="hover:text-[#F3DE9D]">
                Events
              </a>
              <a href="/learn" onClick={(e) => go(e, '/learn')} className="hover:text-[#F3DE9D]">
                Learn to swing
              </a>
              <a href="/lessons" onClick={(e) => go(e, '/lessons')} className="hover:text-[#F3DE9D]">
                Lessons
              </a>
              <a href="/hire" onClick={(e) => go(e, '/hire')} className="hover:text-[#F3DE9D]">
                Hire dancers
              </a>
              <a
                href="/volunteers"
                onClick={(e) => go(e, '/volunteers')}
                className="hover:text-[#F3DE9D]"
              >
                Volunteer
              </a>
              <a href="/contact" onClick={(e) => go(e, '/contact')} className="hover:text-[#F3DE9D]">
                Contact
              </a>
              <a
                href="/admin"
                onClick={(e) => go(e, '/admin')}
                className="inline-flex items-center gap-1.5 hover:text-[#F3DE9D] text-[#C8BCA2]/75"
              >
                <Lock className="w-3 h-3 text-[#D4AF37]/80" aria-hidden="true" />
                Organizer area
              </a>
            </nav>
          </div>

          <div className="md:col-span-3 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#F3DE9D]">
              Get event emails
            </p>
            <p className="text-sm text-[#C8BCA2]">
              We&apos;ll let you know when a new dance is announced.
            </p>
            <a
              href="/join"
              onClick={(e) => go(e, '/join')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient border border-[#F5E1A4]/60 transition-all"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Join the email list
            </a>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#D4AF37]/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#A3967C] uppercase tracking-[0.16em]">
          <p>Swing Haven · Anderson, Indiana</p>
          <p>{SITE_INFO.email}</p>
        </div>
      </div>
    </footer>
  );
}
