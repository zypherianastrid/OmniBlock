import * as React from 'react';
import { cn } from '@/lib/cn';

export type OmniBlockIconName =
  | 'logo'
  | 'minimize'
  | 'maximize'
  | 'close'
  | 'settings'
  | 'help'
  | 'search'
  | 'lock'
  | 'bell'
  | 'chevron-down'
  | 'chevron-right'
  | 'power'
  | 'moon'
  | 'globe'
  | 'refresh'
  | 'message'
  | 'document'
  | 'check'
  | 'shield'
  | 'alert'
  | 'filter-lines'
  | 'plus'
  | 'shield-check'
  | 'code'
  | 'dashboard'
  | 'arrow-up-right'
  | 'trend-up'
  | 'ad-block'
  | 'tracker-block'
  | 'database'
  | 'app-shield'
  | 'calendar'
  | 'gamepad'
  | 'cpu'
  | 'domain-block'
  | 'list'
  | 'timer'
  | 'pause-bars'
  | 'play'
  | 'stop-square'
  | 'shield-white'
  | 'apps'
  | 'apps-add'
  | 'music'
  | 'download'
  | 'play-rect'
  | 'send'
  | 'compass'
  | 'stats'
  | 'users'
  | 'user'
  | 'briefcase'
  | 'trash'
  | 'pie-chart'
  | 'menu'
  | 'fingerprint'
  | 'shield-alert'
  | 'copy'
  | 'wrench'
  | 'bug'
  | 'sun'
  | 'monitor'
  | 'zap'
  | 'layers'
  | 'scale'
  | 'ban'
  | 'check-circle'
  | 'book-open'
  | 'life-buoy'
  | 'info'
  | 'bell-off'
  | 'key'
  | 'unlock';

export interface IconProps extends React.SVGAttributes<SVGSVGElement> {
  name: OmniBlockIconName;
  size?: number;
}

/**
 * OmniBlock 3D isometric layered hexagon logo mark derived from omniblock.svg.
 * Uses scoped gradient IDs so multiple logo instances can coexist safely.
 */
export function OmniBlockLogo({ className, size = 28 }: { className?: string; size?: number }) {
  const uid = React.useId().replace(/:/g, '');
  const topSurfaceId = `ob-top-${uid}`;
  const leftWallId = `ob-left-${uid}`;
  const rightWallId = `ob-right-${uid}`;
  const innerLeftId = `ob-in-l-${uid}`;
  const innerRightId = `ob-in-r-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="112 36 288 296"
      fill="none"
      aria-hidden="true"
      className={cn('flex-none', className)}
    >
      <defs>
        <linearGradient id={topSurfaceId} x1="136" y1="42" x2="376" y2="290" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8366F7" />
          <stop offset="100%" stopColor="#6F51EC" />
        </linearGradient>
        <linearGradient id={leftWallId} x1="136" y1="112" x2="256" y2="325" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6A4CE5" />
          <stop offset="100%" stopColor="#5B3FD9" />
        </linearGradient>
        <linearGradient id={rightWallId} x1="256" y1="112" x2="376" y2="325" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4D30C7" />
          <stop offset="100%" stopColor="#4024B2" />
        </linearGradient>
        <linearGradient id={innerLeftId} x1="162" y1="73" x2="256" y2="169" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5538D1" />
          <stop offset="100%" stopColor="#492CC2" />
        </linearGradient>
        <linearGradient id={innerRightId} x1="256" y1="73" x2="350" y2="169" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4326B8" />
          <stop offset="100%" stopColor="#381EA3" />
        </linearGradient>
      </defs>
      <g>
        <polygon points="256,73.72 162.85,127.50 162.85,161.50 176,169.09 176,137.81 256,91.62" fill={`url(#${innerLeftId})`} />
        <polygon points="256,73.72 349.15,127.50 349.15,161.50 336,169.09 336,137.81 256,91.62" fill={`url(#${innerRightId})`} />
        <polygon points="136,112 162.85,127.50 162.85,161.50 136,146" fill={`url(#${leftWallId})`} />
        <polygon points="376,112 349.15,127.50 349.15,161.50 376,146" fill={`url(#${rightWallId})`} />
        <polygon points="256,42.72 376,112 349.15,127.50 256,73.72 162.85,127.50 136,112" fill={`url(#${topSurfaceId})`} />
      </g>
      <g>
        <polygon points="136,169 147.17,162.55 176,179.19 176,192.09" fill={`url(#${topSurfaceId})`} />
        <polygon points="136,169 176,192.09 176,220.09 136,197" fill={`url(#${leftWallId})`} />
        <polygon points="376,169 364.83,162.55 336,179.19 336,192.09" fill="#7255EE" />
        <polygon points="376,169 336,192.09 336,220.09 376,197" fill={`url(#${rightWallId})`} />
      </g>
      <g>
        <polygon points="136,220 147.17,213.55 256,276.38 364.83,213.55 376,220 256,289.28" fill={`url(#${topSurfaceId})`} />
        <polygon points="136,220 256,289.28 256,325.28 136,256" fill={`url(#${leftWallId})`} />
        <polygon points="376,220 256,289.28 256,325.28 376,256" fill={`url(#${rightWallId})`} />
      </g>
      <g>
        <path
          fillRule="evenodd"
          fill="#5B3FD9"
          d="M256,110.10 L320,147.05 L320,220.95 L256,257.90 L192,220.95 L192,147.05 Z M256,147.05 L224,165.52 L224,202.48 L256,220.95 L288,202.48 L288,165.52 Z"
        />
        <polygon points="192,147.05 256,110.10 256,147.05 224,165.52" fill="#7457EF" />
        <polygon points="192,220.95 192,147.05 224,165.52 224,202.48" fill="#6346E2" />
        <polygon points="256,257.90 192,220.95 224,202.48 256,220.95" fill="#5B3FD9" />
        <polygon points="256,110.10 320,147.05 288,165.52 256,147.05" fill="#593CD5" />
        <polygon points="320,147.05 320,220.95 288,202.48 288,165.52" fill="#472BBD" />
        <polygon points="320,220.95 256,257.90 256,220.95 288,202.48" fill="#4226B6" />
      </g>
    </svg>
  );
}

