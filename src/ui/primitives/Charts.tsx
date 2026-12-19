import { Tooltip, TooltipContent, TooltipTrigger } from './Overlays';

export interface SparkBarItem {
  label: string;
  value: number;
  tooltip: string;
}

export interface SparkBarsProps {
  items?: SparkBarItem[];
  heights?: readonly [number, number, number, number, number, number, number];
  variant?: 'onGradient' | 'light';
}

export function SparkBars({ items, heights, variant = 'light' }: SparkBarsProps) {
  const normalized: SparkBarItem[] =
    items && items.length > 0
      ? items
      : (heights ?? [0, 0, 0, 0, 0, 0, 0]).map((h, idx) => ({
          label: `#${idx + 1}`,
          value: h,
          tooltip: String(h),
        }));

  const maxVal = Math.max(0, ...normalized.map((item) => item.value));

  return (
    <div className="flex h-[40px] flex-none items-end gap-[3px]">
      {normalized.map((item, idx) => {
        const isZero = maxVal === 0 || item.value === 0;
        const pxHeight = isZero
          ? 4
          : Math.max(8, Math.min(38, Math.round((item.value / maxVal) * 38)));
        const isPeak = !isZero && item.value === maxVal;

        const barColorClass =
          variant === 'onGradient'
            ? isPeak
              ? 'bg-white group-hover/spark:brightness-105'
              : isZero
                ? 'bg-white/22 group-hover/spark:bg-white/45'
                : 'bg-white/45 group-hover/spark:bg-white/85'
            : isPeak
              ? 'bg-[#5B3FD9] dark:bg-[#8F79FF] group-hover/spark:brightness-110'
              : isZero
                ? 'bg-[#E7E3FA] dark:bg-[#2F334B] group-hover/spark:bg-[#C9BEF6]'
                : 'bg-[#D9D2FA] dark:bg-[#49427B] group-hover/spark:bg-[#7B61F0]';

        return (
          <Tooltip key={`${item.label}-${idx}`}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={item.tooltip}
                onClick={(e) => e.stopPropagation()}
                className="group/spark flex h-[40px] w-[6px] cursor-pointer items-end justify-center border-0 bg-transparent p-0 focus:outline-none"
              >
                <span
                  style={{ height: `${pxHeight}px` }}
                  className={`block w-[5px] rounded-full transition-all duration-200 group-hover/spark:scale-y-110 ${barColorClass}`}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{item.tooltip}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

export interface HourlyActivityBarItem {
  slotLabel: string;
  blockedCount: number;
  allowedCount: number;
  bytesSaved: number;
  pct: number;
  tooltip: string;
}

export interface HourlyActivityBarsProps {
  items: HourlyActivityBarItem[];
  currentSlotIndex?: number;
  selectedIndex?: number | null;
  isProtectionActive?: boolean;
  onSelectSlot?: (index: number) => void;
}

export function HourlyActivityBars({
  items,
  currentSlotIndex = -1,
  selectedIndex = null,
  isProtectionActive = true,
  onSelectSlot,
}: HourlyActivityBarsProps) {
  const maxBlocked = Math.max(0, ...items.map((item) => item.blockedCount));

  return (
    <div className="flex h-[38px] items-end gap-[4px]">
      {items.map((item, idx) => {
        const hasBlocked = item.blockedCount > 0;
        const hasActivity = hasBlocked || item.allowedCount > 0;
        const isZero = !hasActivity;
        const isPeak = hasBlocked && item.blockedCount === maxBlocked;
        const isCurrent = idx === currentSlotIndex;
        const isSelected = selectedIndex === idx;

        const pxHeight = isZero
          ? 4
          : Math.max(8, Math.min(34, Math.round((item.pct / 100) * 34)));

        const barColorClass = isSelected
          ? 'bg-white shadow-[0_0_8px_rgba(255,255,255,0.45)]'
          : isCurrent
            ? isProtectionActive
              ? 'bg-[#4CD9B0]/90 group-hover/hour:bg-[#4CD9B0]'
              : 'bg-[#E3A21A]/85 group-hover/hour:bg-[#E3A21A]'
            : isPeak
              ? 'bg-[#9B87FF] group-hover/hour:bg-[#B8AAFF]'
              : hasBlocked
                ? 'bg-white/45 group-hover/hour:bg-white/80'
                : hasActivity
                  ? 'bg-white/24 group-hover/hour:bg-white/50'
                  : 'bg-white/12 group-hover/hour:bg-white/35';

        return (
          <Tooltip key={`${item.slotLabel}-${idx}`}>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={item.tooltip}
                aria-pressed={isSelected}
                onClick={() => onSelectSlot?.(idx)}
                className="group/hour flex h-[38px] flex-1 cursor-pointer items-end justify-center rounded-full border-0 bg-transparent p-0 focus-visible:outline-1 focus-visible:outline-[#A896FF]"
              >
                <span
                  style={{ height: `${pxHeight}px` }}
                  className={`block w-full rounded-full transition-all duration-200 group-hover/hour:scale-y-110 ${barColorClass}`}
                />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top">{item.tooltip}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}

export type DonutCategory = 'ads' | 'trackers' | 'malware' | 'allowed';

export interface DonutChartProps {
  totalPct: number;
  adsPct: number;
  trackersPct: number;
  malwarePct: number;
  label: string;
  size?: number;
  ariaLabel?: string;
  activeCategory?: DonutCategory | null;
  onHoverCategory?: (cat: DonutCategory | null) => void;
}

export function DonutChart({
  totalPct,
  adsPct,
  trackersPct,
  malwarePct,
  label,
  size = 104,
  ariaLabel,
  activeCategory = null,
  onHoverCategory,
}: DonutChartProps) {
  const segments = [
    { key: 'ads' as const, pct: Math.max(0, Math.min(100, adsPct)), stroke: '#5B3FD9', dark: '' },
    {
      key: 'trackers' as const,
      pct: Math.max(0, Math.min(100, trackersPct)),
      stroke: '#1B0F66',
      dark: 'dark:stroke-[#A896FF]',
    },
    {
      key: 'malware' as const,
      pct: Math.max(0, Math.min(100, malwarePct)),
      stroke: '#B3A9E6',
      dark: '',
    },
  ].filter((s) => s.pct > 0);

  const gap = segments.length > 1 ? 1.5 : 0;
  let cumulative = 0;
  const computed = segments.map((seg) => {
    const visibleLen = Math.max(1.5, seg.pct - gap);
    const offset = 25 - cumulative;
    cumulative += seg.pct;
    return { ...seg, visibleLen, offset };
  });

  const allowedPct = Math.max(0, 100 - totalPct);
  const centerValue =
    activeCategory === 'ads'
      ? adsPct
      : activeCategory === 'trackers'
        ? trackersPct
        : activeCategory === 'malware'
          ? malwarePct
          : activeCategory === 'allowed'
            ? allowedPct
            : totalPct;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 42 42"
      className="block flex-none select-none"
      role="img"
      aria-label={ariaLabel}
    >
      <circle
        cx="21"
        cy="21"
        r="15.915"
        fill="none"
        stroke="#E4E1F2"
        strokeWidth={activeCategory === 'allowed' ? '5.8' : '5'}
        className="cursor-pointer transition-all duration-200 dark:stroke-[#343850]"
        onMouseEnter={() => onHoverCategory?.('allowed')}
        onMouseLeave={() => onHoverCategory?.(null)}
      />
      {computed.map((seg) => {
        const isActive = activeCategory === seg.key;
        const dimmed = activeCategory !== null && !isActive;
        return (
          <circle
            key={seg.key}
            cx="21"
            cy="21"
            r="15.915"
            fill="none"
            stroke={seg.stroke}
            strokeWidth={isActive ? '6' : '5'}
            strokeLinecap="round"
            strokeDasharray={`${seg.visibleLen} ${100 - seg.visibleLen}`}
            strokeDashoffset={seg.offset}
            opacity={dimmed ? 0.35 : 1}
            className={`cursor-pointer transition-all duration-200 ${seg.dark}`}
            onMouseEnter={() => onHoverCategory?.(seg.key)}
            onMouseLeave={() => onHoverCategory?.(null)}
          />
        );
      })}
      <text
        x="21"
        y="22.5"
        textAnchor="middle"
        fontSize="7.5"
        fontWeight="700"
        className="pointer-events-none fill-[#14121F] tabular-nums dark:fill-[#F2F2F8]"
      >
        {`${centerValue}%`}
      </text>
      <text
        x="21"
        y="27.5"
        textAnchor="middle"
        fontSize="3.2"
        className="pointer-events-none fill-[#6B6B78] dark:fill-[#9698AE]"
      >
        {label}
      </text>
    </svg>
  );
}
