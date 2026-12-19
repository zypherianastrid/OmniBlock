import * as React from 'react';
import { cn } from '@/lib/cn';
import { Icon, type OmniBlockIconName } from './Icon';

export interface AppBrandIconProps {
  exeName?: string;
  name?: string;
  category?: string;
  iconDataUrl?: string | null;
  size?: number;
  className?: string;
}

function detectBrandKey(exeName = '', name = ''): string | null {
  const haystack = `${exeName} ${name}`.toLowerCase();
  if (haystack.includes('chrome')) return 'chrome';
  if (haystack.includes('firefox') || haystack.includes('librewolf')) return 'firefox';
  if (haystack.includes('msedge') || haystack.includes('edge')) return 'edge';
  if (haystack.includes('brave')) return 'brave';
  if (haystack.includes('opera')) return 'opera';
  if (haystack.includes('spotify')) return 'spotify';
  if (haystack.includes('discord')) return 'discord';
  if (haystack.includes('steam')) return 'steam';
  if (haystack.includes('telegram')) return 'telegram';
  if (haystack.includes('vlc')) return 'vlc';
  if (haystack.includes('code') || haystack.includes('vscode')) return 'vscode';
  return null;
}

function renderBrandSvg(brand: string, iconPx: number): React.ReactNode {
  switch (brand) {
    case 'chrome':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#4285F4" />
          <path d="M12 2a10 10 0 0 1 8.66 5H12a5 5 0 0 0-4.33 2.5L3.34 5.5A10 10 0 0 1 12 2Z" fill="#EA4335" />
          <path d="M3.34 5.5 7.67 13A5 5 0 0 0 12 17l-2 4.8A10 10 0 0 1 3.34 5.5Z" fill="#34A853" />
          <path d="M12 7h8.66A10 10 0 0 1 10 21.8L12 17a5 5 0 0 0 0-10Z" fill="#FBBC05" />
          <circle cx="12" cy="12" r="4.8" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="3.6" fill="#4285F4" />
        </svg>
      );
    case 'firefox':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="ff-orb" x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FF980E" />
              <stop offset="55%" stopColor="#FF4D2D" />
              <stop offset="100%" stopColor="#8F2FE8" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="10" fill="url(#ff-orb)" />
          <circle cx="12.5" cy="12.5" r="5" fill="#4E2A9E" />
          <path
            d="M17.5 6.8c-1.1-.8-2.6-1-3.9-.3 1.5.5 2.4 1.8 2.3 3.4-.1 1.6-1.4 3-3 3.2-1.8.2-3.4-1.2-3.5-3 0-.8.3-1.5.7-2.1-1.9.7-3.1 2.6-2.9 4.7.3 2.8 2.7 4.9 5.6 4.8 3.2-.1 5.7-2.8 5.7-6 0-1.9-.4-3.6-1-4.7Z"
            fill="#FFBD4A"
          />
        </svg>
      );
    case 'edge':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <defs>
            <linearGradient id="edge-wave" x1="3" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#35D0B5" />
              <stop offset="55%" stopColor="#0E88D3" />
              <stop offset="100%" stopColor="#1456A8" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="10" fill="url(#edge-wave)" />
          <path
            d="M5.5 14.2c1.2 2.4 3.8 3.8 6.8 3.8 2.8 0 5.3-1.1 6.7-3-1.4.6-3 .8-4.5.4-2.2-.6-3.6-2.4-3.4-4.4.2-1.8 1.8-3.1 3.7-2.9 1.3.1 2.3.9 2.8 2 .1-2.8-1.9-5.3-5.1-5.8-4-.6-7.7 2.2-8 6.2-.1 1.4.3 2.7 1 3.7Z"
            fill="#E8F9FF"
            fillOpacity="0.92"
          />
        </svg>
      );
    case 'brave':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 4.5 12 2.5 19 4.5 17.8 15.2 12 21.5 6.2 15.2Z" fill="#FB542B" />
          <path d="m8 8.5 4-2 4 2-1.2 3.2 1.2 2.8-4 3.5-4-3.5 1.2-2.8Z" fill="#FFFFFF" />
          <path d="M10.2 12.2 12 10.8l1.8 1.4-.9 1.5h-1.8Z" fill="#FB542B" />
        </svg>
      );
    case 'opera':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#FF1B2D" />
          <ellipse cx="12.5" cy="12" rx="4.2" ry="6.4" fill="#FFFFFF" />
        </svg>
      );
    case 'spotify':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1DB954" />
          <path
            d="M7.2 9.4c3.4-1 7-.7 9.8.9M7.9 12.6c2.7-.8 5.6-.5 7.9.8M8.6 15.6c2.1-.5 4.4-.3 6.2.7"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'discord':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="2" y="2" width="20" height="20" rx="6" fill="#5865F2" />
          <path
            d="M16.8 7.9A9.5 9.5 0 0 0 14.3 7l-.3.6a8.6 8.6 0 0 0-4 0L9.7 7a9.5 9.5 0 0 0-2.5.9C5.6 10.3 5.2 12.7 5.4 15a9.7 9.7 0 0 0 3 1.5l.6-1a6 6 0 0 1-1-.5l.2-.2a6.8 6.8 0 0 0 7.6 0l.2.2c-.3.2-.7.4-1 .5l.6 1a9.7 9.7 0 0 0 3-1.5c.3-2.7-.5-5-1.8-7.1Z"
            fill="#FFFFFF"
          />
          <circle cx="9.8" cy="12.2" r="1.1" fill="#5865F2" />
          <circle cx="14.2" cy="12.2" r="1.1" fill="#5865F2" />
        </svg>
      );
    case 'steam':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#1B2838" />
          <circle cx="14.8" cy="9.2" r="3" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="8.5" cy="14.5" r="2.2" fill="none" stroke="#FFFFFF" strokeWidth="1.8" />
          <path d="m10 12.8 3.2-2.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'telegram':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill="#229ED9" />
          <path d="m17 7.6-10 4 3.2 1.2 4.8-3.2-3.4 3.9-.1 2.7 1.8-1.7 2.2 1.6L17 7.6Z" fill="#FFFFFF" />
        </svg>
      );
    case 'vlc':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10.4 4h3.2l3.8 12.5H6.6L10.4 4Z" fill="#FF7A00" />
          <path d="M8.8 9.2h6.4l.8 2.6H8l.8-2.6Z" fill="#FFFFFF" />
          <rect x="4" y="16.5" width="16" height="3.5" rx="1.2" fill="#FF7A00" />
        </svg>
      );
    case 'vscode':
      return (
        <svg width={iconPx} height={iconPx} viewBox="0 0 24 24" aria-hidden="true">
          <path d="m17 3 4 2v14l-4 2-9-8.5L5 15l-2-1.2 4-3.8-4-3.8L5 5l3 2.5L17 3Z" fill="#007ACC" />
        </svg>
      );
    default:
      return null;
  }
}

