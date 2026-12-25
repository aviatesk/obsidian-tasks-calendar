import { App, TFile, TFolder, normalizePath } from 'obsidian';
import { formatDateForTask, getCurrentDateFormatted } from './date';
import { addLinesToFile, type InsertPosition } from './file-operations';
import { TaskValidationError } from './error-handling';

export function isFolderPath(path: string): boolean {
  return path.endsWith('/') || path.endsWith('\\');
}

export function toFolderPath(folder: TFolder): string {
  return folder.isRoot() ? '/' : `${folder.path}/`;
}

export interface NewTask {
  text: string;
  status: string;
  startDate: Date | null; // The only date of a task without an end date
  endDate: Date | null;
  isAllDay: boolean;
}

export interface NewTaskOptions {
  dateProperty: string;
  startDateProperty: string;
  addCreatedDate: boolean; // Whether a task in a list gets a `created` date
}

function formatDates({ startDate, endDate, isAllDay }: NewTask): {
  start: string | null;
  due: string | null;
} {
  const start = startDate && formatDateForTask(startDate, isAllDay, false);
  if (!start || !endDate) return { start: null, due: start };
  return { start, due: formatDateForTask(endDate, isAllDay, true) };
}

/**
 * Writes a new task as the content of a list item, i.e. all but its marker.
 *
 * @throws TaskValidationError if the task has no text
 */
export function formatNewTask(
  task: NewTask,
  { dateProperty, startDateProperty, addCreatedDate }: NewTaskOptions
): string {
  const text = task.text.trim();
  if (!text) throw new TaskValidationError('Task text cannot be empty');
  const { start, due } = formatDates(task);
  const parts = [`[${task.status}]`, text];
  if (addCreatedDate)
    parts.push(`[created:: ${getCurrentDateFormatted(false)}]`);
  if (start) parts.push(`[${startDateProperty}:: ${start}]`);
  if (due) parts.push(`[${dateProperty}:: ${due}]`);
  return parts.join(' ');
}

/**
 * Creates a new task based on the target path
 * - If target is a file, adds task to that file at `position`
 * - If target is a folder, creates a new note with task text as the name and adds frontmatter
 *
 * @returns The path of the file the task was written to
 * @throws TaskValidationError if task validation fails
 * @throws FileOperationError if file operation fails
 */
export async function createTask(
  app: App,
  targetPath: string,
  task: NewTask,
  options: NewTaskOptions,
  position: InsertPosition
): Promise<string> {
  if (!targetPath) {
    throw new TaskValidationError('Target path must be specified');
  }

  const formattedTask = `- ${formatNewTask(task, options)}\n`;

  if (isFolderPath(targetPath)) {
    // Create a new note in the folder with task text as the name
    const fileName = `${sanitizeFilename(task.text)}.md`;
    const fullPath = normalizePath(`${targetPath}${fileName}`);

    // Check if file already exists
    const existingFile = app.vault.getAbstractFileByPath(fullPath);
    if (existingFile instanceof TFile) {
      await addLinesToFile(app.vault, fullPath, formattedTask, position);
      return fullPath;
    } else {
      const { start, due } = formatDates(task);
      const file = await app.vault.create(fullPath, '');
      await app.fileManager.processFrontMatter(file, frontmatter => {
        frontmatter[options.dateProperty] = due;
        if (start) frontmatter[options.startDateProperty] = start;
        frontmatter['status'] = ' ';
      });
      return file.path;
    }
  } else {
    await addLinesToFile(app.vault, targetPath, formattedTask, position);
    return normalizePath(targetPath);
  }
}

/**
 * Sanitize a string to be used as a filename
 * Replaces invalid characters with underscores
 */
function sanitizeFilename(name: string): string {
  // Trim the name to a reasonable length for a filename (50 chars)
  let sanitized = name.trim().substring(0, 50);

  // Replace characters that aren't allowed in filenames
  sanitized = sanitized.replace(/[\\/:*?"<>|]/g, '_');

  // Ensure the filename is not empty after sanitization
  if (!sanitized) {
    return 'New_Task';
  }

  return sanitized;
}
