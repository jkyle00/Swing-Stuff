import React from 'react';

interface EventCoverPlaceholderProps {
  compact?: boolean;
  className?: string;
}

export function EventCoverPlaceholder({
  compact = false,
  className = '',
}: EventCoverPlaceholderProps) {
  return (
    <div
      aria-label="Swing Haven event artwork placeholder"
      className={`relative w-full h-full overflow-hidden bg-[#0B0A08] flex items-center justify-center select-none ${className}`}
    >
      {/* Subtle radial gold glow */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[radial-gradient(circle_at_60%_50%,rgba(212,175,55,0.16),rgba(11,10,8,0.96)_72%)]"
      />

      {/* Stepped Art Deco inner frame */}
      <div
        aria-hidden="true"
        className={`absolute ${compact ? 'inset-1 border' : 'inset-2.5 border'} border-[#D4AF37]/30 pointer-events-none`}
      />
      {!compact && (
        <div
          aria-hidden="true"
          className="absolute inset-4 border border-[#D4AF37]/15 pointer-events-none"
        />
      )}

      {/* Subtle Art Deco sunburst geometry */}
      <svg
        viewBox="0 0 320 160"
        fill="none"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-35 pointer-events-none"
      >
        <line x1="160" y1="160" x2="160" y2="8" stroke="#D4AF37" strokeWidth="0.7" strokeOpacity="0.45" />
        <line x1="160" y1="160" x2="96" y2="12" stroke="#D4AF37" strokeWidth="0.6" strokeOpacity="0.32" />
        <line x1="160" y1="160" x2="224" y2="12" stroke="#D4AF37" strokeWidth="0.6" strokeOpacity="0.32" />
        <line x1="160" y1="160" x2="42" y2="34" stroke="#D4AF37" strokeWidth="0.6" strokeOpacity="0.25" />
        <line x1="160" y1="160" x2="278" y2="34" stroke="#D4AF37" strokeWidth="0.6" strokeOpacity="0.25" />
        <circle cx="160" cy="80" r="46" stroke="#D4AF37" strokeWidth="0.8" strokeOpacity="0.25" />
      </svg>

      {/* Neutral Swing Haven Monogram / Emblem */}
      <div className="relative z-10 flex flex-col items-center justify-center text-center px-4">
        <svg
          viewBox="0 0 40 40"
          fill="none"
          aria-hidden="true"
          className={compact ? 'w-5 h-5 text-[#D4AF37]/80' : 'w-8 h-8 mb-1.5 text-[#D4AF37]/85'}
        >
          <path
            d="M20 4L36 20L20 36L4 20Z"
            stroke="currentColor"
            strokeWidth="1.25"
            fill="#0B0A08"
            fillOpacity="0.85"
          />
          <path d="M20 9L31 20L20 31L9 20Z" stroke="#F5E1A4" strokeOpacity="0.55" strokeWidth="0.9" />
          <path d="M20 14L26 20L20 26L14 20Z" fill="#D4AF37" fillOpacity="0.8" />
        </svg>

        {!compact && (
          <>
            <p className="font-display text-sm sm:text-base tracking-[0.26em] uppercase deco-gold-text font-semibold">
              Swing Haven
            </p>
            <p className="mt-0.5 text-[10px] uppercase tracking-[0.24em] text-[#C8BCA2]/70">
              Anderson, Indiana
            </p>
          </>
        )}
      </div>
    </div>
  );
}
