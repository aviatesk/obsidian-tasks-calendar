import { EditorView, ViewPlugin, type PluginValue } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { editorInfoField } from 'obsidian';
import {
  type CheckboxTask,
  type TaskCheckboxHost,
  checkboxShowsTask,
  getTaskCheckbox,
  isInForeignContent,
  showTaskMenu,
  toggleTask,
} from './TaskCheckboxActions';
import { editorTaskLocation } from './TaskLocation';

/**
 * Handles the clicks on task checkboxes in live preview before Obsidian
 * toggles them. The listeners capture the events on the editor, which comes
 * before Obsidian's own listeners on the checkboxes of rendered callouts.
 */
class TaskCheckboxPlugin implements PluginValue {
  constructor(
    private readonly view: EditorView,
    private readonly host: TaskCheckboxHost
  ) {
    view.dom.addEventListener('click', this.onClick, true);
    view.dom.addEventListener('contextmenu', this.onContextMenu, true);
  }

  destroy() {
    this.view.dom.removeEventListener('click', this.onClick, true);
    this.view.dom.removeEventListener('contextmenu', this.onContextMenu, true);
  }

  private readonly onClick = (event: MouseEvent) => {
    const task = this.locate(event);
    if (!task) return;
    event.preventDefault();
    event.stopPropagation();
    toggleTask(this.host, task);
  };

  private readonly onContextMenu = (event: MouseEvent) => {
    const task = this.locate(event);
    if (!task) return;
    event.preventDefault();
    event.stopPropagation();
    showTaskMenu(this.host, task, event);
  };

  private locate(event: MouseEvent): CheckboxTask | null {
    const checkbox = getTaskCheckbox(this.host, event.target);
    if (!checkbox || isInForeignContent(checkbox, this.view.dom)) return null;
    const file = this.view.state.field(editorInfoField, false)?.file;
    if (!file) return null;
    const line = this.findLine(checkbox);
    if (line === null || line >= this.view.state.doc.lines) return null;
    const location = editorTaskLocation(this.host.app, this.view, file, line);
    if (!checkboxShowsTask(checkbox, location.taskLine)) return null;
    return { checkbox, location };
  }

  /**
   * Finds the line of a checkbox. Within a rendered callout, which the editor
   * maps to its first line as a whole, the checkbox tells its line relative
   * to that first line.
   */
  private findLine(checkbox: HTMLElement): number | null {
    const { doc } = this.view.state;
    const block = checkbox.closest('.cm-embed-block');
    if (!block) return doc.lineAt(this.view.posAtDOM(checkbox)).number - 1;
    if (!block.matches('.cm-callout')) return null;
    const offset = Number(checkbox.getAttribute('data-line') ?? NaN);
    if (!Number.isInteger(offset)) return null;
    return doc.lineAt(this.view.posAtDOM(block)).number - 1 + offset;
  }
}

export function createTaskCheckboxExtension(host: TaskCheckboxHost): Extension {
  return ViewPlugin.define(view => new TaskCheckboxPlugin(view, host));
}
