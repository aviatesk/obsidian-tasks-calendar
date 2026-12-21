import {
  type LucideIcon,
  Circle,
  CircleChevronRight,
  CircleSlash,
  CircleMinus,
  CircleAlert,
  CircleHelp,
  CircleCheck,
} from 'lucide-react';

interface StatusIcon {
  component: LucideIcon;
  name: string; // The name of the same icon for Obsidian's `setIcon`
}

const DEFAULT_STATUS_ICON: StatusIcon = { component: Circle, name: 'circle' };

const STATUS_ICONS: Record<string, StatusIcon> = {
  x: { component: CircleCheck, name: 'circle-check' },
  '/': { component: CircleSlash, name: 'circle-slash' },
  '-': { component: CircleMinus, name: 'circle-minus' },
  '>': { component: CircleChevronRight, name: 'circle-chevron-right' },
  '!': { component: CircleAlert, name: 'circle-alert' },
  '?': { component: CircleHelp, name: 'circle-help' },
};

function findStatusIcon(status: string | null | undefined): StatusIcon {
  const key = (status ?? '').trim().toLowerCase();
  return STATUS_ICONS[key] ?? DEFAULT_STATUS_ICON;
}

export function getStatusIcon(status: string | null | undefined) {
  return findStatusIcon(status).component;
}

export function getStatusIconName(status: string | null | undefined): string {
  return findStatusIcon(status).name;
}
