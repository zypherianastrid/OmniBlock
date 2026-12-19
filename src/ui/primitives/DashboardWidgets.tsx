import * as React from 'react';
import { cn } from '@/lib/cn';
import type { AppEntry, DomainStat, RatioBreakdown } from '@/lib/ipc';
import { AppBrandIcon } from './AppBrandIcon';
import { Chip } from './Badge';
import { Box, Row, Stack } from './Box';
import { Card } from './Card';
import { DonutChart, type DonutCategory } from './Charts';
import { Icon, type OmniBlockIconName } from './Icon';
import { Tooltip, TooltipContent, TooltipTrigger } from './Overlays';
import { Small, Text } from './Typography';

export interface PillBarItem {
  label: string;
  value: number;
  tooltip: string;
  highlight?: boolean;
}

export interface PillBarChartCardProps {
  title: string;
  icon?: OmniBlockIconName;
  headerRight?: React.ReactNode;
  items: PillBarItem[];
  barMaxWidthClass?: string;
  className?: string;
}

export function PillBarChartCard({
  title,
  icon = 'ad-block',
  headerRight,
  items,
  barMaxWidthClass = 'max-w-[68px]',
  className,
}: PillBarChartCardProps) {
  const maxVal = Math.max(1, ...items.map((d) => d.value));

  return (
    <Card className={cn('min-h-[260px] gap-[14px] xl:min-h-0', className)}>
      <Row className="flex-none justify-between gap-[10px]">
        <Row className="min-w-0 gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name={icon} size={16} />
          </Box>
          <Text className="truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {title}
          </Text>
        </Row>
        {headerRight}
      </Row>

      <Row className="min-h-[176px] flex-1 items-stretch gap-[6px] pt-[4px] sm:gap-[10px] xl:min-h-0">
        {items.map((item, idx) => {
          const hasValue = item.value > 0;
          const pct = hasValue ? Math.max(14, Math.min(100, Math.round((item.value / maxVal) * 100))) : 0;
          const isPeak = item.highlight ?? (hasValue && item.value === maxVal);
          const showDot = hasValue && pct >= 28;

          return (
            <Tooltip key={`${item.label}-${idx}`}>
              <TooltipTrigger asChild>
                <Stack className="group h-full min-w-0 flex-1 cursor-pointer items-center gap-[8px] text-[11px] font-medium text-[#6B6B78] dark:text-[#9698AE]">
                  <Box
                    className={cn(
                      'relative flex w-full flex-1 items-end justify-center overflow-hidden rounded-full bg-[#F1F0F6] transition-colors duration-150 group-hover:bg-[#E7E4F5] dark:bg-[#25283B] dark:group-hover:bg-[#2E324B]',
                      barMaxWidthClass,
                    )}
                  >
                    <Box
                      style={{ height: hasValue ? `${pct}%` : '10px' }}
                      className={cn(
                        'relative w-full origin-bottom rounded-full transition-[height,filter] duration-300 group-hover:brightness-110',
                        hasValue
                          ? 'bg-[linear-gradient(180deg,#7B61F0,#4A32C8)]'
                          : 'bg-[#DDD8F3] dark:bg-[#3A3E59]',
                      )}
                    >
                      {showDot && (
                        <Box className="absolute top-[10px] left-1/2 -ml-[4px] h-[8px] w-[8px] rounded-full bg-white/95" />
                      )}
                    </Box>
                  </Box>
                  <Text
                    className={cn(
                      'flex-none transition-colors duration-150 group-hover:text-[#4A32C8] dark:group-hover:text-[#A896FF]',
                      isPeak && 'font-bold text-[#4A32C8] dark:text-[#A896FF]',
                    )}
                  >
                    {item.label}
                  </Text>
                </Stack>
              </TooltipTrigger>
              <TooltipContent side="top">{item.tooltip}</TooltipContent>
            </Tooltip>
          );
        })}
      </Row>
    </Card>
  );
}

export interface RatioBreakdownCardProps {
  title: string;
  icon?: OmniBlockIconName;
  ratio: RatioBreakdown;
  blockedLabel: string;
  labels: {
    ads: string;
    trackers: string;
    malware: string;
    allowed: string;
  };
  summaryLabels?: {
    distribution: string;
    blocked: string;
    allowed: string;
    total: string;
    dominant?: string;
  };
  numberFormat?: Intl.NumberFormat;
  donutSize?: number;
  className?: string;
}

