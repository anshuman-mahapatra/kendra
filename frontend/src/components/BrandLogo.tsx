import React from 'react';

export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="kendra-logo-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#4338ca" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#kendra-logo-bg)" />
      <circle cx="32" cy="32" r="19" stroke="#ffffff" strokeOpacity="0.25" strokeWidth="3.5" />
      <path d="M32 13 A19 19 0 0 1 51 32" stroke="#34d399" strokeWidth="4" strokeLinecap="round" />
      <path
        d="M23 20v24M23 32l14-12M27 29l12 15"
        stroke="#ffffff"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="43" cy="20" r="3" fill="#34d399" />
    </svg>
  );
}
