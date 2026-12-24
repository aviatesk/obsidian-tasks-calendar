import type { Editor, Plugin, TFile } from 'obsidian';
import { type NewTask, formatNewTask } from '../backend/create';
import handleError from '../backend/error-handling';
import { findTaskBlockEnd } from '../backend/task-block';
import { TaskTooltipModal } from '../frontend/TaskClickTooltip';
import { createLogger } from '../logging';
import type { TaskCheckboxHost } from './TaskCheckboxActions';

const logger = createLogger('AddTaskCommand');

/**
 * Splits a line into its blockquote marks and indentation, the marker of its
 * list item, whose empty checkbox is left out, and the rest.
 */
const LINE_PATTERN =
  /^((?:[ \t]*>)*[ \t]*)(?:([-*+]|\d+[.)])(?=\s|$)[ \t]*(?:\[ \](?=\s|$)[ \t]*)?)?(.*)$/;

/**
 * Puts a list item on the line of the cursor if that line is blank or an item
 * without text. Otherwise the item goes on a new line, below the item of the
 * cursor and what belongs to it. The cursor moves to the end of the new item.
 */
function insertListItem(editor: Editor, content: string) {
  const { line } = editor.getCursor();
  const text = editor.getLine(line);
  const [, indentation = '', marker = '-', rest = ''] =
    LINE_PATTERN.exec(text) ?? [];
  const lead = indentation.endsWith('>') ? `${indentation} ` : indentation;

  if (!rest) {
    const item = `${lead}${marker} ${content}`;
    editor.replaceRange(item, { line, ch: 0 }, { line, ch: text.length });
    editor.setCursor({ line, ch: item.length });
    return;
  }

  const nextMarker = marker.replace(/^\d+/, n => String(Number(n) + 1));
  const item = `${lead}${nextMarker} ${content}`;
  const end = findTaskBlockEnd(editor.getValue().split('\n'), line);
  editor.replaceRange(`\n${item}`, {
    line: end,
    ch: editor.getLine(end).length,
  });
  editor.setCursor({ line: end + 1, ch: item.length });
}

/**
 * Asks for a new task, due today unless another date is picked, as a click on
 * a date of the calendar does, and adds it at the cursor.
 */
function askForTask(
  { app, configManager }: TaskCheckboxHost,
  editor: Editor,
  file: TFile
) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const addTask = (task: NewTask): boolean => {
    const { dateProperty, startDateProperty } =
      configManager.getCalendarSettings();
    let content;
    try {
      content = formatNewTask(task, {
        dateProperty,
        startDateProperty,
        addCreatedDate: configManager.get('addCreatedDate'),
      });
    } catch (error) {
      handleError(error, 'Failed to add task', logger);
      return false;
    }
    insertListItem(editor, content);
    return true;
  };

  new TaskTooltipModal(app, {
    configManager,
    taskText: '',
    filePath: file.path,
    onOpenFile: () => {},
    isAllDay: true,
    isCreateMode: true,
    createsAtCursor: true,
    selectedDate: today,
    onCreateTask: task => Promise.resolve(addTask(task)),
  }).open();
}

export function registerAddTaskCommand(plugin: Plugin, host: TaskCheckboxHost) {
  plugin.addCommand({
    id: 'add-task',
    name: 'Add task at cursor',
    icon: 'square-plus',
    editorCheckCallback: (checking, editor, { file }) => {
      if (!file) return false;
      if (!checking) askForTask(host, editor, file);
      return true;
    },
  });
}