export function RatioBreakdownCard({
  title,
  icon = 'shield-check',
  ratio,
  blockedLabel,
  labels,
  summaryLabels,
  numberFormat,
  donutSize = 122,
  className,
}: RatioBreakdownCardProps) {
  const [hovered, setHovered] = React.useState<DonutCategory | null>(null);
  const fmt = React.useMemo(
    () => numberFormat ?? new Intl.NumberFormat('id-ID'),
    [numberFormat],
  );

  const legendRows = [
    { key: 'ads' as const, color: 'bg-[#5B3FD9]', label: labels.ads, pct: ratio.adsPct },
    {
      key: 'trackers' as const,
      color: 'bg-[#1B0F66] dark:bg-[#A896FF]',
      label: labels.trackers,
      pct: ratio.trackersPct,
    },
    { key: 'malware' as const, color: 'bg-[#B3A9E6]', label: labels.malware, pct: ratio.malwarePct },
    {
      key: 'allowed' as const,
      color: 'bg-[#E4E1F2] dark:bg-[#343850]',
      label: labels.allowed,
      pct: ratio.allowedPct,
    },
  ];

  const blockedCount = ratio.blockedCount ?? 0;
  const allowedCount = ratio.allowedCount ?? 0;
  const totalCount = ratio.totalCount ?? blockedCount + allowedCount;
  const hasCounts =
    typeof ratio.totalCount === 'number' ||
    typeof ratio.blockedCount === 'number' ||
    typeof ratio.allowedCount === 'number';
  const topThreat = [
    { label: labels.ads, pct: ratio.adsPct },
    { label: labels.trackers, pct: ratio.trackersPct },
    { label: labels.malware, pct: ratio.malwarePct },
  ].sort((a, b) => b.pct - a.pct)[0];
  const headerBadge =
    summaryLabels?.dominant ??
    (topThreat && topThreat.pct > 0 ? `${topThreat.label} ${topThreat.pct}%` : `${ratio.totalBlockedPct}%`);

  return (
    <Card className={cn('min-h-[260px] justify-between gap-[12px] xl:min-h-0', className)}>
      <Row className="flex-none justify-between gap-[10px]">
        <Row className="min-w-0 gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name={icon} size={16} />
          </Box>
          <Text className="truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {title}
          </Text>
        </Row>
        <Chip variant="brand" className="flex-none px-[8px] py-[2px] text-[10px] tabular-nums">
          {headerBadge}
        </Chip>
      </Row>

      {/* Top slot: ringkasan distribusi trafik + stacked progress bar */}
      <Stack className="flex-none gap-[6px]">
        <Row className="justify-between gap-[8px] text-[11px] text-[#6B6B78] dark:text-[#9698AE]">
          <Text className="truncate">{summaryLabels?.distribution ?? 'Distribusi trafik'}</Text>
          <Text className="flex-none font-semibold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
            {`${ratio.totalBlockedPct}% · ${ratio.allowedPct}%`}
          </Text>
        </Row>
        <Box className="flex h-[8px] w-full overflow-hidden rounded-full bg-[#ECEAF5] dark:bg-[#25283B]">
          {legendRows.map((seg) =>
            seg.pct > 0 ? (
              <Box
                key={seg.key}
                onMouseEnter={() => setHovered(seg.key)}
                onMouseLeave={() => setHovered(null)}
                style={{ width: `${seg.pct}%` }}
                className={cn(
                  'h-full cursor-pointer transition-opacity duration-150',
                  seg.color,
                  hovered !== null && hovered !== seg.key && 'opacity-40',
                )}
              />
            ) : null,
          )}
        </Box>
      </Stack>

      <Box className="flex min-h-0 flex-1 flex-col items-center justify-center gap-[12px] sm:flex-row sm:gap-[16px]">
        <Tooltip>
          <TooltipTrigger asChild>
            <Box className="flex-none cursor-pointer">
              <DonutChart
                totalPct={ratio.totalBlockedPct}
                adsPct={ratio.adsPct}
                trackersPct={ratio.trackersPct}
                malwarePct={ratio.malwarePct}
                label={blockedLabel}
                size={donutSize}
                activeCategory={hovered}
                onHoverCategory={setHovered}
              />
            </Box>
          </TooltipTrigger>
          <TooltipContent side="top">
            {`${labels.ads} ${ratio.adsPct}% · ${labels.trackers} ${ratio.trackersPct}% · ${labels.malware} ${ratio.malwarePct}%`}
          </TooltipContent>
        </Tooltip>

        <Stack className="w-full min-w-0 flex-1 gap-[4px]">
          {legendRows.map((row) => (
            <Row
              key={row.key}
              onMouseEnter={() => setHovered(row.key)}
              onMouseLeave={() => setHovered(null)}
              className={cn(
                'h-[24px] cursor-pointer justify-between gap-[8px] rounded-[8px] px-[8px] text-[12px] font-medium text-[#14121F] transition-colors duration-150 hover:bg-[#F4F3FB] dark:text-[#F2F2F8] dark:hover:bg-[#25283B]',
                hovered === row.key && 'bg-[#EFEFFB] dark:bg-[#2D3148]',
              )}
            >
              <Box className={cn('h-[9px] w-[9px] flex-none rounded-full', row.color)} />
              <Text className="min-w-0 flex-1 truncate">{row.label}</Text>
              <Text className="flex-none font-bold tabular-nums">{`${row.pct}%`}</Text>
            </Row>
          ))}
        </Stack>
      </Box>

      {/* Bottom slot: ringkasan jumlah permintaan diblokir / diizinkan / total */}
      <Box className="grid flex-none grid-cols-3 gap-[8px]">
        <Box className="min-w-0 rounded-[12px] bg-[#F4F1FF] px-[10px] py-[7px] dark:bg-[#262044]">
          <Text className="block truncate text-[10px] font-medium text-[#5B3FD9] dark:text-[#B8A9FF]">
            {summaryLabels?.blocked ?? 'Diblokir'}
          </Text>
          <Text className="mt-[2px] block truncate text-[13px] leading-tight font-bold tabular-nums text-[#2A1B8F] dark:text-white">
            {hasCounts ? fmt.format(blockedCount) : `${ratio.totalBlockedPct}%`}
          </Text>
        </Box>
        <Box className="min-w-0 rounded-[12px] bg-[#F7F6FB] px-[10px] py-[7px] dark:bg-[#25283B]">
          <Text className="block truncate text-[10px] font-medium text-[#6B6B78] dark:text-[#9698AE]">
            {summaryLabels?.allowed ?? labels.allowed}
          </Text>
          <Text className="mt-[2px] block truncate text-[13px] leading-tight font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
            {hasCounts ? fmt.format(allowedCount) : `${ratio.allowedPct}%`}
          </Text>
        </Box>
        <Box className="min-w-0 rounded-[12px] bg-[#F7F6FB] px-[10px] py-[7px] dark:bg-[#25283B]">
          <Text className="block truncate text-[10px] font-medium text-[#6B6B78] dark:text-[#9698AE]">
            {summaryLabels?.total ?? 'Total'}
          </Text>
          <Text className="mt-[2px] block truncate text-[13px] leading-tight font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
            {hasCounts ? fmt.format(totalCount) : `${ratio.totalBlockedPct + ratio.allowedPct}%`}
          </Text>
        </Box>
      </Box>
    </Card>
  );
}

