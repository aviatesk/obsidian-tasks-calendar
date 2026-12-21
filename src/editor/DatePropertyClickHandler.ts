import { type App, TFile } from 'obsidian';
import type { ConfigManager } from '../ConfigManager';
import { DateTimePickerNativeModal } from '../frontend/DateTimePickerModal';
import { formatDateForTask, getCurrentDateFormatted } from '../backend/date';
import { displayText } from '../backend/display-text';
import {
  type ParsedTask,
  parseTask,
  getTaskProperty,
  setTaskProperty,
  removeTaskProperty,
  reconstructTask,
} from '../backend/parse';
import handleError from '../backend/error-handling';
import { createLogger } from '../logging';
import {
  type TaskLocation,
  fileTaskLocation,
  processTaskLine,
} from './TaskLocation';

const logger = createLogger('DatePropertyClickHandler');

const DATE_VALUE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;

export function parseDateValue(value: string): Date | null {
  if (!DATE_VALUE_PATTERN.test(value)) return null;
  const isAllDay = !value.includes('T');
  return new Date(isAllDay ? value + 'T00:00:00' : value);
}

function isRangeProperty(
  propertyName: string,
  startDateProperty: string,
  endDateProperty: string
): boolean {
  return propertyName === startDateProperty || propertyName === endDateProperty;
}

export function openDatePropertyPicker(params: {
  app: App;
  configManager: ConfigManager;
  targetEl: HTMLElement;
  currentValue: string;
  propertyName: string;
  filePath: string;
  lineNumber: number;
  startDateProperty: string;
  endDateProperty: string;
}): void {
  const {
    app,
    configManager,
    currentValue,
    propertyName,
    filePath,
    lineNumber,
    startDateProperty,
    endDateProperty,
  } = params;

  if (!DATE_VALUE_PATTERN.test(currentValue)) return;

  const file = app.vault.getAbstractFileByPath(filePath);
  if (!(file instanceof TFile)) return;

  void app.vault.cachedRead(file).then(content => {
    const lines = content.split('\n');
    if (lineNumber < 0 || lineNumber >= lines.length) return;

    let parsed;
    try {
      parsed = parseTask(lines[lineNumber]);
    } catch {
      return;
    }

    const location = fileTaskLocation(app, file, lines, lineNumber);
    const rangeMode = isRangeProperty(
      propertyName,
      startDateProperty,
      endDateProperty
    );

    if (rangeMode) {
      openRangeDatePicker(
        app,
        configManager,
        location,
        parsed,
        currentValue,
        startDateProperty,
        endDateProperty
      );
    } else {
      openSingleDatePicker(
        app,
        configManager,
        location,
        parsed,
        currentValue,
        propertyName
      );
    }
  });
}

/**
 * Opens the date picker for the dates of a task, on its date or start date,
 * or on today for a task without dates.
 */
export function openTaskDatePicker(
  app: App,
  configManager: ConfigManager,
  location: TaskLocation,
  startDateProperty: string,
  endDateProperty: string
): void {
  const parsed = parseTask(location.taskLine);
  const currentValue =
    [
      getTaskProperty(parsed, endDateProperty),
      getTaskProperty(parsed, startDateProperty),
    ].find(value => value !== undefined && DATE_VALUE_PATTERN.test(value)) ??
    getCurrentDateFormatted(false);
  openRangeDatePicker(
    app,
    configManager,
    location,
    parsed,
    currentValue,
    startDateProperty,
    endDateProperty
  );
}

function openRangeDatePicker(
  app: App,
  configManager: ConfigManager,
  location: TaskLocation,
  parsed: ParsedTask,
  currentValue: string,
  startDateProperty: string,
  endDateProperty: string
): void {
  const startValue = getTaskProperty(parsed, startDateProperty);
  const endValue = getTaskProperty(parsed, endDateProperty);

  const startDate = startValue ? parseDateValue(startValue) : null;
  const endDate = endValue ? parseDateValue(endValue) : null;

  const hasRange = startDate && endDate;
  const isAllDay = hasRange
    ? !startValue!.includes('T')
    : !currentValue.includes('T');
  const initialStartDate = hasRange
    ? startDate
    : new Date(isAllDay ? currentValue + 'T00:00:00' : currentValue);
  const initialEndDate = hasRange ? endDate : null;

  new DateTimePickerNativeModal(app, {
    configManager,
    title: displayText(parsed.content) || undefined,
    initialStartDate,
    initialEndDate,
    isAllDay,
    onDone: (
      newStartDate: Date,
      newEndDate: Date | null,
      doneIsAllDay: boolean
    ) => {
      void processTaskLine(location, (lineContent: string) => {
        const task = parseTask(lineContent);

        if (newEndDate) {
          const formattedStart = formatDateForTask(
            newStartDate,
            doneIsAllDay,
            false
          );
          const formattedEnd = formatDateForTask(
            newEndDate,
            doneIsAllDay,
            true
          );
          let updated = setTaskProperty(
            task,
            startDateProperty,
            formattedStart
          );
          updated = setTaskProperty(updated, endDateProperty, formattedEnd);
          return reconstructTask(updated);
        }

        let updated = removeTaskProperty(task, startDateProperty);
        const newValue = formatDateForTask(newStartDate, doneIsAllDay, false);
        updated = setTaskProperty(updated, endDateProperty, newValue);
        return reconstructTask(updated);
      }).catch(error => {
        handleError(error, 'Failed to update date property', logger);
      });
    },
  }).open();
}

function openSingleDatePicker(
  app: App,
  configManager: ConfigManager,
  location: TaskLocation,
  parsed: ParsedTask,
  currentValue: string,
  propertyName: string
): void {
  const isAllDay = !currentValue.includes('T');
  const initialDate = new Date(
    isAllDay ? currentValue + 'T00:00:00' : currentValue
  );

  new DateTimePickerNativeModal(app, {
    configManager,
    title: displayText(parsed.content) || undefined,
    initialStartDate: initialDate,
    initialEndDate: null,
    isAllDay,
    onDone: (
      newDate: Date,
      _newEndDate: Date | null,
      doneIsAllDay: boolean
    ) => {
      void processTaskLine(location, (lineContent: string) => {
        const task = parseTask(lineContent);
        const newValue = formatDateForTask(newDate, doneIsAllDay, false);
        const updated = setTaskProperty(task, propertyName, newValue);
        return reconstructTask(updated);
      }).catch(error => {
        handleError(error, 'Failed to update date property', logger);
      });
    },
  }).open();
}