export const Icon = React.forwardRef<SVGSVGElement, IconProps>(
  ({ name, size = 18, className, ...props }, ref) => {
    if (name === 'logo') {
      return <OmniBlockLogo size={size} className={className} />;
    }

    if (name === 'shield-white') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 28 28"
          fill="none"
          aria-hidden="true"
          className={cn('flex-none', className)}
          {...props}
        >
          <path d="M14 2 4 6v7c0 6 4 10 10 13 6-3 10-7 10-13V6L14 2Z" fill="#fff" />
          <path
            d="m9.5 14 3.2 3.2L19 11"
            stroke="#5B3FD9"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    }

    if (name === 'dashboard') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          className={cn('flex-none', className)}
          {...props}
        >
          <rect x="3" y="3" width="8" height="8" rx="2" />
          <rect x="13" y="3" width="8" height="8" rx="2" />
          <rect x="3" y="13" width="8" height="8" rx="2" />
          <rect x="13" y="13" width="8" height="8" rx="2" opacity=".5" />
        </svg>
      );
    }

    if (name === 'pause-bars') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
          className={cn('flex-none', className)}
          {...props}
        >
          <rect x="3" y="2" width="4" height="12" rx="1" />
          <rect x="9" y="2" width="4" height="12" rx="1" />
        </svg>
      );
    }

    if (name === 'stop-square') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 16 16"
          fill="currentColor"
          aria-hidden="true"
          className={cn('flex-none', className)}
          {...props}
        >
          <rect x="3" y="3" width="10" height="10" rx="2" />
        </svg>
      );
    }

    if (name === 'minimize') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 10 10"
          aria-hidden="true"
          className={className}
          {...props}
        >
          <path d="M0 5h10" stroke="currentColor" fill="none" strokeLinecap="round" />
        </svg>
      );
    }

    if (name === 'maximize') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 10 10"
          aria-hidden="true"
          className={className}
          {...props}
        >
          <rect x=".5" y=".5" width="9" height="9" rx="1.5" stroke="currentColor" fill="none" />
        </svg>
      );
    }

    if (name === 'close') {
      return (
        <svg
          ref={ref}
          width={size}
          height={size}
          viewBox="0 0 10 10"
          aria-hidden="true"
          className={className}
          {...props}
        >
          <path d="M.5.5l9 9M9.5.5l-9 9" stroke="currentColor" fill="none" strokeLinecap="round" />
        </svg>
      );
    }

    const strokeWidth =
      name === 'search'
        ? 2
        : name === 'settings' ||
            name === 'help' ||
            name === 'bell' ||
            name === 'filter-lines'
          ? 1.8
          : 1.9;

    return (
      <svg
        ref={ref}
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={cn('flex-none', className)}
        {...props}
      >
        {name === 'settings' && (
          <>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
          </>
        )}
        {name === 'help' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17v.5" />
          </>
        )}
        {name === 'search' && (
          <>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-4-4" />
          </>
        )}
        {name === 'lock' && (
          <>
            <rect x="5" y="11" width="14" height="9" rx="2.5" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </>
        )}
        {name === 'bell' && <path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2ZM10 21h4" />}
        {name === 'chevron-down' && <path d="m6 9 6 6 6-6" />}
        {name === 'chevron-right' && <path d="m9 6 6 6-6 6" />}
        {name === 'power' && <path d="M12 3v9M6.5 7a8 8 0 1 0 11 0" />}
        {name === 'moon' && <path d="M21 12a9 9 0 1 1-9-9 7 7 0 0 0 9 9Z" />}
        {name === 'globe' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18" />
          </>
        )}
        {name === 'refresh' && <path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5" />}
        {name === 'message' && <path d="M4 5h16v11H9l-5 4V5Z" />}
        {name === 'document' && <path d="M6 3h9l4 4v14H6V3Z" />}
        {name === 'check' && <path d="m6 12 4 4 8-9" />}
        {name === 'shield' && (
          <path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z" />
        )}
        {name === 'alert' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 8v4M12 16h.01" />
          </>
        )}
        {name === 'filter-lines' && <path d="M4 6h16M7 12h10M10 18h4" />}
        {name === 'plus' && <path d="M12 5v14M5 12h14" />}
        {name === 'shield-check' && (
          <>
            <path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z" />
            <path d="m9 12 2 2 4-4" />
          </>
        )}
        {name === 'code' && <path d="m8 8-4 4 4 4M16 8l4 4-4 4M14 5l-4 14" />}
        {name === 'arrow-up-right' && <path d="M7 17 17 7M9 7h8v8" />}
        {name === 'trend-up' && <path d="m5 15 5-5 4 4 5-6" />}
        {name === 'ad-block' && (
          <>
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="M3 9h18M7 6.5h.01M6.5 17.5l11-6" />
          </>
        )}
        {name === 'tracker-block' && (
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12ZM3 3l18 18" />
        )}
        {name === 'database' && (
          <>
            <ellipse cx="12" cy="5.5" rx="8" ry="3" />
            <path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" />
          </>
        )}
        {name === 'app-shield' && (
          <>
            <rect x="3" y="4" width="18" height="13" rx="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="m9.5 10.5 2 2 3-3.5" />
          </>
        )}
        {name === 'calendar' && (
          <>
            <rect x="3" y="5" width="18" height="16" rx="3" />
            <path d="M8 3v4M16 3v4M3 10h18" />
          </>
        )}
        {name === 'gamepad' && (
          <>
            <rect x="2" y="7" width="20" height="11" rx="5" />
            <path d="M7 10v5M4.5 12.5h5M15.5 11.5h.01M18 13.5h.01" />
          </>
        )}
        {name === 'cpu' && (
          <>
            <rect x="4" y="4" width="16" height="16" rx="3" />
            <path d="M9 9h6v6H9z" />
          </>
        )}
        {name === 'domain-block' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c3 3 3 15 0 18M5.6 5.6l12.8 12.8" />
          </>
        )}
        {name === 'list' && <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />}
        {name === 'timer' && (
          <>
            <circle cx="12" cy="13" r="8" />
            <path d="M12 9v4l3 2M9 2h6" />
          </>
        )}
        {name === 'apps' && (
          <>
            <rect x="3" y="4" width="18" height="14" rx="3" />
            <path d="M8 21h8" />
          </>
        )}
        {name === 'apps-add' && (
          <>
            <rect x="3" y="4" width="18" height="14" rx="3" />
            <path d="M12 8v6M9 11h6" />
          </>
        )}
        {name === 'music' && (
          <>
            <path d="M9 18V5l11-2v13" />
            <circle cx="6.5" cy="18" r="2.5" />
            <circle cx="17.5" cy="16" r="2.5" />
          </>
        )}
        {name === 'download' && <path d="M12 3v12M7 10l5 5 5-5M4 20h16" />}
        {name === 'play-rect' && (
          <>
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <path d="m10 9 5 3-5 3V9Z" />
          </>
        )}
        {name === 'play' && <path d="M8 6.5v11l9-5.5-9-5.5Z" fill="currentColor" stroke="none" />}
        {name === 'send' && <path d="M21 4 3 11l7 3 3 7 8-17Z" />}
        {name === 'compass' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m15.5 8.5-2 5-5 2 2-5 5-2Z" />
          </>
        )}
        {name === 'stats' && <path d="M6 20V11M12 20V5M18 20v-6" />}
        {name === 'users' && (
          <>
            <circle cx="9" cy="8" r="3.5" />
            <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.3c2 .7 3.5 2.6 3.5 5.7" />
          </>
        )}
        {name === 'user' && (
          <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4.5 20c0-3.8 3.3-6 7.5-6s7.5 2.2 7.5 6" />
          </>
        )}
        {name === 'briefcase' && (
          <>
            <rect x="3" y="7" width="18" height="13" rx="3" />
            <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18" />
          </>
        )}
        {name === 'trash' && (
          <>
            <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
          </>
        )}
        {name === 'pie-chart' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 3v9h9" />
          </>
        )}
        {name === 'menu' && <path d="M4 7h16M4 12h16M4 17h16" />}
        {name === 'fingerprint' && (
          <>
            <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4" />
            <path d="M14 13.12c0 2.38 0 6.38-1 8.88" />
            <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02" />
            <path d="M2 12a10 10 0 0 1 18-6" />
            <path d="M2 16h.01" />
            <path d="M21.8 16c.2-2 .131-5.354 0-6" />
            <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2" />
            <path d="M8.65 22c.21-.66.45-1.32.57-2" />
            <path d="M9 6.8a6 6 0 0 1 9 5.2v2" />
          </>
        )}
        {name === 'shield-alert' && (
          <>
            <path d="M12 3 5 6v6c0 4 3 7 7 9 4-2 7-5 7-9V6l-7-3Z" />
            <path d="M12 8v4M12 16h.01" />
          </>
        )}
        {name === 'copy' && (
          <>
            <rect x="9" y="9" width="12" height="12" rx="2.5" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </>
        )}
        {name === 'wrench' && (
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" />
        )}
        {name === 'bug' && (
          <>
            <path d="m8 2 1.88 1.88M14.12 3.88 16 2M9 7.13v-1a3 3 0 1 1 6 0v1" />
            <path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6Z" />
            <path d="M12 20v-9M6.53 9C4.6 8.8 3 7.1 3 5M6 13H2M3 21c0-2.1 1.7-3.9 3.8-4M20.97 5c0 2.1-1.6 3.8-3.5 4M22 13h-4M17.2 17c2.1.1 3.8 1.9 3.8 4" />
          </>
        )}
        {name === 'sun' && (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </>
        )}
        {name === 'monitor' && (
          <>
            <rect x="2" y="3" width="20" height="14" rx="2.5" />
            <path d="M8 21h8M12 17v4" />
          </>
        )}
        {name === 'zap' && <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" />}
        {name === 'layers' && (
          <>
            <path d="m12 2 9 4.5-9 4.5-9-4.5L12 2Z" />
            <path d="m3 12 9 4.5 9-4.5M3 17.5 12 22l9-4.5" />
          </>
        )}
        {name === 'scale' && (
          <>
            <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1ZM2 16l3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
            <path d="M7 21h10M12 3v18M3 7h18" />
          </>
        )}
        {name === 'ban' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m5.6 5.6 12.8 12.8" />
          </>
        )}
        {name === 'check-circle' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8.5 12 2.5 2.5 4.5-5" />
          </>
        )}
        {name === 'book-open' && (
          <>
            <path d="M2 4h7a4 4 0 0 1 3 1.5A4 4 0 0 1 15 4h7v15h-7a3 3 0 0 0-3 2 3 3 0 0 0-3-2H2V4Z" />
            <path d="M12 5.5V21" />
          </>
        )}
        {name === 'life-buoy' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <circle cx="12" cy="12" r="3.5" />
            <path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9" />
          </>
        )}
        {name === 'info' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 16v-4M12 8h.01" />
          </>
        )}
        {name === 'bell-off' && (
          <>
            <path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5M17 17H4l2-2V11c0-.9.2-1.7.6-2.5M10.3 21a1.94 1.94 0 0 0 3.4 0M2 2l20 20" />
          </>
        )}
        {name === 'key' && (
          <>
            <circle cx="8" cy="15" r="4" />
            <path d="m10.8 12.2 9.2-9.2M17 6l3 3M14.5 8.5l2 2" />
          </>
        )}
        {name === 'unlock' && (
          <>
            <rect x="5" y="11" width="14" height="9" rx="2.5" />
            <path d="M8 11V8a4 4 0 0 1 7.6-1.7" />
          </>
        )}
      </svg>
    );
  },
);
Icon.displayName = 'Icon';
