import type {
  MarkdownPostProcessor,
  MarkdownPostProcessorContext,
} from 'obsidian';
import {
  type CheckboxTask,
  type TaskCheckboxHost,
  TASK_CHECKBOX_SELECTOR,
  checkboxShowsTask,
  getTaskCheckbox,
  isInForeignContent,
  showTaskMenu,
  toggleTask,
} from './TaskCheckboxActions';
import { fileTaskLocation } from './TaskLocation';

/**
 * Finds the task of a checkbox in a rendered section. The checkbox tells its
 * line relative to the first line of the section.
 */
function locate(
  host: TaskCheckboxHost,
  event: MouseEvent,
  el: HTMLElement,
  ctx: MarkdownPostProcessorContext
): CheckboxTask | null {
  const checkbox = getTaskCheckbox(host, event.target);
  if (!checkbox || isInForeignContent(checkbox, el)) return null;
  const offset = Number(checkbox.getAttribute('data-line') ?? NaN);
  if (!Number.isInteger(offset)) return null;
  const info = ctx.getSectionInfo(el);
  if (!info) return null;
  const line = info.lineStart + offset;
  if (line > info.lineEnd) return null;
  const file = host.app.vault.getFileByPath(ctx.sourcePath);
  if (!file) return null;
  const location = fileTaskLocation(
    host.app,
    file,
    info.text.split('\n'),
    line
  );
  if (!checkboxShowsTask(checkbox, location.taskLine)) return null;
  return { checkbox, location };
}

/**
 * Handles the clicks on task checkboxes in reading view. Obsidian toggles a
 * checkbox with a listener on the checkbox itself, so the listeners capture
 * the events on the section, which comes first.
 */
export function createTaskCheckboxPostProcessor(
  host: TaskCheckboxHost
): MarkdownPostProcessor {
  return (el, ctx) => {
    if (!el.querySelector(TASK_CHECKBOX_SELECTOR)) return;

    el.addEventListener(
      'click',
      event => {
        const task = locate(host, event, el, ctx);
        if (!task) return;
        event.preventDefault();
        event.stopPropagation();
        toggleTask(host, task);
      },
      true
    );
    el.addEventListener(
      'contextmenu',
      event => {
        const task = locate(host, event, el, ctx);
        if (!task) return;
        event.preventDefault();
        event.stopPropagation();
        showTaskMenu(host, task, event);
      },
      true
    );
  };
}
