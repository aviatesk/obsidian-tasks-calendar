import React, { useEffect, useRef } from 'react';
import { type App, Component, Keymap, MarkdownRenderer } from 'obsidian';
import { displayText } from '../backend/display-text';
import { HOVER_LINK_SOURCE } from '../TasksCalendarSettings';
import { createLogger } from '../logging';

const logger = createLogger('TaskText');

interface TaskTextProps {
  app: App;
  markdown: string;
  sourcePath: string;
  onOpenLink: () => void;
}

/**
 * The text of a task rendered as Markdown. Its links open their note on a
 * click, without the click reaching the elements around them, and preview it
 * on a hover with the modifier key.
 */
export const TaskText: React.FC<TaskTextProps> = ({
  app,
  markdown,
  sourcePath,
  onOpenLink,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.setText(displayText(markdown));
    const renderTarget = createDiv();
    const component = new Component();
    component.load();
    let isStale = false;

    void (async () => {
      try {
        await MarkdownRenderer.render(
          app,
          markdown,
          renderTarget,
          sourcePath,
          component
        );
      } catch (error) {
        logger.warn(`Failed to render task text: ${error}`);
        return;
      }
      if (!isStale) container.replaceChildren(...renderTarget.childNodes);
    })();

    return () => {
      isStale = true;
      component.unload();
    };
  }, [app, markdown, sourcePath]);

  const handleClick = (event: React.MouseEvent<HTMLDivElement>) => {
    const link = (event.target as HTMLElement).closest('a');
    if (!link) return;

    event.stopPropagation();
    if (!link.classList.contains('internal-link')) return;

    event.preventDefault();
    const linktext = link.getAttribute('data-href');
    if (!linktext) return;

    void app.workspace.openLinkText(
      linktext,
      sourcePath,
      Keymap.isModEvent(event.nativeEvent)
    );
    onOpenLink();
  };

  const handleMouseOver = (event: React.MouseEvent<HTMLDivElement>) => {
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
  };

  return (
    <div
      ref={containerRef}
      className="task-click-tooltip-main-text-markdown markdown-rendered"
      onClick={handleClick}
      onMouseOver={handleMouseOver}
    />
  );
};