export interface ScrollableAppRowItem {
  id: string;
  name: string;
  exeName: string;
  category: string;
  blockedCount: number;
  status?: AppEntry['status'];
  enabled?: boolean;
  iconDataUrl?: string | null;
}

export interface ScrollableAppsListCardProps {
  title: string;
  icon?: OmniBlockIconName;
  headerRight?: React.ReactNode;
  apps: ScrollableAppRowItem[];
  emptyText: string;
  blockedLabel: string;
  statusLabels?: {
    active: string;
    partial: string;
    disabled: string;
  };
  showStatus?: boolean;
  onItemClick?: (app: ScrollableAppRowItem) => void;
  listClassName?: string;
  className?: string;
  numberFormat: Intl.NumberFormat;
}

export function ScrollableAppsListCard({
  title,
  icon = 'app-shield',
  headerRight,
  apps,
  emptyText,
  blockedLabel,
  statusLabels,
  showStatus = true,
  onItemClick,
  listClassName,
  className,
  numberFormat,
}: ScrollableAppsListCardProps) {
  const maxBlocked = Math.max(1, ...apps.map((a) => a.blockedCount));

  return (
    <Card className={cn('min-h-[240px] gap-[12px] overflow-hidden xl:min-h-0', className)}>
      <Row className="flex-none justify-between gap-[10px]">
        <Row className="min-w-0 gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name={icon} size={16} />
          </Box>
          <Text className="truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {title}
          </Text>
          {apps.length > 0 && (
            <Chip variant="neutral" className="px-[7px] py-[2px] text-[10px] tabular-nums">
              {numberFormat.format(apps.length)}
            </Chip>
          )}
        </Row>
        {headerRight}
      </Row>

      <Stack
        className={cn(
          'ob-scroll max-h-[260px] min-h-0 flex-1 justify-start gap-[8px] overflow-y-auto pr-[4px] xl:max-h-none',
          listClassName,
        )}
      >
        {apps.length === 0 ? (
          <Box className="rounded-[14px] bg-[#F7F6FB] p-[16px] text-center text-[12px] text-[#6B6B78] dark:bg-[#25283B] dark:text-[#9698AE]">
            {emptyText}
          </Box>
        ) : (
          apps.map((app) => {
            const pct =
              app.blockedCount > 0
                ? Math.max(8, Math.min(100, Math.round((app.blockedCount / maxBlocked) * 100)))
                : 0;
            const isPartial = app.status === 'needs_permission';
            const isEnabled = app.enabled !== false;

            return (
              <Tooltip key={app.id}>
                <TooltipTrigger asChild>
                  <Row
                    onClick={() => onItemClick?.(app)}
                    className={cn(
                      'min-h-[52px] flex-none gap-[10px] rounded-[14px] bg-[#F7F6FB] px-[12px] py-[8px] transition-colors duration-150 sm:h-[52px] sm:gap-[12px] sm:py-0 dark:bg-[#25283B]',
                      onItemClick && 'cursor-pointer hover:bg-[#EFEFFB] dark:hover:bg-[#2E324B]',
                    )}
                  >
                    <AppBrandIcon
                      exeName={app.exeName || app.name}
                      name={app.name}
                      category={app.category}
                      iconDataUrl={app.iconDataUrl}
                      size={34}
                    />
                    <Box className="min-w-0 flex-1 text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
                      <Text className="block truncate">{app.name}</Text>
                      <Small className="mt-[2px] block truncate text-[10px]">
                        {app.category}
                        <Text className="sm:hidden">{` · ${numberFormat.format(app.blockedCount)} ${blockedLabel}`}</Text>
                      </Small>
                    </Box>
                    <Box className="hidden w-[104px] flex-none sm:block">
                      <Row className="mb-[5px] justify-between text-[10px] text-[#6B6B78] dark:text-[#9698AE]">
                        <Text className="text-[11px] font-bold tabular-nums text-[#14121F] dark:text-[#F2F2F8]">
                          {numberFormat.format(app.blockedCount)}
                        </Text>
                        <Text>{blockedLabel}</Text>
                      </Row>
                      <Box className="h-[6px] overflow-hidden rounded-full bg-[#E4E1F2] dark:bg-[#343850]">
                        <Box
                          style={{ width: `${pct}%` }}
                          className={cn(
                            'h-full rounded-full transition-[width] duration-300',
                            isPartial ? 'bg-[#E3A21A]' : 'bg-[#5B3FD9]',
                          )}
                        />
                      </Box>
                    </Box>
                    {showStatus && statusLabels && (
                      <Box className="flex w-[78px] flex-none justify-end">
                        {isPartial ? (
                          <Chip className="border-[#E3A21A] bg-[#FFF6E0] text-[#8A5A00] dark:border-[#9E7015] dark:bg-[#332712] dark:text-[#F6C453]">
                            {statusLabels.partial}
                          </Chip>
                        ) : (
                          <Chip variant={isEnabled ? 'brand' : 'neutral'}>
                            {isEnabled ? statusLabels.active : statusLabels.disabled}
                          </Chip>
                        )}
                      </Box>
                    )}
                  </Row>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {`${app.name}${app.exeName ? ` (${app.exeName})` : ''} · ${numberFormat.format(app.blockedCount)} ${blockedLabel}`}
                </TooltipContent>
              </Tooltip>
            );
          })
        )}
      </Stack>
    </Card>
  );
}

