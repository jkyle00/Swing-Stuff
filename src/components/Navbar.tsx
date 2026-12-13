import React, { useState } from 'react';
import { Mail, Menu, RotateCcw, X } from 'lucide-react';
import { RoutePath } from '../data/siteData';
import { MetropolitanHeaderGraphic } from './MetropolitanHeaderGraphic';

interface NavbarProps {
  currentPath: RoutePath;
  onNavigate: (path: RoutePath) => void;
}

const NAV_ITEMS: { label: string; path: RoutePath }[] = [
  { label: 'Events', path: '/events' },
  { label: 'Learn', path: '/learn' },
  { label: 'Lessons', path: '/lessons' },
  { label: 'Hire us', path: '/hire' },
  { label: 'Volunteer', path: '/volunteers' },
  { label: 'Contact', path: '/contact' },
];

export function Navbar({ currentPath, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [replayKey, setReplayKey] = useState(0);

  const handleNav = (e: React.MouseEvent, path: RoutePath) => {
    e.preventDefault();
    setMobileOpen(false);
    onNavigate(path);
  };

  return (
    <>
      {/* Supplied Animated Metropolitan Art Deco Header Graphic */}
      <header className="relative bg-[radial-gradient(circle_at_50%_50%,#191714_0%,#080807_100%)] text-[#F5EEDB] border-b border-[#D4AF37]/30">
        <div className="relative mx-auto max-w-4xl px-2 pt-2 pb-1 sm:px-4">
          <a
            href="/"
            aria-label="Swing Haven home"
            onClick={(e) => {
              setReplayKey((prev) => prev + 1);
              handleNav(e, '/');
            }}
            className="block focus-visible:outline-2 focus-visible:outline-[#F3DE9D]"
          >
            <MetropolitanHeaderGraphic key={replayKey} className="w-full h-auto block" />
          </a>

          <button
            type="button"
            onClick={() => setReplayKey((prev) => prev + 1)}
            aria-label="Replay header animation"
            title="Replay header animation"
            className="absolute right-4 bottom-3 sm:right-7 sm:bottom-4 inline-flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.16em] text-[#D4AF37]/80 hover:text-[#FAF0CA] bg-[#0B0A08]/85 border border-[#D4AF37]/35 hover:border-[#D4AF37]/75 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" aria-hidden="true" />
            <span className="hidden sm:inline">Replay</span>
          </button>
        </div>
      </header>

      {/* Sticky Art Deco Navigation Bar */}
      <div className="sticky top-0 z-40 bg-[#0B0A08]/95 backdrop-blur-md text-[#F5EEDB]">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <a
            href="/"
            onClick={(e) => handleNav(e, '/')}
            className="flex shrink-0 items-center gap-2.5 py-1 group"
          >
            <span className="font-display text-xl sm:text-2xl font-semibold uppercase tracking-[0.12em] deco-gold-text group-hover:opacity-90 transition-opacity">
              Swing Haven
            </span>
          </a>

          <nav aria-label="Main" className="hidden items-center lg:flex">
            {NAV_ITEMS.map((item) => {
              const active = currentPath === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleNav(e, item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-2.5 py-2 text-xs font-medium uppercase tracking-[0.16em] transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-[#F3DE9D] underline underline-offset-8 decoration-[#D4AF37]'
                      : 'text-[#E6DEC9]/80 hover:text-[#F3DE9D]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}

            <a
              href="/join"
              onClick={(e) => handleNav(e, '/join')}
              className="ml-2 hidden xl:inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-semibold uppercase tracking-[0.14em] transition-all shadow h-9 px-4 py-2 deco-gold-gradient border border-[#F5E1A4]/60 cursor-pointer"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Join the email list
            </a>
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center border border-[#D4AF37]/60 bg-[#15120D] text-[#F3DE9D] hover:bg-[#D4AF37] hover:text-[#0B0A08] size-10 lg:hidden cursor-pointer transition-colors"
          >
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        {/* Double metallic gold Art Deco hairline border with continuous shimmer sweep */}
        <div aria-hidden="true" className="relative h-[2px] w-full deco-gold-rule overflow-hidden">
          <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#FAF0CA] to-transparent animate-deco-shimmer" />
        </div>
        <div aria-hidden="true" className="h-[3px] w-full bg-[#0B0A08]" />
        <div aria-hidden="true" className="h-[1px] w-full bg-[#D4AF37]/40" />

        {mobileOpen && (
          <div className="lg:hidden border-t border-[#D4AF37]/30 bg-[#15120D] px-4 py-5 space-y-2">
            {NAV_ITEMS.map((item) => {
              const active = currentPath === item.path;
              return (
                <a
                  key={item.path}
                  href={item.path}
                  onClick={(e) => handleNav(e, item.path)}
                  className={`block py-2.5 px-2 text-xs font-medium uppercase tracking-[0.16em] border-b border-[#D4AF37]/15 ${
                    active ? 'text-[#F3DE9D]' : 'text-[#F5EEDB]/85 hover:text-[#F3DE9D]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <a
              href="/join"
              onClick={(e) => handleNav(e, '/join')}
              className="mt-3 flex items-center justify-center gap-2 w-full py-3 text-xs font-semibold uppercase tracking-[0.14em] deco-gold-gradient"
            >
              <Mail className="w-4 h-4" aria-hidden="true" />
              Join the email list
            </a>
          </div>
        )}
      </div>
    </>
  );
}
