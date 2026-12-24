import { type App, Menu } from 'obsidian';
import type { ConfigManager } from '../ConfigManager';
import { archiveActionLabel, archiveTaskEditor } from '../backend/archive';
import { changeTaskBlockStatus } from '../backend/update';
import { deleteTaskBlock } from '../backend/delete';
import { getTaskProperty, parseTask } from '../backend/parse';
import { DROPDOWN_STATUS_OPTIONS, isClosedStatus } from '../backend/status';
import handleError from '../backend/error-handling';
import { ConfirmModal } from '../frontend/ConfirmModal';
import { getStatusIconName } from '../frontend/statusIcon';
import { createLogger } from '../logging';
import { openTaskDatePicker, parseDateValue } from './DatePropertyClickHandler';
import { type TaskLocation, processTaskBlock } from './TaskLocation';

const logger = createLogger('TaskCheckbox');

export interface TaskCheckboxHost {
  app: App;
  configManager: ConfigManager;
  showDateInCalendar(date: Date): Promise<void>;
}

export const TASK_CHECKBOX_SELECTOR = 'input.task-list-item-checkbox';

export interface CheckboxTask {
  checkbox: HTMLInputElement;
  location: TaskLocation;
}

/**
 * Returns the task checkbox that an event targets, if the checkboxes in notes
 * are handled at all.
 */
export function getTaskCheckbox(
  host: TaskCheckboxHost,
  target: EventTarget | null
): HTMLInputElement | null {
  if (!host.configManager.get('handleNoteCheckboxes')) return null;
  // Not `instanceof`, which fails for elements of popout windows
  const element = target as Partial<HTMLElement> | null;
  if (!element?.matches?.(TASK_CHECKBOX_SELECTOR)) return null;
  return element as HTMLInputElement;
}

/**
 * Content rendered from elsewhere, whose checkboxes stand for lines of other
 * notes or are handled by other plugins, such as embedded notes and code
 * blocks of Dataview queries.
 */
const FOREIGN_CONTENT_SELECTOR =
  '.internal-embed, .markdown-embed, .dataview, [class*="block-language-"]';

/**
 * Whether the checkbox belongs to content rendered from elsewhere within
 * `container`, the editor or the rendered section that the checkbox is in.
 */
export function isInForeignContent(
  checkbox: HTMLElement,
  container: HTMLElement
): boolean {
  const foreign = checkbox.closest(FOREIGN_CONTENT_SELECTOR);
  return foreign !== null && container.contains(foreign);
}

/**
 * Whether the task line has the status that the checkbox shows, a check that
 * the checkbox has been mapped to the right line.
 */
export function checkboxShowsTask(
  checkbox: HTMLElement,
  taskLine: string | undefined
): boolean {
  if (taskLine === undefined) return false;
  let status;
  try {
    status = parseTask(taskLine).status;
  } catch {
    return false;
  }
  const shownStatus = checkbox
    .closest('[data-task]')
    ?.getAttribute('data-task');
  return shownStatus != null && shownStatus.trim() === status.trim();
}

/**
 * Changes the status of a task as the calendar does, and returns whether that
 * succeeded.
 */
export async function changeTaskStatus(
  host: TaskCheckboxHost,
  location: TaskLocation,
  newStatus: string
): Promise<boolean> {
  const { dateProperty, startDateProperty } =
    host.configManager.getCalendarSettings();
  try {
    await processTaskBlock(location, (taskLine, bodyLines) => {
      const changed = changeTaskBlockStatus(
        taskLine,
        bodyLines,
        newStatus,
        dateProperty,
        startDateProperty
      );
      return [...changed.task, ...changed.nextInstance];
    });
  } catch (error) {
    handleError(error, 'Failed to update task status', logger);
    return false;
  }
  return true;
}

/**
 * Moves a task to the archive of its note, completing it if it is still open.
 */
export async function archiveTaskAt(
  host: TaskCheckboxHost,
  location: TaskLocation
): Promise<void> {
  const { configManager } = host;
  const { dateProperty, startDateProperty } =
    configManager.getCalendarSettings();
  const heading = configManager.get('archiveHeading');
  try {
    await location.edit(
      archiveTaskEditor({ heading, dateProperty, startDateProperty })
    );
  } catch (error) {
    handleError(error, 'Failed to archive task', logger);
  }
}

/**
 * Changes the status of the task of a checkbox.
 *
 * Live preview keeps the checkbox when the status changes, and a cancelled
 * click on it reverts it once the event has been dispatched. So the checkbox
 * is set afterwards, checked for every status but an open one, as Obsidian
 * draws it.
 */
async function setTaskStatus(
  host: TaskCheckboxHost,
  { checkbox, location }: CheckboxTask,
  newStatus: string
): Promise<void> {
  if (!(await changeTaskStatus(host, location, newStatus))) return;
  window.setTimeout(() => {
    checkbox.checked = newStatus !== ' ';
  });
}

/**
 * Completes an open task, or reopens a completed or cancelled one.
 */
export function toggleTask(host: TaskCheckboxHost, task: CheckboxTask) {
  const { status } = parseTask(task.location.taskLine);
  void setTaskStatus(host, task, isClosedStatus(status) ? ' ' : 'x');
}

function confirmDeletion(app: App, location: TaskLocation) {
  const message = location.hasBody
    ? 'Are you sure you want to delete this task and its details?'
    : 'Are you sure you want to delete this task?';
  new ConfirmModal(app, message, () => {
    processTaskBlock(location, taskLine => deleteTaskBlock(taskLine)).catch(
      error => handleError(error, 'Failed to delete task', logger)
    );
  }).open();
}

/**
 * Shows the actions of the calendar on a task: changing its status or its
 * dates, finding it in the calendar, archiving it, and deleting it.
 */
export function showTaskMenu(
  host: TaskCheckboxHost,
  checkboxTask: CheckboxTask,
  event: MouseEvent
) {
  const { location } = checkboxTask;
  const task = parseTask(location.taskLine);
  const { dateProperty, startDateProperty } =
    host.configManager.getCalendarSettings();
  const menu = new Menu();

  for (const option of DROPDOWN_STATUS_OPTIONS) {
    menu.addItem(item =>
      item
        .setTitle(option.label)
        .setIcon(getStatusIconName(option.value))
        .setChecked(option.value === task.status)
        .onClick(() => void setTaskStatus(host, checkboxTask, option.value))
    );
  }

  menu.addSeparator();
  const startValue = getTaskProperty(task, startDateProperty);
  const dueValue = getTaskProperty(task, dateProperty);
  menu.addItem(item =>
    item
      .setTitle(startValue || dueValue ? 'Edit date' : 'Set date')
      .setIcon('calendar-clock')
      .onClick(() =>
        openTaskDatePicker(
          host.app,
          host.configManager,
          location,
          startDateProperty,
          dateProperty
        )
      )
  );
  const shownDate = parseDateValue(startValue ?? dueValue ?? '');
  if (shownDate) {
    menu.addItem(item =>
      item
        .setTitle('Show in calendar')
        .setIcon('calendar-search')
        .onClick(() => void host.showDateInCalendar(shownDate))
    );
  }

  menu.addSeparator();
  menu.addItem(item =>
    item
      .setTitle(archiveActionLabel(task.status))
      .setIcon('archive')
      .onClick(() => void archiveTaskAt(host, location))
  );
  menu.addItem(item =>
    item
      .setTitle('Delete task')
      .setIcon('trash-2')
      .setWarning(true)
      .onClick(() => confirmDeletion(host.app, location))
  );

  menu.showAtMouseEvent(event);
}
