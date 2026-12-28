'use client';
// ActionMenu — the "more actions" (…) menu of a table row, card or list item. Secondary actions live
// here so a row shows at most one primary button next to it. Destructive items are drawn last, after
// a separator; the action itself must still confirm (Modal) before it destroys anything.
// Built on DropdownMenu (menu button pattern: arrow keys, typeahead, Esc returns focus).
import type { ReactNode } from 'react';
import { MoreHorizontalIcon } from '../icons/index.ts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './dropdown-menu.tsx';
import { IconButton } from './icon-button.tsx';

export interface ActionMenuItem {
  label: string;
  onSelect: () => void;
  icon?: ReactNode;
  destructive?: boolean;
  disabled?: boolean;
}

export interface ActionMenuProps {
  /** Names the trigger for the row it belongs to, e.g. "Options for invoice 1042". Required. */
  label: string;
  items: ActionMenuItem[];
  align?: 'start' | 'end';
  size?: 'sm' | 'md';
}

export function ActionMenu({ label, items, align = 'end', size = 'sm' }: ActionMenuProps) {
  const regular = items.filter((item) => !item.destructive);
  const destructive = items.filter((item) => item.destructive);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {/* Stop the click here so a clickable row behind the menu does not also open. */}
        <IconButton
          icon={<MoreHorizontalIcon />}
          label={label}
          variant="ghost"
          size={size}
          tooltip={false}
          onClick={(event) => event.stopPropagation()}
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        data-slot="action-menu"
        onClick={(event) => event.stopPropagation()}
      >
        {regular.map((item) => (
          <DropdownMenuItem
            key={item.label}
            icon={item.icon}
            disabled={item.disabled}
            onSelect={item.onSelect}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
        {regular.length > 0 && destructive.length > 0 && <DropdownMenuSeparator />}
        {destructive.map((item) => (
          <DropdownMenuItem
            key={item.label}
            icon={item.icon}
            disabled={item.disabled}
            destructive
            onSelect={item.onSelect}
          >
            {item.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
