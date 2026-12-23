import type { Editor, EditorPosition, Plugin } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import { parseTask } from '../backend/parse';
import { getTaskLineText } from '../backend/task-line-check';
import { StatusSuggestModal } from '../frontend/StatusSuggestModal';
import { type TaskCheckboxHost, changeTaskStatus } from './TaskCheckboxActions';
import { type TaskLocation, editorTaskLocation } from './TaskLocation';

// Obsidian has `Editor.cm` but leaves it out of its typings
type EditorWithView = Editor & { cm: EditorView };

/**
 * Changes the status of a task in the editor. That replaces the line of the
 * task, which would move the cursor to its start, so the cursor is put back,
 * at the end of the line if the line has become too short.
 */
async function setStatusInEditor(
  host: TaskCheckboxHost,
  editor: Editor,
  location: TaskLocation,
  newStatus: string
): Promise<void> {
  const selections = editor.listSelections();
  if (!(await changeTaskStatus(host, location, newStatus))) return;
  const fitToLine = ({ line, ch }: EditorPosition): EditorPosition => ({
    line,
    ch: Math.min(ch, editor.getLine(line).length),
  });
  editor.setSelections(
    selections.map(({ anchor, head }) => ({
      anchor: fitToLine(anchor),
      head: fitToLine(head),
    }))
  );
}

/**
 * Adds a command that changes the status of the task on the line of the
 * cursor, as the menu of its checkbox does.
 */
export function registerTaskStatusCommand(
  plugin: Plugin,
  host: TaskCheckboxHost
) {
  const { app } = host;
  plugin.addCommand({
    id: 'set-task-status',
    name: 'Set status of current task',
    icon: 'square-check',
    editorCheckCallback: (checking, editor, { file }) => {
      const { line } = editor.getCursor();
      if (!file || getTaskLineText(editor.getLine(line)) === undefined) {
        return false;
      }
      if (checking) return true;
      const { cm } = editor as EditorWithView;
      const location = editorTaskLocation(app, cm, file, line);
      new StatusSuggestModal(
        app,
        'Set the status of the task',
        parseTask(location.taskLine).status,
        newStatus => void setStatusInEditor(host, editor, location, newStatus)
      ).open();
      return true;
    },
  });
}