function categoryFallbackIcon(category?: string): {
  icon: OmniBlockIconName;
  bg: string;
  fg: string;
} {
  if (category === 'Sistem') {
    return {
      icon: 'cpu',
      bg: 'bg-[#ECEEF8] dark:bg-[#23273D]',
      fg: 'text-[#3F4870] dark:text-[#B8C0E0]',
    };
  }
  if (category === 'Game') {
    return {
      icon: 'gamepad',
      bg: 'bg-[#E4EEF7] dark:bg-[#1E2E3E]',
      fg: 'text-[#1E5A8A] dark:text-[#7EC4F8]',
    };
  }
  if (category === 'Browser') {
    return {
      icon: 'globe',
      bg: 'bg-[#E8F0FE] dark:bg-[#1F2C45]',
      fg: 'text-[#2F6FE4] dark:text-[#86B3FF]',
    };
  }
  if (category === 'Obrolan' || category === 'Rapat video') {
    return {
      icon: 'message',
      bg: 'bg-[#E6F3FD] dark:bg-[#1E3140]',
      fg: 'text-[#1E8AD0] dark:text-[#75C4F7]',
    };
  }
  return {
    icon: 'apps',
    bg: 'bg-[#F1EEFF] dark:bg-[#262247]',
    fg: 'text-[#5B3FD9] dark:text-[#B6A6FF]',
  };
}

/**
 * Renders the real extracted Windows `.exe` icon when available, or authentic brand SVG marks.
 */
export function AppBrandIcon({
  exeName,
  name,
  category,
  iconDataUrl,
  size = 34,
  className,
}: AppBrandIconProps) {
  const brand = detectBrandKey(exeName, name);

  if (iconDataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          'grid flex-none place-items-center overflow-hidden rounded-[10px] bg-white p-[4px] ring-1 ring-black/6 dark:bg-[#1C1E2E] dark:ring-white/10',
          className,
        )}
      >
        <img
          src={iconDataUrl}
          alt={name || exeName || ''}
          className="h-full w-full object-contain"
        />
      </div>
    );
  }

  if (brand) {
    const inner = Math.max(18, Math.round(size * 0.68));
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          'grid flex-none place-items-center rounded-[10px] bg-[#F7F6FB] ring-1 ring-black/5 dark:bg-[#1E2133] dark:ring-white/8',
          className,
        )}
      >
        {renderBrandSvg(brand, inner)}
      </div>
    );
  }

  const fallback = categoryFallbackIcon(category);
  return (
    <div
      style={{ width: size, height: size }}
      className={cn(
        'grid flex-none place-items-center rounded-[10px]',
        fallback.bg,
        fallback.fg,
        className,
      )}
    >
      <Icon name={fallback.icon} size={Math.max(16, Math.round(size * 0.52))} />
    </div>
  );
}
