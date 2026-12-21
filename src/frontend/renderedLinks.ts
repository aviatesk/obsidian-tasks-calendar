import type React from 'react';
import { type App, Keymap } from 'obsidian';
import { HOVER_LINK_SOURCE } from '../TasksCalendarSettings';

/**
 * Opens the note of an internal link clicked in rendered Markdown. Returns
 * whether the click was on a link; other links, such as external ones, are
 * left to their default action.
 */
export function openClickedLink(
  app: App,
  event: React.MouseEvent,
  sourcePath: string,
  onOpenLink: () => void
): boolean {
  const link = (event.target as HTMLElement).closest('a');
  if (!link) return false;
  if (!link.classList.contains('internal-link')) return true;

  event.preventDefault();
  const linktext = link.getAttribute('data-href');
  if (!linktext) return true;

  void app.workspace.openLinkText(
    linktext,
    sourcePath,
    Keymap.isModEvent(event.nativeEvent)
  );
  onOpenLink();
  return true;
}

/**
 * Shows the preview of an internal link hovered in rendered Markdown, when
 * the modifier key that the hover setting asks for is held.
 */
export function previewHoveredLink(
  app: App,
  event: React.MouseEvent,
  sourcePath: string
): void {
  const link = (event.target as HTMLElement).closest('a.internal-link');
  const linktext = link?.getAttribute('data-href');
  if (!link || !linktext) return;

  app.workspace.trigger('hover-link', {
    event: event.nativeEvent,
    source: HOVER_LINK_SOURCE,
    hoverParent: { hoverPopover: null },
    targetEl: link,
    linktext,
    sourcePath,
  });
}
