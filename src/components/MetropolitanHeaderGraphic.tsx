import React from 'react';
import emblemUrl from '../assets/brand/swing-haven-metropolitan-emblem.png';

interface PatternLine {
  d: string;
  strokeWidth: number;
  delay: string;
}

const PATTERN_PATHS: PatternLine[] = [
  { d: 'M24 354 V137 H70 V97 H116 V59 H162 V25 H410', strokeWidth: 3.8, delay: '0.0s' },
  { d: 'M24 26 V243 H70 V283 H116 V321 H162 V355 H410', strokeWidth: 3.8, delay: '0.0s' },
  { d: 'M38 354 V149 H84 V109 H130 V71 H176 V37 H394', strokeWidth: 0.8, delay: '0.24s' },
  { d: 'M38 26 V231 H84 V271 H130 V309 H176 V343 H394', strokeWidth: 0.8, delay: '0.24s' },
  { d: 'M52 354 V161 H98 V121 H144 V83 H190 V49 H378', strokeWidth: 1.4, delay: '0.48s' },
  { d: 'M52 26 V219 H98 V259 H144 V297 H190 V331 H378', strokeWidth: 1.4, delay: '0.48s' },
  { d: 'M66 354 V173 H112 V133 H158 V95 H204 V61 H362', strokeWidth: 0.65, delay: '0.72s' },
  { d: 'M66 26 V207 H112 V247 H158 V285 H204 V319 H362', strokeWidth: 0.65, delay: '0.72s' },
  { d: 'M80 354 V185 H126 V145 H172 V107 H218 V73 H346', strokeWidth: 2.8, delay: '0.96s' },
  { d: 'M80 26 V195 H126 V235 H172 V273 H218 V307 H346', strokeWidth: 2.8, delay: '0.96s' },
  { d: 'M94 354 V197 H140 V157 H186 V119 H232 V85 H330', strokeWidth: 0.7, delay: '1.2s' },
  { d: 'M94 26 V183 H140 V223 H186 V261 H232 V295 H330', strokeWidth: 0.7, delay: '1.2s' },
  { d: 'M108 354 V209 H154 V169 H200 V131 H246 V97 H314', strokeWidth: 1.6, delay: '1.44s' },
  { d: 'M108 26 V171 H154 V211 H200 V249 H246 V283 H314', strokeWidth: 1.6, delay: '1.44s' },
  { d: 'M122 354 V221 H168 V181 H214 V143 H260 V109 H298', strokeWidth: 0.65, delay: '1.68s' },
  { d: 'M122 26 V159 H168 V199 H214 V237 H260 V271 H298', strokeWidth: 0.65, delay: '1.68s' },
  { d: 'M25 160.0 L55 190 L25 220.0', strokeWidth: 2.7, delay: '1.5s' },
  { d: 'M34 163.6 L64 190 L34 216.4', strokeWidth: 0.8, delay: '1.68s' },
  { d: 'M43 167.2 L73 190 L43 212.8', strokeWidth: 0.8, delay: '1.86s' },
  { d: 'M52 170.8 L82 190 L52 209.2', strokeWidth: 0.8, delay: '2.04s' },
];

export function MetropolitanHeaderGraphic({ className = 'w-full h-auto block' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 1000 380"
      className={className}
      role="img"
      aria-label="Swing Haven Art Deco metropolitan header"
    >
      <defs>
        <linearGradient id="sh-metro-gold" x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0" stopColor="#72501f" />
          <stop offset="0.17" stopColor="#b78c42" />
          <stop offset="0.32" stopColor="#f4dfa5" />
          <stop offset="0.43" stopColor="#c7a05b" />
          <stop offset="0.58" stopColor="#84602e" />
          <stop offset="0.76" stopColor="#e7c47e" />
          <stop offset="0.88" stopColor="#f7e5b4" />
          <stop offset="1" stopColor="#9a7437" />
        </linearGradient>
        <radialGradient id="sh-metro-bg">
          <stop stopColor="#191714" />
          <stop offset="1" stopColor="#080807" />
        </radialGradient>
      </defs>

      <rect width="1000" height="380" fill="url(#sh-metro-bg)" />

      {/* Left stepped geometric Art Deco wing */}
      <g className="sh-metro-draw">
        {PATTERN_PATHS.map((line, index) => (
          <path
            key={`l-${index}`}
            d={line.d}
            strokeWidth={line.strokeWidth}
            pathLength={1}
            style={{ animationDelay: line.delay }}
          />
        ))}
      </g>

      {/* Right mirrored stepped geometric Art Deco wing */}
      <g className="sh-metro-draw" transform="translate(1000 0) scale(-1 1)">
        {PATTERN_PATHS.map((line, index) => (
          <path
            key={`r-${index}`}
            d={line.d}
            strokeWidth={line.strokeWidth}
            pathLength={1}
            style={{ animationDelay: line.delay }}
          />
        ))}
      </g>

      {/* Concentric stepped outer borders */}
      <g className="sh-metro-draw">
        <rect
          x="7"
          y="7"
          width="986"
          height="366"
          strokeWidth={2.2}
          pathLength={1}
          style={{ animationDelay: '0.0s' }}
        />
        <rect
          x="14"
          y="14"
          width="972"
          height="352"
          strokeWidth={0.65}
          pathLength={1}
          style={{ animationDelay: '0.25s' }}
        />
        <rect
          x="21"
          y="21"
          width="958"
          height="338"
          strokeWidth={0.8}
          pathLength={1}
          style={{ animationDelay: '0.5s' }}
        />
      </g>

      <image x="340" y="90" width="320" height="200" href={emblemUrl} />
    </svg>
  );
}
