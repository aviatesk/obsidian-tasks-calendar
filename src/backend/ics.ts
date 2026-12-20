import { EventInput } from '@fullcalendar/core';
import { DateTime } from 'luxon';
import {
  ExternalSource,
  externalSourceLabel,
  externalSourceName,
} from '../TasksCalendarSettings';
import { createLogger } from '../logging';

const logger = createLogger('IcsParser');

export function parseIcsEvents(
  content: string,
  source: ExternalSource
): EventInput[] {
  const lines = unfoldLines(content);
  const events: EventInput[] = [];
  let inEvent = false;
  let eventProps: Map<string, string> = new Map();

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      eventProps = new Map();
      continue;
    }
    if (line === 'END:VEVENT') {
      inEvent = false;
      try {
        const event = buildEvent(eventProps, source);
        if (event) events.push(event);
      } catch (error) {
        logger.warn(`Skipping malformed VEVENT: ${error}`);
      }
      continue;
    }
    if (inEvent) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.substring(0, colonIdx);
      const value = line.substring(colonIdx + 1);
      eventProps.set(key, value);
    }
  }

  return events;
}

function unfoldLines(raw: string): string[] {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n')
    .filter(line => line.length > 0);
}

function unescapeIcsText(s: string): string {
  return s
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

interface IcsDateResult {
  date: Date;
  allDay: boolean;
}

function parseIcsDate(key: string, value: string): IcsDateResult | null {
  const params = key.split(';');
  const isDateOnly = params.some(p => p === 'VALUE=DATE');
  const tzidParam = params.find(p => p.startsWith('TZID='));

  if (isDateOnly) {
    const dt = DateTime.fromFormat(value, 'yyyyMMdd');
    if (!dt.isValid) return null;
    return { date: dt.toJSDate(), allDay: true };
  }

  if (value.endsWith('Z')) {
    const dt = DateTime.fromFormat(value.slice(0, -1), "yyyyMMdd'T'HHmmss", {
      zone: 'UTC',
    });
    if (!dt.isValid) return null;
    return { date: dt.toJSDate(), allDay: false };
  }

  if (tzidParam) {
    const tzid = tzidParam.substring('TZID='.length);
    const dt = DateTime.fromFormat(value, "yyyyMMdd'T'HHmmss", { zone: tzid });
    if (!dt.isValid) return null;
    return { date: dt.toJSDate(), allDay: false };
  }

  const dt = DateTime.fromFormat(value, "yyyyMMdd'T'HHmmss");
  if (!dt.isValid) return null;
  return { date: dt.toJSDate(), allDay: false };
}

function findProp(
  props: Map<string, string>,
  prefix: string
): { key: string; value: string } | null {
  for (const [key, value] of props) {
    if (key === prefix || key.startsWith(prefix + ';')) {
      return { key, value };
    }
  }
  return null;
}

function buildEvent(
  props: Map<string, string>,
  source: ExternalSource
): EventInput | null {
  const startEntry = findProp(props, 'DTSTART');
  if (!startEntry) return null;

  const startResult = parseIcsDate(startEntry.key, startEntry.value);
  if (!startResult) return null;

  let end: Date | undefined;
  let allDay = startResult.allDay;
  const endEntry = findProp(props, 'DTEND');
  if (endEntry) {
    const endResult = parseIcsDate(endEntry.key, endEntry.value);
    if (endResult) {
      end = endResult.date;
      allDay = allDay && endResult.allDay;
    }
  }

  const textProp = (name: string) => {
    const value = findProp(props, name)?.value;
    return value ? unescapeIcsText(value) : undefined;
  };
  const description = textProp('DESCRIPTION');
  const location = textProp('LOCATION');

  return {
    title: textProp('SUMMARY') ?? externalSourceLabel(source),
    start: startResult.date,
    end,
    allDay,
    backgroundColor: source.color,
    textColor: textColorOn(source.color),
    // A timed event within one day would otherwise be a dot event, which
    // ignores the background color and takes the tasks' accent color.
    display: 'block',
    classNames: ['tasks-calendar-event-external'],
    editable: false,
    extendedProps: {
      isExternal: true,
      opacity: source.opacity,
      ...(description && { description }),
      ...(location && { location }),
      sourceName: externalSourceName(source),
      sourceLabel: externalSourceLabel(source),
    },
  };
}

/**
 * Below this contrast with white, event titles on a light color such as
 * yellow are hard to read. Mid tones such as the default blue read better
 * with white than their contrast suggests, so white is kept above it.
 */
const MIN_CONTRAST_WITH_WHITE = 3;

/** Black on light colors, the theme's text on accent (white) otherwise. */
function textColorOn(color: string): string {
  const luminance = relativeLuminance(color);
  if (luminance === null) return 'var(--text-on-accent)';
  const contrastWithWhite = 1.05 / (luminance + 0.05);
  return contrastWithWhite < MIN_CONTRAST_WITH_WHITE
    ? 'black'
    : 'var(--text-on-accent)';
}

/** The WCAG relative luminance of a `#rrggbb` color. */
function relativeLuminance(color: string): number | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return null;
  const [r, g, b] = [0, 2, 4].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
