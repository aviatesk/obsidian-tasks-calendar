import type { App, Editor, EditorPosition, Plugin, TFile } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import { parseTask } from '../backend/parse';
import { getTaskLineText } from '../backend/task-line-check';
import { StatusSuggestModal } from '../frontend/StatusSuggestModal';
import {
  type TaskCheckboxHost,
  archiveTaskAt,
  changeTaskStatus,
} from './TaskCheckboxActions';
import { type TaskLocation, editorTaskLocation } from './TaskLocation';

// Obsidian has `Editor.cm` but leaves it out of its typings
type EditorWithView = Editor & { cm: EditorView };

function isAtTask(editor: Editor): boolean {
  const { line } = editor.getCursor();
  return getTaskLineText(editor.getLine(line)) !== undefined;
}

function locateCurrentTask(
  app: App,
  editor: Editor,
  file: TFile
): TaskLocation {
  const { cm } = editor as EditorWithView;
  return editorTaskLocation(app, cm, file, editor.getCursor().line);
}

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
 * Adds the commands that act on the task on the line of the cursor, as the
 * menu of its checkbox does.
 */
export function registerTaskCommands(plugin: Plugin, host: TaskCheckboxHost) {
  const { app } = host;

  plugin.addCommand({
    id: 'set-task-status',
    name: 'Set status of current task',
    icon: 'square-check',
    editorCheckCallback: (checking, editor, { file }) => {
      if (!file || !isAtTask(editor)) return false;
      if (checking) return true;
      const location = locateCurrentTask(app, editor, file);
      new StatusSuggestModal(
        app,
        'Set the status of the task',
        parseTask(location.taskLine).status,
        newStatus => void setStatusInEditor(host, editor, location, newStatus)
      ).open();
      return true;
    },
  });

  plugin.addCommand({
    id: 'archive-task',
    name: 'Archive current task',
    icon: 'archive',
    editorCheckCallback: (checking, editor, { file }) => {
      if (!file || !isAtTask(editor)) return false;
      if (!checking) {
        void archiveTaskAt(host, locateCurrentTask(app, editor, file));
      }
      return true;
    },
  });
}
