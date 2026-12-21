import type { EventInput } from '@fullcalendar/core';
import type { App } from 'obsidian';
import type { ConfigManager } from '../ConfigManager';
import { createLogger } from '../logging';
import { formatDateForTask } from './date';
import { getDataviewApi } from './dataview';
import getTasksAsEvents, { type ExtendedProps } from './query';

const logger = createLogger('DayStats');

export type TaskCategory = 'incomplete' | 'completed' | 'other';

export const TASK_CATEGORIES: TaskCategory[] = [
  'incomplete',
  'completed',
  'other',
];

export type DayTaskCounts = Record<TaskCategory, number>;

/** Task counts by day, keyed by `YYYY-MM-DD` in the local time zone. */
export type DayTaskCountMap = Map<string, DayTaskCounts>;

export function dayKey(date: Date): string {
  return formatDateForTask(date, true, false);
}

function categoryOf(status: string): TaskCategory {
  if (status === ' ') return 'incomplete';
  if (status === 'x' || status === 'X') return 'completed';
  return 'other';
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Counts the tasks of each day that the events cover, as the calendar shows
 * them: an event that spans several days counts on each of them. The ghost
 * events of the next instances of recurring tasks are left out.
 */
export function countTasksByDay(events: EventInput[]): DayTaskCountMap {
  const counts: DayTaskCountMap = new Map();
  for (const event of events) {
    const props = event.extendedProps as ExtendedProps | undefined;
    const { start, end } = event;
    if (!props || props.isGhost || !(start instanceof Date)) continue;

    const category = categoryOf(props.status);
    const last = startOfDay(
      end instanceof Date && end > start ? new Date(end.getTime() - 1) : start
    );
    for (
      let day = startOfDay(start);
      day <= last;
      day = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1)
    ) {
      const key = dayKey(day);
      const dayCounts = counts.get(key) ?? {
        incomplete: 0,
        completed: 0,
        other: 0,
      };
      dayCounts[category]++;
      counts.set(key, dayCounts);
    }
  }
  return counts;
}

/**
 * Counts by day the tasks of the active calendar, or returns null when they
 * cannot be read, as without Dataview.
 */
export function collectDayTaskCounts(
  app: App,
  configManager: ConfigManager
): DayTaskCountMap | null {
  const dataviewApi = getDataviewApi(app);
  if (!dataviewApi) return null;
  let events: EventInput[];
  try {
    events = getTasksAsEvents(dataviewApi, configManager.getCalendarSettings());
  } catch (error) {
    logger.warn(`Failed to count tasks by day: ${error}`);
    return null;
  }
  return countTasksByDay(events);
}