export interface ScrollableDomainsListCardProps {
  title: string;
  icon?: OmniBlockIconName;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  domains: DomainStat[];
  emptyText: string;
  formatCount: (count: number) => string;
  listClassName?: string;
  className?: string;
}

function getDomainVisual(category: string): {
  icon: OmniBlockIconName;
  badge: string;
  bar: string;
} {
  const low = category.toLowerCase();
  if (low.includes('malware') || low.includes('phish') || low.includes('badware')) {
    return {
      icon: 'shield-alert',
      badge: 'bg-[#FDE8E6] text-[#C9372C] dark:bg-[#3B1E1C] dark:text-[#F29B89]',
      bar: 'bg-[#C9372C]',
    };
  }
  if (low.includes('track')) {
    return {
      icon: 'tracker-block',
      badge: 'bg-[#EDEAFB] text-[#4A32C8] dark:bg-[#2A234E] dark:text-[#A896FF]',
      bar: 'bg-[#5B3FD9]',
    };
  }
  return {
    icon: 'ad-block',
    badge: 'bg-[#DFF5EE] text-[#0B7A5C] dark:bg-[#133329] dark:text-[#4CD9B0]',
    bar: 'bg-[#0B7A5C]',
  };
}

export function ScrollableDomainsListCard({
  title,
  icon = 'domain-block',
  headerRight,
  footer,
  domains,
  emptyText,
  formatCount,
  listClassName,
  className,
}: ScrollableDomainsListCardProps) {
  const maxCount = Math.max(1, ...domains.map((d) => d.count));

  return (
    <Card className={cn('min-h-[240px] gap-[12px] overflow-hidden xl:min-h-0', className)}>
      <Row className="flex-none justify-between gap-[10px]">
        <Row className="min-w-0 gap-[10px]">
          <Box className="grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px] bg-[#F1EEFF] text-[#5B3FD9] dark:bg-[#2A234E] dark:text-[#A896FF]">
            <Icon name={icon} size={16} />
          </Box>
          <Text className="truncate text-[13px] font-semibold text-[#14121F] dark:text-[#F2F2F8]">
            {title}
          </Text>
          {domains.length > 0 && (
            <Chip variant="neutral" className="px-[7px] py-[2px] text-[10px] tabular-nums">
              {domains.length}
            </Chip>
          )}
        </Row>
        {headerRight}
      </Row>

      <Stack
        className={cn(
          'ob-scroll max-h-[220px] min-h-0 flex-1 justify-start gap-[10px] overflow-y-auto pr-[4px] xl:max-h-none',
          listClassName,
        )}
      >
        {domains.length === 0 ? (
          <Text className="text-[11px] text-[#6B6B78] dark:text-[#9698AE]">{emptyText}</Text>
        ) : (
          domains.map((dom) => {
            const vis = getDomainVisual(dom.category);
            const pct = Math.max(10, Math.min(100, Math.round((dom.count / maxCount) * 100)));
            return (
              <Row
                key={`${dom.domain}-${dom.category}`}
                className="min-w-0 flex-none gap-[10px] text-[12px] font-semibold text-[#14121F] dark:text-[#F2F2F8]"
              >
                <Box
                  className={cn(
                    'grid h-[30px] w-[30px] flex-none place-items-center rounded-[9px]',
                    vis.badge,
                  )}
                >
                  <Icon name={vis.icon} size={15} />
                </Box>
                <Box className="min-w-0 flex-1 overflow-hidden">
                  <Row className="justify-between gap-[6px]">
                    <Text className="min-w-0 flex-1 truncate" title={dom.domain}>
                      {dom.domain}
                    </Text>
                    <Small className="flex-none text-[10px] tabular-nums">
                      {formatCount(dom.count)}
                    </Small>
                  </Row>
                  <Box className="mt-[6px] h-[4px] overflow-hidden rounded-full bg-[#E4E1F2] dark:bg-[#2C3045]">
                    <Box
                      style={{ width: `${pct}%` }}
                      className={cn('h-full rounded-full transition-[width] duration-300', vis.bar)}
                    />
                  </Box>
                </Box>
              </Row>
            );
          })
        )}
      </Stack>

      {footer && <Box className="flex-none">{footer}</Box>}
    </Card>
  );
}
