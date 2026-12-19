import * as React from 'react';
import { Command } from 'cmdk';
import { Dialog, DialogContent, DialogTitle } from './Overlays';
import { Icon } from './Icon';
import { cn } from '@/lib/cn';

export interface CommandPaletteItem {
  id: string;
  label: string;
  group: string;
  description?: string;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  placeholder,
  emptyLabel,
  items,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placeholder: string;
  emptyLabel: string;
  items: CommandPaletteItem[];
}) {
  const groups = React.useMemo(() => {
    const map = new Map<string, CommandPaletteItem[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100dvw-24px)] max-w-[520px] overflow-hidden p-0">
        <DialogTitle className="sr-only">{placeholder}</DialogTitle>
        <Command className="flex w-full flex-col bg-white dark:bg-[#1E2030]">
          <div className="flex h-[48px] items-center gap-[10px] border-b border-[#ECECF1] px-[16px] dark:border-[#2A2D40]">
            <Icon
              name="search"
              size={16}
              className="text-[#14121F] dark:text-[#F2F2F8]"
            />
            <Command.Input
              placeholder={placeholder}
              className="h-full w-full border-0 bg-transparent text-[13px] text-[#14121F] placeholder:text-[#6B6B78] focus:outline-none dark:text-[#F2F2F8] dark:placeholder:text-[#9698AE]"
            />
          </div>
          <Command.List className="max-h-[320px] overflow-y-auto p-[8px]">
            <Command.Empty className="py-[24px] text-center text-[12px] text-[#6B6B78] dark:text-[#9698AE]">
              {emptyLabel}
            </Command.Empty>
            {groups.map(([groupName, groupItems]) => (
              <Command.Group
                key={groupName}
                heading={groupName}
                className="px-[4px] py-[4px] text-[10px] font-semibold tracking-[0.06em] text-[#6B6B78] uppercase dark:text-[#9698AE]"
              >
                {groupItems.map((item) => (
                  <Command.Item
                    key={item.id}
                    value={`${item.label} ${item.description ?? ''} ${item.group}`}
                    onSelect={() => {
                      item.onSelect();
                      onOpenChange(false);
                    }}
                    className={cn(
                      'mt-[2px] flex cursor-pointer items-center justify-between rounded-[10px] px-[10px] py-[8px] text-[13px] font-medium normal-case tracking-normal text-[#14121F] transition-colors aria-selected:bg-[#F1EEFF] aria-selected:text-[#4A32C8] dark:text-[#F2F2F8] dark:aria-selected:bg-[#2A234E] dark:aria-selected:text-[#C5B8FF]',
                    )}
                  >
                    <span>{item.label}</span>
                    {item.description && (
                      <span className="text-[11px] font-normal text-[#6B6B78] dark:text-[#9698AE]">
                        {item.description}
                      </span>
                    )}
                  </Command.Item>
                ))}
              </Command.Group>
            ))}
          </Command.List>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
