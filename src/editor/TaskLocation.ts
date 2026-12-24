import { type App, type TFile, editorInfoField } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import type { ChangeSpec, Text } from '@codemirror/state';
import {
  type LineEdit,
  type TaskBlockProcessor,
  type TaskEditor,
  editTask,
  taskBlockEditor,
} from '../backend/file-operations';
import { findTaskBlockEnd } from '../backend/task-block';
import {
  assertTaskLineMatches,
  getTaskLineText,
} from '../backend/task-line-check';
import { StaleTaskError } from '../backend/error-handling';

/**
 * A task in a note, as it was when the user acted on it. Changes go through
 * `edit`, which verifies first that the line still holds that task.
 */
export interface TaskLocation {
  readonly file: TFile;
  readonly taskLine: string; // The line of the task, or one rebuilt from an index
  readonly hasBody: boolean;
  edit(editor: TaskEditor): Promise<void>;
}

export function processTaskBlock(
  location: TaskLocation,
  processor: TaskBlockProcessor
): Promise<void> {
  return location.edit(taskBlockEditor(processor));
}

export function processTaskLine(
  location: TaskLocation,
  processor: (taskLine: string) => string
): Promise<void> {
  return processTaskBlock(location, (taskLine, bodyLines) => [
    processor(taskLine),
    ...bodyLines,
  ]);
}

function assertSameTask(lineContent: string | undefined, taskLine: string) {
  if (lineContent === undefined) throw new StaleTaskError();
  assertTaskLineMatches(lineContent, getTaskLineText(taskLine) ?? '');
}

/**
 * A task at `line` of `lines`, the content of `file` as it was read or
 * rendered. Its changes are written to the file.
 */
export function fileTaskLocation(
  app: App,
  file: TFile,
  lines: string[],
  line: number
): TaskLocation {
  const taskLine = lines[line];
  return {
    file,
    taskLine,
    hasBody: findTaskBlockEnd(lines, line) > line,
    edit: editor =>
      editTaskInFile(app, file, line, getTaskLineText(taskLine) ?? '', editor),
  };
}

/**
 * Edits `file` around the task at `line`, once it has been verified that the
 * line still holds the task with the given text.
 */
export async function editTaskInFile(
  app: App,
  file: TFile,
  line: number,
  expectedTaskText: string,
  editor: TaskEditor
): Promise<void> {
  await editTask(app.vault, file, line, (lines, line) => {
    assertTaskLineMatches(lines[line], expectedTaskText);
    return editor(lines, line);
  });
}

/**
 * Turns an edit of the lines of `doc` into a change to its text. Lines that
 * are removed take a line break along, and inserted ones bring one.
 */
function toChange(doc: Text, { from, to, lines }: LineEdit): ChangeSpec {
  const insert = lines.join('\n');
  if (from === to) {
    return from < doc.lines
      ? { from: doc.line(from + 1).from, insert: `${insert}\n` }
      : { from: doc.length, insert: `\n${insert}` };
  }
  const start = doc.line(from + 1).from;
  const end = doc.line(to).to;
  if (lines.length > 0) return { from: start, to: end, insert };
  if (to < doc.lines) return { from: start, to: doc.line(to + 1).from };
  return { from: from > 0 ? doc.line(from).to : start, to: end };
}

/**
 * A task at `line` of the note that `view` edits. Its changes are made in the
 * editor, so that they can be undone there. Once the editor has been closed or
 * shows another note, they are written to the file instead.
 */
export function editorTaskLocation(
  app: App,
  view: EditorView,
  file: TFile,
  line: number
): TaskLocation {
  const lines = view.state.doc.toString().split('\n');
  const inFile = fileTaskLocation(app, file, lines, line);
  return {
    ...inFile,
    edit: async editor => {
      if (
        !view.dom.isConnected ||
        view.state.field(editorInfoField, false)?.file !== file
      ) {
        await inFile.edit(editor);
        return;
      }
      const { doc } = view.state;
      const currentLines = doc.toString().split('\n');
      assertSameTask(currentLines[line], inFile.taskLine);
      const edits = editor(currentLines, line);
      view.dispatch({ changes: edits.map(edit => toChange(doc, edit)) });
    },
  };
}
