import type { App } from 'obsidian';

/**
 * The state of a calendar kept on each device in `localStorage` rather than
 * in data.json, which Obsidian Sync shares across devices.
 */
export interface CalendarLocalState {
  tasksHidden: boolean;
  hiddenSources: string[]; // names given by `externalSourceName`
  lastDestination?: string; // the destination of the last task created
}

const DEFAULT_LOCAL_STATE: CalendarLocalState = {
  tasksHidden: false,
  hiddenSources: [],
};

function localStateKey(calendarId: string): string {
  return `tasks-calendar-${calendarId}`;
}

export function loadCalendarLocalState(
  app: App,
  calendarId: string
): CalendarLocalState {
  const saved = app.loadLocalStorage(
    localStateKey(calendarId)
  ) as Partial<CalendarLocalState> | null;
  return { ...DEFAULT_LOCAL_STATE, ...saved };
}

export function saveCalendarLocalState(
  app: App,
  calendarId: string,
  state: CalendarLocalState | null
): void {
  app.saveLocalStorage(localStateKey(calendarId), state);
}
