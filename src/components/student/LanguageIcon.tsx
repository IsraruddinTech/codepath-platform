import React from 'react';
import type { CampStationKey } from './learning-camp-utils';

interface LanguageIconProps {
  stationKey: CampStationKey;
  className?: string;
}

/**
 * Native programming language emblems (JavaScript, HTML, CSS, Python).
 * Intentionally keeps station navigation clean without repeating Rara on every tab.
 */
export function LanguageIcon({ stationKey, className = 'w-9 h-9' }: LanguageIconProps) {
  switch (stationKey) {
    case 'javascript':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none">
          <rect
            x="8"
            y="8"
            width="48"
            height="48"
            rx="12"
            fill="#F4CA54"
            stroke="#263B35"
            strokeWidth="2.4"
          />
          <text
            x="35"
            y="43"
            textAnchor="middle"
            fontSize="20"
            fontWeight="900"
            fill="#263B35"
            fontFamily="var(--font-sans)"
            letterSpacing="-0.8"
          >
            JS
          </text>
          <path
            d="M15 20 Q20 16 26 18"
            stroke="#263B35"
            strokeWidth="2"
            strokeLinecap="round"
            strokeOpacity="0.38"
          />
        </svg>
      );

    case 'html':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none">
          <path
            d="M11 10 H53 L49 49 L32 56 L15 49 Z"
            fill="#E37B54"
            stroke="#263B35"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M32 14 H48 L45 46 L32 51 Z" fill="#F29E7C" fillOpacity="0.45" />
          <path
            d="M25 26 L19 32 L25 38"
            stroke="#FAF6EE"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M39 26 L45 32 L39 38"
            stroke="#FAF6EE"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M34.5 23 L29.5 41"
            stroke="#FAF6EE"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'css':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none">
          <path
            d="M11 10 H53 L49 49 L32 56 L15 49 Z"
            fill="#4C87A8"
            stroke="#263B35"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M32 14 H48 L45 46 L32 51 Z" fill="#73ACC9" fillOpacity="0.4" />
          <path
            d="M21 23 H43 L40.5 33 H27 M41.5 33 L39 43 L32 45.5 L25 43 L24 38.5"
            stroke="#FAF6EE"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'python':
      return (
        <svg aria-hidden="true" viewBox="0 0 64 64" className={className} fill="none">
          <path
            d="M32 9 C22 9 21 13 21 18.5 V24 H33.5 V27 H17.5 C12 27 9 31 9 38.5 C9 46 13 49 18.5 49 H23 V40 C23 35 27 31 32.5 31 H43 C48 31 50.5 28.5 50.5 24 V17.5 C50.5 11.5 43 9 32 9 Z"
            fill="#5D8060"
            stroke="#263B35"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path
            d="M32 55 C42 55 43 51 43 45.5 V40 H30.5 V37 H46.5 C52 37 55 33 55 25.5 C55 18 51 15 45.5 15 H41 V24 C41 29 37 33 31.5 33 H21 C16 33 13.5 35.5 13.5 40 V46.5 C13.5 52.5 21 55 32 55 Z"
            fill="#E9B98F"
            stroke="#263B35"
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <circle cx="26.5" cy="17" r="2.1" fill="#FAF6EE" />
          <circle cx="37.5" cy="47" r="2.1" fill="#263B35" />
        </svg>
      );
  }
}
