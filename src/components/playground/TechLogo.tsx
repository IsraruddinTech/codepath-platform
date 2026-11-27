import React from 'react';
import { WorkshopEngineId } from './workshop-state';

export type TechLogoKind = 'python' | 'html5' | 'css3' | 'javascript';

interface TechLogoProps {
  kind: TechLogoKind;
  size?: number;
  className?: string;
}

/**
 * Authentic technology brand SVG logos with locked aspect ratios and official colors:
 * - Python: Blue (#3776AB) & Yellow (#FFD43B)
 * - HTML5: Orange Shield (#E34F26 / #EF652A)
 * - CSS3: Blue Shield (#1572B6 / #33A9DC)
 * - JavaScript: Yellow Badge (#F7DF1E) with crisp JS mark
 */
export function TechLogo({ kind, size = 24, className = '' }: TechLogoProps) {
  const uid = React.useId();

  if (kind === 'python') {
    const blueGradId = `py-blue-${uid}`;
    const yellowGradId = `py-yellow-${uid}`;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 110 110"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={blueGradId} x1="18" y1="12" x2="72" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#5A9FD4" />
            <stop offset="100%" stopColor="#306998" />
          </linearGradient>
          <linearGradient id={yellowGradId} x1="42" y1="42" x2="96" y2="98" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFD43B" />
            <stop offset="100%" stopColor="#FFE873" />
          </linearGradient>
        </defs>
        {/* Top blue snake */}
        <path
          d="M54.3 9.2c-4.5 0-8.8.4-12.5 1.1-11.1 2-13.1 6-13.1 13.6v10h26.2v3.3H18.8c-7.6 0-14.3 4.6-16.4 13.3-2.4 9.9-2.5 16.1 0 26.4 1.9 7.8 6.4 13.3 14 13.3h9.1V78.3c0-8.6 7.5-16.2 16.4-16.2h26.1c7.3 0 13.1-6 13.1-13.2V23.9c0-7.1-6-12.4-13.1-13.6-4.5-.7-9.2-1.1-13.7-1.1Zm-14.1 8c2.7 0 4.9 2.2 4.9 5s-2.2 4.9-4.9 4.9c-2.7 0-4.9-2.2-4.9-4.9 0-2.8 2.2-5 4.9-5Z"
          fill={`url(#${blueGradId})`}
        />
        {/* Bottom yellow snake */}
        <path
          d="M84.4 37.2v11.6c0 9-7.6 16.5-16.4 16.5H41.9c-7.2 0-13.1 6.1-13.1 13.3v24.9c0 7.1 6.2 11.2 13.1 13.3 8.3 2.4 16.3 2.9 26.2 0 6.6-1.9 13.1-5.8 13.1-13.3v-10H55v-3.3h39.3c7.6 0 10.5-5.3 13.1-13.3 2.7-8.2 2.6-16.1 0-26.4-1.9-7.6-5.5-13.3-13.1-13.3h-9.9Zm-14.7 63c2.7 0 4.9 2.2 4.9 4.9 0 2.7-2.2 5-4.9 5-2.7 0-4.9-2.2-4.9-5 0-2.7 2.2-4.9 4.9-4.9Z"
          fill={`url(#${yellowGradId})`}
        />
      </svg>
    );
  }

  if (kind === 'html5') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M19 10l8.2 92.2L64 112.5l36.8-10.3L109 10H19Z" fill="#E34F26" />
        <path d="M64 104.7l29.7-8.2 7-79H64v87.2Z" fill="#EF652A" />
        <path
          d="M64 47.4H49.1l-1-11.6H64V24.5H35.6l.3 3 2.8 31.3H64V47.4Zm0 29.4-.1.1-12.6-3.4-.8-9H39.1l1.6 17.7 23.2 6.5.1-.1V76.8Z"
          fill="#EBEBEB"
        />
        <path
          d="M64 47.4v11.4h13.8l-1.3 14.5L64 76.7v11.8l23.2-6.4.2-1.9 2.7-29.8.3-3H64Zm0-22.9v11.3h27.3l.2-2.5.5-5.8.3-3H64Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (kind === 'css3') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 128 128"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path d="M19 10l8.2 92.2L64 112.5l36.8-10.3L109 10H19Z" fill="#1572B6" />
        <path d="M64 104.7l29.7-8.2 7-79H64v87.2Z" fill="#33A9DC" />
        <path
          d="M64 46.8H40.4l.8 11.4H64V46.8Zm0-22.3H38.4l1 11.3H64V24.5Zm0 52.3-.1.1-12.6-3.4-.8-9H39.1l1.6 17.7 23.2 6.5.1-.1V76.8Z"
          fill="#EBEBEB"
        />
        <path
          d="M64 46.8v11.4h13.9l-1.3 14.5L64 76.7v11.8l23.2-6.4.2-1.9 2.6-29.8.3-3.6H64Zm0-22.3v11.3h25.4l.2-2.5.5-5.8.3-3H64Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  // Official JavaScript (#F7DF1E) square badge
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <rect x="6" y="6" width="116" height="116" rx="10" fill="#F7DF1E" />
      <path
        d="M52.6 99.6c0 11.4-6.7 16.6-16.5 16.6-8.8 0-14-4.6-16.6-10.1l9-5.4c1.7 3.1 3.3 5.7 7 5.7 3.6 0 5.9-1.4 5.9-6.9V62.3h11.2v37.3Zm39.6 16.6c-10.9 0-17.9-5.2-21.4-12l9-5.2c2.4 3.9 5.5 6.8 11.1 6.8 4.7 0 7.7-2.3 7.7-5.6 0-3.9-3.1-5.3-8.3-7.5l-2.9-1.2c-8.2-3.5-13.7-7.9-13.7-17.2 0-8.6 6.5-15.1 16.8-15.1 7.3 0 12.5 2.5 16.3 9.2l-8.9 5.7c-2-3.5-4.1-4.9-7.4-4.9-3.4 0-5.5 2.1-5.5 4.9 0 3.4 2.1 4.8 7.1 7l2.9 1.2c9.7 4.2 15.2 8.4 15.2 17.9 0 10.3-8.1 16-19 16Z"
        fill="#1E1E1E"
      />
    </svg>
  );
}

interface EngineTechBadgeProps {
  engine: WorkshopEngineId;
  size?: number;
}

/**
 * Renders the authentic language badge for each Playground desk:
 * - python: Official Python SVG logo
 * - html-css: Official HTML5 + CSS3 SVG logos side-by-side
 * - javascript: Official JavaScript SVG logo
 */
export function EngineTechBadge({ engine, size = 22 }: EngineTechBadgeProps) {
  if (engine === 'html-css') {
    const subSize = Math.max(15, Math.round(size * 0.84));
    return (
      <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
        <TechLogo kind="html5" size={subSize} />
        <TechLogo kind="css3" size={subSize} />
      </span>
    );
  }
  if (engine === 'python') {
    return <TechLogo kind="python" size={size} />;
  }
  return <TechLogo kind="javascript" size={size} />;
}
