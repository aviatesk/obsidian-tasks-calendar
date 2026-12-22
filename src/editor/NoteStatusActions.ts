import {
  type App,
  type Menu,
  type MenuItem,
  Notice,
  type Plugin,
  SuggestModal,
  type TAbstractFile,
  TFile,
  setIcon,
} from 'obsidian';
import type { ConfigManager } from '../ConfigManager';
import { updateTaskStatus } from '../backend/update';
import {
  DROPDOWN_STATUS_OPTIONS,
  type TaskStatusOption,
} from '../backend/status';
import handleError from '../backend/error-handling';
import { getStatusIconName } from '../frontend/statusIcon';
import { createLogger } from '../logging';

const logger = createLogger('NoteStatus');

export interface NoteStatusHost {
  app: App;
  configManager: ConfigManager;
}

// Obsidian has `MenuItem.setSubmenu` but leaves it out of its typings
type MenuItemWithSubmenu = MenuItem & { setSubmenu?: () => Menu };

function getNoteStatus(app: App, file: TFile): string {
  const status: unknown =
    app.metadataCache.getFileCache(file)?.frontmatter?.status;
  return typeof status === 'string' && status.trim() !== '' ? status : ' ';
}

/**
 * The status that all the notes have, or `undefined` when they differ.
 */
function getCommonStatus(app: App, files: TFile[]): string | undefined {
  const statuses = new Set(files.map(file => getNoteStatus(app, file)));
  return statuses.size === 1 ? [...statuses][0] : undefined;
}

/**
 * Whether a note is a task for the calendar: it has a status or one of the
 * calendar's date properties.
 */
function isNoteTask(host: NoteStatusHost, file: TAbstractFile): file is TFile {
  if (!(file instanceof TFile) || file.extension !== 'md') return false;
  const frontmatter = host.app.metadataCache.getFileCache(file)?.frontmatter;
  if (!frontmatter) return false;
  const { dateProperty, startDateProperty } =
    host.configManager.getCalendarSettings();
  return ['status', dateProperty, startDateProperty].some(
    property => property in frontmatter
  );
}

async function setNoteStatus(
  host: NoteStatusHost,
  files: TFile[],
  status: string
): Promise<void> {
  const { dateProperty, startDateProperty } =
    host.configManager.getCalendarSettings();
  let recurrences = 0;
  for (const file of files) {
    let result;
    try {
      result = await updateTaskStatus(
        host.app,
        file,
        undefined,
        '',
        status,
        dateProperty,
        startDateProperty
      );
    } catch (error) {
      handleError(error, `Failed to update the status of ${file.path}`, logger);
      continue;
    }
    if (result.recurringTaskCreated) recurrences++;
  }
  if (recurrences > 0) {
    new Notice(
      recurrences === 1
        ? 'Task completed — next recurrence created'
        : `Tasks completed — ${recurrences} next recurrences created`
    );
  }
}

class NoteStatusModal extends SuggestModal<TaskStatusOption> {
  private readonly currentStatus: string | undefined;

  constructor(
    private readonly host: NoteStatusHost,
    private readonly files: TFile[]
  ) {
    super(host.app);
    this.currentStatus = getCommonStatus(host.app, files);
    this.setPlaceholder('Set the status of the note');
  }

  getSuggestions(query: string): TaskStatusOption[] {
    const lowerQuery = query.toLowerCase();
    return DROPDOWN_STATUS_OPTIONS.filter(option =>
      option.label.toLowerCase().includes(lowerQuery)
    );
  }

  renderSuggestion(option: TaskStatusOption, el: HTMLElement): void {
    el.addClass('mod-complex');
    const content = el.createDiv('suggestion-content');
    content.createDiv({ cls: 'suggestion-title', text: option.label });
    const aux = el.createDiv('suggestion-aux');
    const icon = aux.createSpan('suggestion-flair');
    setIcon(
      icon,
      option.value === this.currentStatus
        ? 'check'
        : getStatusIconName(option.value)
    );
  }

  onChooseSuggestion(option: TaskStatusOption): void {
    void setNoteStatus(this.host, this.files, option.value);
  }
}

function addStatusMenu(menu: Menu, host: NoteStatusHost, files: TFile[]) {
  const currentStatus = getCommonStatus(host.app, files);
  menu.addItem(item => {
    item.setTitle('Set status').setIcon('circle-check').setSection('action');
    const submenu = (item as MenuItemWithSubmenu).setSubmenu?.();
    if (!submenu) {
      item.onClick(() => new NoteStatusModal(host, files).open());
      return;
    }
    for (const option of DROPDOWN_STATUS_OPTIONS) {
      submenu.addItem(statusItem =>
        statusItem
          .setTitle(option.label)
          .setIcon(getStatusIconName(option.value))
          .setChecked(option.value === currentStatus)
          .onClick(() => void setNoteStatus(host, files, option.value))
      );
    }
  });
}

/**
 * Lets the status of a note that is a task be changed as the calendar
 * changes it, adding and removing the dates that go with the status: from
 * a command on the active note, and from the menu of a note in the file
 * explorer, a tab or a base.
 */
export function registerNoteStatusActions(
  plugin: Plugin,
  host: NoteStatusHost
) {
  const { app } = host;

  plugin.addCommand({
    id: 'set-note-status',
    name: 'Set status of current note',
    checkCallback: checking => {
      const file = app.workspace.getActiveFile();
      if (!file || file.extension !== 'md') return false;
      if (!checking) new NoteStatusModal(host, [file]).open();
      return true;
    },
  });

  plugin.registerEvent(
    app.workspace.on('file-menu', (menu, file) => {
      if (isNoteTask(host, file)) addStatusMenu(menu, host, [file]);
    })
  );

  plugin.registerEvent(
    app.workspace.on('files-menu', (menu, files) => {
      const notes = files.filter(file => isNoteTask(host, file));
      if (notes.length > 0 && notes.length === files.length) {
        addStatusMenu(menu, host, notes);
      }
    })
  );
}
