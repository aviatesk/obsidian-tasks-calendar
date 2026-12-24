/**
 * Returns the current date formatted as YYYY-MM-DD, or as YYYY-MM-DDTHH:mm
 * when `withTime` is set, in the local time zone
 *
 * The local time, not UTC, is used so that task completion dates reflect when
 * the user actually marked the task as complete in their time zone.
 */
export function getCurrentDateFormatted(withTime: boolean): string {
  return formatDateForTask(new Date(), !withTime, false);
}

/**
 * Whether the value of a date property holds a time, i.e. the task is timed
 * rather than all-day
 */
export function hasTime(value: unknown): boolean {
  return typeof value === 'string' && value.includes('T');
}

/** The step between the minutes that the date picker offers on phones. */
export const MINUTE_STEP = 5;

/**
 * The time of day nearest to that of a date in steps of `MINUTE_STEP`, without
 * going on to the next day
 */
export function nearestTimeStep(date: Date): { hour: number; minute: number } {
  const minutes = date.getHours() * 60 + date.getMinutes();
  const nearest = Math.min(
    Math.round(minutes / MINUTE_STEP) * MINUTE_STEP,
    24 * 60 - MINUTE_STEP
  );
  return { hour: Math.floor(nearest / 60), minute: nearest % 60 };
}

/**
 * Formats a date for inclusion in a task, handling all-day events correctly
 *
 * @param date The date to format
 * @param isAllDay Whether the event is an all-day event
 * @param isEndDate Whether the date is an end date (needs adjustment for all-day events)
 * @returns Formatted date string
 */
export function formatDateForTask(
  date: Date,
  isAllDay: boolean,
  isEndDate: boolean
): string {
  // Create copy of the date to avoid modifying the original
  let dateToFormat = new Date(date);

  // For all-day events with end dates, subtract one day to align with calendar display
  if (isAllDay && isEndDate) {
    dateToFormat = new Date(dateToFormat.getTime() - 24 * 60 * 60 * 1000);
  }

  if (isAllDay) {
    // Format as YYYY-MM-DD for all-day events
    const year = dateToFormat.getFullYear();
    const month = (dateToFormat.getMonth() + 1).toString().padStart(2, '0');
    const day = dateToFormat.getDate().toString().padStart(2, '0');
    return `${year}-${month}-${day}`;
  } else {
    // For events with time, use ISO format but ensure it's in local timezone
    const year = dateToFormat.getFullYear();
    const month = (dateToFormat.getMonth() + 1).toString().padStart(2, '0');
    const day = dateToFormat.getDate().toString().padStart(2, '0');
    const hours = dateToFormat.getHours().toString().padStart(2, '0');
    const minutes = dateToFormat.getMinutes().toString().padStart(2, '0');
    return `${year}-${month}-${day}T${hours}:${minutes}`;
  }
}
