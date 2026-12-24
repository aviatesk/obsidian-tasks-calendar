import type { App, TFile } from 'obsidian';
import { TaskValidationError } from './error-handling';
import {
  type LineEdit,
  type TaskEditor,
  editTask,
  taskBlockEditor,
} from './file-operations';
import { parseTask } from './parse';
import { isClosedStatus } from './status';
import { findTaskBlockEnd, outdentTaskBlock } from './task-block';
import { assertTaskLineMatches } from './task-line-check';
import { type StatusChangedBlock, changeTaskBlockStatus } from './update';

export interface ArchiveOptions {
  heading: string; // The text of the heading that archived tasks go under
  dateProperty: string;
  startDateProperty: string;
}

interface Section {
  heading: number; // The line of the heading
  end: number; // The line after the last one before the next heading
}

/** Names what archiving a task with this status does. */
export function archiveActionLabel(status: string): string {
  return isClosedStatus(status) ? 'Archive task' : 'Complete and archive task';
}

/**
 * Reads the text of a heading from what the user entered for it, which may
 * include the marks of a heading.
 */
export function parseHeadingText(input: string): string {
  return input.trim().replace(/^#{1,6}(?:\s+|$)/, '');
}

/**
 * Returns the lines of the headings, leaving out lines of code blocks that
 * look like one, such as comments of shell scripts.
 */
function findHeadingLines(lines: string[]): number[] {
  const headingLines: number[] = [];
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const marks = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (fence !== null) {
      if (marks?.startsWith(fence) && line.trim() === marks) fence = null;
    } else if (marks) {
      fence = marks;
    } else if (/^#{1,6}\s/.test(line)) {
      headingLines.push(i);
    }
  });
  return headingLines;
}

function findArchive(lines: string[], heading: string): Section | null {
  const headingLines = findHeadingLines(lines);
  const index = headingLines.findIndex(
    line => parseHeadingText(lines[line]) === heading
  );
  if (index < 0) return null;
  return {
    heading: headingLines[index],
    end: headingLines[index + 1] ?? lines.length,
  };
}

/** Completes the task unless it is completed or cancelled already. */
function closeTaskBlock(
  taskLine: string,
  bodyLines: string[],
  { dateProperty, startDateProperty }: ArchiveOptions
): StatusChangedBlock {
  if (isClosedStatus(parseTask(taskLine).status)) {
    return { task: [taskLine, ...bodyLines], nextInstance: [] };
  }
  return changeTaskBlockStatus(
    taskLine,
    bodyLines,
    'x',
    dateProperty,
    startDateProperty
  );
}

/**
 * Moves a task with its body to the end of the archive, the section under the
 * archive heading, which is added at the end of the note if it is missing. A
 * task that is still open is completed first, and the next instance of a
 * recurring task stays where the task was.
 */
export function archiveTaskEditor(options: ArchiveOptions): TaskEditor {
  return (lines, line) => {
    const blockEnd = findTaskBlockEnd(lines, line) + 1;
    const archive = findArchive(lines, options.heading);

    if (archive && archive.heading < line && line < archive.end) {
      if (isClosedStatus(parseTask(lines[line]).status)) {
        throw new TaskValidationError('The task is already archived.');
      }
      return taskBlockEditor((taskLine, bodyLines) => {
        const closed = closeTaskBlock(taskLine, bodyLines, options);
        return [...closed.task, ...closed.nextInstance];
      })(lines, line);
    }

    const { task, nextInstance } = closeTaskBlock(
      lines[line],
      lines.slice(line + 1, blockEnd),
      options
    );

    const leavesBlank = (i: number) =>
      i >= line && i < blockEnd
        ? nextInstance.length === 0
        : lines[i].trim() === '';
    let insertAt = archive ? archive.end : lines.length;
    while (insertAt > 0 && leavesBlank(insertAt - 1)) insertAt--;

    const archived = outdentTaskBlock(task);
    if (!archive) {
      archived.unshift(`# ${options.heading}`, '');
      if (insertAt > 0) archived.unshift('');
    } else if (insertAt === archive.heading + 1) {
      archived.unshift('');
    }

    if (insertAt === line || insertAt === blockEnd) {
      return [
        { from: line, to: blockEnd, lines: [...nextInstance, ...archived] },
      ];
    }
    const removal: LineEdit = { from: line, to: blockEnd, lines: nextInstance };
    return [removal, { from: insertAt, to: insertAt, lines: archived }];
  };
}

/**
 * Archives the task at `line` of a file.
 *
 * @throws StaleTaskError if the line holds another task
 */
export async function archiveTask(
  app: App,
  file: TFile,
  line: number,
  expectedTaskText: string,
  options: ArchiveOptions
): Promise<void> {
  const editor = archiveTaskEditor(options);
  await editTask(app.vault, file, line, (lines, line) => {
    assertTaskLineMatches(lines[line], expectedTaskText);
    return editor(lines, line);
  });
}
