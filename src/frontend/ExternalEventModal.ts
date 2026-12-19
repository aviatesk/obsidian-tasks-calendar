import { App, Modal, setIcon } from 'obsidian';
import { EventApi } from '@fullcalendar/core';

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
};
const TIME_FORMAT: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: 'numeric',
};

/**
 * Formats the range like the task tooltip does, but leaves out the end's
 * date when a timed event ends on the day it starts. All-day ends are
 * exclusive, so the range shows the day before.
 */
export function formatEventRange(
  start: Date,
  end: Date | null,
  allDay: boolean
): string {
  const date = (d: Date) => d.toLocaleDateString(undefined, DATE_FORMAT);
  const dateTime = (d: Date) =>
    d.toLocaleString(undefined, { ...DATE_FORMAT, ...TIME_FORMAT });

  if (allDay) {
    if (!end) return date(start);
    const lastDay = new Date(end);
    lastDay.setDate(lastDay.getDate() - 1);
    return lastDay <= start
      ? date(start)
      : `${date(start)} to ${date(lastDay)}`;
  }
  if (!end) return dateTime(start);
  const endText =
    start.toDateString() === end.toDateString()
      ? end.toLocaleTimeString(undefined, TIME_FORMAT)
      : dateTime(end);
  return `${dateTime(start)} → ${endText}`;
}

/** Shows an event of an external calendar source, which cannot be edited. */
export class ExternalEventModal extends Modal {
  constructor(
    app: App,
    private readonly event: EventApi
  ) {
    super(app);
    this.modalEl.addClass(
      'tasks-calendar-task-tooltip-modal',
      'tasks-calendar-external-event-modal'
    );
  }

  onOpen(): void {
    const { event } = this;
    const props = event.extendedProps;
    const root = this.contentEl.createDiv({ cls: 'task-click-tooltip' });

    const titleText = root
      .createDiv({ cls: 'task-click-tooltip-title' })
      .createDiv({ cls: 'task-click-tooltip-title-text' });
    const swatch = titleText.createSpan({
      cls: 'tasks-calendar-external-source-swatch',
    });
    swatch.style.backgroundColor = event.backgroundColor;
    titleText.createSpan({ text: String(props.sourceLabel ?? '') });

    const content = root.createDiv({ cls: 'task-click-tooltip-content' });
    content.createDiv({
      cls: 'task-click-tooltip-main-text',
      text: event.title,
    });

    const info = content.createDiv({ cls: 'task-click-tooltip-info' });
    if (event.start) {
      this.addInfo(
        info,
        'calendar',
        formatEventRange(event.start, event.end, event.allDay)
      );
    }
    if (typeof props.location === 'string') {
      this.addInfo(info, 'map-pin', props.location);
    }
    if (typeof props.description === 'string') {
      this.addInfo(info, 'align-left', props.description);
    }
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private addInfo(parentEl: HTMLElement, icon: string, text: string): void {
    const item = parentEl.createDiv({ cls: 'task-click-tooltip-info-item' });
    setIcon(item.createSpan({ cls: 'task-click-tooltip-icon-small' }), icon);
    item.createSpan({
      cls: 'task-click-tooltip-info-text tasks-calendar-external-event-text',
      text,
    });
  }
}
