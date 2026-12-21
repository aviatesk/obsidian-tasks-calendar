import { type App, type TFile, editorInfoField } from 'obsidian';
import type { EditorView } from '@codemirror/view';
import type { ChangeSpec, Text } from '@codemirror/state';
import { processTaskBlock } from '../backend/file-operations';
import { findTaskBlockEnd } from '../backend/task-block';
import {
  assertTaskLineMatches,
  getTaskLineText,
} from '../backend/task-line-check';
import { StaleTaskError } from '../backend/error-handling';

export type TaskBlockProcessor = (
  taskLine: string,
  bodyLines: string[]
) => string[];

/**
 * A task in a note, as it was when the user acted on it. Changes go through
 * `processBlock`, which verifies first that the line still holds that task.
 */
export interface TaskLocation {
  readonly file: TFile;
  readonly taskLine: string; // The line of the task, or one rebuilt from an index
  readonly hasBody: boolean;
  processBlock(processor: TaskBlockProcessor): Promise<void>;
}

export function processTaskLine(
  location: TaskLocation,
  processor: (taskLine: string) => string
): Promise<void> {
  return location.processBlock((taskLine, bodyLines) => [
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
    processBlock: processor =>
      processTaskBlockInFile(
        app,
        file,
        line,
        getTaskLineText(taskLine) ?? '',
        processor
      ),
  };
}

/**
 * Processes the task at `line` of `file` together with its body, once it has
 * been verified that the line still holds the task with the given text.
 */
export async function processTaskBlockInFile(
  app: App,
  file: TFile,
  line: number,
  expectedTaskText: string,
  processor: TaskBlockProcessor
): Promise<void> {
  await processTaskBlock(app.vault, file, line, (current, bodyLines) => {
    assertTaskLineMatches(current, expectedTaskText);
    return processor(current, bodyLines);
  });
}

/**
 * Replaces the lines `first` to `last` of `doc` with `lines`. Without any
 * lines to put in, the line break that ends the replaced lines goes too.
 */
function replaceLines(
  doc: Text,
  first: number,
  last: number,
  lines: string[]
): ChangeSpec {
  const from = doc.line(first + 1).from;
  const to = doc.line(last + 1).to;
  if (lines.length > 0) return { from, to, insert: lines.join('\n') };
  if (last + 1 < doc.lines) return { from, to: doc.line(last + 2).from };
  return { from: first > 0 ? doc.line(first).to : from, to };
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
    processBlock: async processor => {
      if (
        !view.dom.isConnected ||
        view.state.field(editorInfoField, false)?.file !== file
      ) {
        await inFile.processBlock(processor);
        return;
      }
      const { doc } = view.state;
      const currentLines = doc.toString().split('\n');
      assertSameTask(currentLines[line], inFile.taskLine);
      const end = findTaskBlockEnd(currentLines, line);
      const updated = processor(
        currentLines[line],
        currentLines.slice(line + 1, end + 1)
      );
      view.dispatch({ changes: replaceLines(doc, line, end, updated) });
    },
  };
}
