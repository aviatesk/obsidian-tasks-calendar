import { App, Vault, TFile, getFrontMatterInfo } from 'obsidian';
import { FileOperationError } from './error-handling';
import { findTaskBlockEnd } from './task-block';

/**
 * Ensures a directory exists, creating it and parent directories if needed
 */
export async function ensureDirectory(
  vault: Vault,
  dirPath: string
): Promise<void> {
  const dirs = dirPath.split('/').filter(dir => dir.length > 0);
  let currentPath = '';

  try {
    for (const dir of dirs) {
      currentPath += (currentPath ? '/' : '') + dir;
      const exists = vault.getAbstractFileByPath(currentPath);
      if (!exists) {
        await vault.createFolder(currentPath);
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new FileOperationError(
      `Failed to create directory ${currentPath}: ${message}`
    );
  }
}

/**
 * Process a specific line in a file
 *
 * @param vault Obsidian vault instance
 * @param file Target file
 * @param line Line number to process
 * @param processor Function that processes the line content
 * @returns Object containing processing results
 * @throws FileOperationError if file processing fails
 */
export async function processFileLine(
  vault: Vault,
  file: TFile,
  line: number,
  processor: (lineContent: string) => string
): Promise<{ original: string; updated: string; changed: boolean }> {
  let result = { original: '', updated: '', changed: false };

  await vault.process(file, content => {
    const lines = content.split('\n');

    if (line < 0 || line >= lines.length) {
      throw new FileOperationError(`Invalid line number: ${line}`);
    }

    result.original = lines[line];

    // The processor function may throw TaskValidationError
    result.updated = processor(lines[line]);

    result.changed = result.original !== result.updated;

    if (result.changed) {
      lines[line] = result.updated;
      return lines.join('\n');
    }

    return content; // Return unchanged content if no modifications were made
  });

  return result;
}

/**
 * Process a task together with its body within a single `vault.process()`
 * call (atomic operation).
 *
 * The processor receives the task line and its body lines, and returns the
 * lines that replace the whole block.
 */
export async function processTaskBlock(
  vault: Vault,
  file: TFile,
  line: number,
  processor: (taskLine: string, bodyLines: string[]) => string[]
): Promise<{ changed: boolean }> {
  const result = { changed: false };

  await vault.process(file, content => {
    const lines = content.split('\n');

    if (line < 0 || line >= lines.length) {
      throw new FileOperationError(`Invalid line number: ${line}`);
    }

    const blockEnd = findTaskBlockEnd(lines, line);
    const original = lines.slice(line, blockEnd + 1);

    // The processor function may throw TaskValidationError
    const updated = processor(original[0], original.slice(1));

    result.changed =
      original.length !== updated.length ||
      original.some((originalLine, i) => originalLine !== updated[i]);

    if (!result.changed) return content;

    lines.splice(line, original.length, ...updated);
    return lines.join('\n');
  });

  return result;
}

export type InsertPosition = 'append' | 'prepend';

/**
 * Inserts whole lines at the end of `fileContent`, or at its top right after
 * the frontmatter, starting a new line first if the text before them does not
 * end with one.
 */
function insertLines(
  fileContent: string,
  lines: string,
  position: InsertPosition
): string {
  const at =
    position === 'prepend'
      ? getFrontMatterInfo(fileContent).contentStart
      : fileContent.length;
  const before = fileContent.slice(0, at);
  const separator = before && !before.endsWith('\n') ? '\n' : '';
  return before + separator + lines + fileContent.slice(at);
}

/**
 * Adds lines to a file, creating it if it doesn't exist
 *
 * @param vault Obsidian vault instance
 * @param targetFilePath Path to the target file
 * @param lines Lines to add, ending with a newline
 * @param position Whether to add them at the end or at the top of the file
 * @returns Whether the operation was successful
 * @throws FileOperationError if file operation fails
 */
export async function addLinesToFile(
  vault: Vault,
  targetFilePath: string,
  lines: string,
  position: InsertPosition
): Promise<boolean> {
  // Check if file exists first
  let file = vault.getAbstractFileByPath(targetFilePath);

  // Create file if it doesn't exist
  if (!file) {
    // Create necessary directories
    const folders = targetFilePath.split('/');
    if (folders.length > 1) {
      const dirPath = folders.slice(0, -1).join('/');
      await ensureDirectory(vault, dirPath);
    }

    // Create the file
    file = await vault.create(targetFilePath, '');
  }

  // Verify file is valid
  if (!(file instanceof TFile)) {
    throw new FileOperationError(`${targetFilePath} is not a valid file`);
  }

  await vault.process(file, fileContent =>
    insertLines(fileContent, lines, position)
  );

  return true;
}

/**
 * Renames a file with proper error handling
 *
 * @param app Obsidian app instance
 * @param file File to rename
 * @param newName New file name (without extension)
 * @throws FileOperationError if file operation fails
 */
export async function renameFile(app: App, file: TFile, newName: string) {
  // Get the file extension
  const extension = file.extension;
  // Get the parent path
  const parentPath = file.parent ? file.parent.path + '/' : '';
  // Create the new path
  const newPath = `${parentPath}${newName}.${extension}`;
  if (file.path == newPath) return undefined;
  await app.fileManager.renameFile(file, newPath);
  return file.path;
}
