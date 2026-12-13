import React from 'react';

export function DecoDivider({ className = 'text-[#D4AF37]' }: { className?: string }) {
  return (
    <div aria-hidden="true" className={`w-56 max-w-full mt-3 ${className}`}>
      <svg viewBox="0 0 224 28" fill="none" className="block h-7 w-full" focusable="false">
        <defs>
          <linearGradient id="decoGoldStroke" x1="0" y1="0" x2="224" y2="0" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9E7820" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#F5E1A4" />
            <stop offset="100%" stopColor="#9E7820" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path
          d="M2 14H74V10H86V6H98M126 6H138V10H150V14H222"
          stroke="url(#decoGoldStroke)"
          strokeWidth="1.25"
        />
        <path
          d="M24 19H80V15H92M132 15H144V19H200"
          stroke="#D4AF37"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <path d="M112 6L120 14L112 22L104 14Z" fill="#D4AF37" stroke="#F5E1A4" strokeWidth="1" />
        <path d="M112 10L116 14L112 18L108 14Z" fill="#0B0A08" />
      </svg>
    </div>
  );
}

export function DecoSunburstFan({ className = 'w-44 h-22 text-[#D4AF37]/30' }: { className?: string }) {
  return (
    <svg viewBox="0 0 180 90" fill="none" aria-hidden="true" className={className}>
      <path d="M14 86A76 76 0 0 1 166 86" stroke="currentColor" strokeWidth="1.2" />
      <path d="M34 86A56 56 0 0 1 146 86" stroke="currentColor" strokeWidth="1" />
      <path d="M54 86A36 36 0 0 1 126 86" stroke="currentColor" strokeWidth="1" />
      <path
        d="M90 86V6M90 86L50 16M90 86L130 16M90 86L22 42M90 86L158 42M90 86L70 10M90 86L110 10"
        stroke="currentColor"
        strokeWidth="0.95"
      />
      <line x1="6" y1="86" x2="174" y2="86" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function AnimatedSunburstBackdrop({
  className = 'w-[520px] h-[520px]',
}: {
  className?: string;
}) {
  const rays = Array.from({ length: 24 }, (_, i) => i * 15);
  const innerRays = Array.from({ length: 12 }, (_, i) => i * 30 + 15);

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative flex items-center justify-center ${className}`}
    >
      {/* Outer slowly rotating sunburst rays */}
      <svg
        viewBox="0 0 400 400"
        fill="none"
        className="absolute inset-0 w-full h-full animate-deco-spin text-[#D4AF37]"
      >
        <defs>
          <radialGradient id="sunRayGrad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FAF0CA" stopOpacity="0.65" />
            <stop offset="55%" stopColor="#D4AF37" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#D4AF37" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="200" cy="200" r="184" stroke="#D4AF37" strokeOpacity="0.22" strokeWidth="1" />
        <circle
          cx="200"
          cy="200"
          r="152"
          stroke="#F3DE9D"
          strokeOpacity="0.26"
          strokeDasharray="6 6"
          strokeWidth="1"
        />
        {rays.map((deg) => (
          <line
            key={deg}
            x1="200"
            y1="200"
            x2="200"
            y2="14"
            stroke="url(#sunRayGrad)"
            strokeWidth={deg % 30 === 0 ? '1.6' : '0.9'}
            transform={`rotate(${deg} 200 200)`}
          />
        ))}
      </svg>

      {/* Counter-rotating inner Art Deco geometric octagon & diamond ring */}
      <svg
        viewBox="0 0 400 400"
        fill="none"
        className="absolute inset-0 w-full h-full animate-deco-counter text-[#F5E1A4]"
      >
        <circle cx="200" cy="200" r="112" stroke="currentColor" strokeOpacity="0.28" strokeWidth="1.2" />
        <rect
          x="122"
          y="122"
          width="156"
          height="156"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="1"
        />
        <rect
          x="122"
          y="122"
          width="156"
          height="156"
          stroke="#D4AF37"
          strokeOpacity="0.32"
          strokeWidth="1"
          transform="rotate(45 200 200)"
        />
        {innerRays.map((deg) => (
          <path
            key={deg}
            d="M200 76L205 92L200 100L195 92Z"
            fill="#F5E1A4"
            fillOpacity="0.35"
            transform={`rotate(${deg} 200 200)`}
          />
        ))}
      </svg>
    </div>
  );
}

export function DecoCornerOrnaments() {
  return (
    <>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 left-2.5 w-8 h-8 text-[#D4AF37]"
      >
        <path d="M2 38V2H38" stroke="currentColor" strokeWidth="1.4" />
        <path d="M7 30V7H30" stroke="#F5E1A4" strokeWidth="1" strokeOpacity="0.65" />
        <path d="M2 14H14V2" stroke="currentColor" strokeWidth="1" />
        <rect x="4" y="4" width="4" height="4" fill="#F5E1A4" className="animate-deco-glint" />
      </svg>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute top-2.5 right-2.5 w-8 h-8 text-[#D4AF37] scale-x-[-1]"
      >
        <path d="M2 38V2H38" stroke="currentColor" strokeWidth="1.4" />
        <path d="M7 30V7H30" stroke="#F5E1A4" strokeWidth="1" strokeOpacity="0.65" />
        <path d="M2 14H14V2" stroke="currentColor" strokeWidth="1" />
        <rect x="4" y="4" width="4" height="4" fill="#F5E1A4" className="animate-deco-glint" />
      </svg>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 left-2.5 w-8 h-8 text-[#D4AF37] scale-y-[-1]"
      >
        <path d="M2 38V2H38" stroke="currentColor" strokeWidth="1.4" />
        <path d="M7 30V7H30" stroke="#F5E1A4" strokeWidth="1" strokeOpacity="0.65" />
        <path d="M2 14H14V2" stroke="currentColor" strokeWidth="1" />
        <rect x="4" y="4" width="4" height="4" fill="#F5E1A4" className="animate-deco-glint" />
      </svg>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2.5 right-2.5 w-8 h-8 text-[#D4AF37] scale-[-1]"
      >
        <path d="M2 38V2H38" stroke="currentColor" strokeWidth="1.4" />
        <path d="M7 30V7H30" stroke="#F5E1A4" strokeWidth="1" strokeOpacity="0.65" />
        <path d="M2 14H14V2" stroke="currentColor" strokeWidth="1" />
        <rect x="4" y="4" width="4" height="4" fill="#F5E1A4" className="animate-deco-glint" />
      </svg>
    </>
  );
}

export function PageIntro({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden deco-chevron-dark text-[#F5EEDB] border-b border-[#D4AF37]/50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-3 -z-10 border border-[#D4AF37]/55 sm:inset-4"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-5 -z-10 border border-[#D4AF37]/25 sm:inset-6"
      />
      <DecoCornerOrnaments />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 -z-10 opacity-75 hidden sm:block"
      >
        <AnimatedSunburstBackdrop className="w-[380px] h-[380px]" />
      </div>

      <div className="mx-auto max-w-6xl px-8 py-14 sm:py-16 flex flex-col md:flex-row md:items-end justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#F3DE9D]">
            {eyebrow}
          </p>
          <h1
            className="mt-2 font-display text-4xl sm:text-5xl font-semibold tracking-wide deco-gold-text"
            style={{ textWrap: 'balance' }}
          >
            {title}
          </h1>
          <p className="mt-3 text-base sm:text-lg text-[#E6DEC9]/85 leading-relaxed">
            {description}
          </p>
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>

      <div aria-hidden="true" className="relative h-[2px] w-full deco-gold-rule overflow-hidden">
        <div className="absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-[#FAF0CA] to-transparent animate-deco-shimmer" />
      </div>
    </section>
  );
}
