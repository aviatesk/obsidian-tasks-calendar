import { Plugin, WorkspaceLeaf } from 'obsidian';
import type { DataviewApi } from 'obsidian-dataview';
import {
  HOVER_LINK_SOURCE,
  VIEW_TYPE,
  AUTO_OPEN_DELAY,
} from './TasksCalendarSettings';
import { TasksCalendarItemView } from './TasksCalendarItemView';
import { SettingTab } from './TasksCalendarSettingsTab';
import {
  TaskPropertySuggest,
  createBracketInputHandler,
  moveEditorSuggestFirst,
} from './editor/TaskPropertySuggest';
import { createDatePropertyExtension } from './editor/DatePropertyDecoration';
import { createDatePropertyPostProcessor } from './editor/DatePropertyPostProcessor';
import type { TaskCheckboxHost } from './editor/TaskCheckboxActions';
import { createTaskCheckboxExtension } from './editor/TaskCheckboxExtension';
import { createTaskCheckboxPostProcessor } from './editor/TaskCheckboxPostProcessor';
import { registerDataviewTaskCheckboxes } from './editor/DataviewTaskCheckbox';
import { registerNoteStatusActions } from './editor/NoteStatusActions';
import { registerAddTaskCommand } from './editor/AddTaskCommand';
import { registerTaskCommands } from './editor/TaskCommands';
import { createLogger, setLogLevel } from './logging';
import { ConfigManager } from './ConfigManager';
import { getDataviewApi } from './backend/dataview';

export default class TasksCalendarPlugin extends Plugin {
  private readonly logger = createLogger('Plugin');
  configManager!: ConfigManager;

  get dataviewApi(): DataviewApi | undefined {
    return getDataviewApi(this.app);
  }

  async onload() {
    this.logger.log('Loading plugin');
    this.configManager = await ConfigManager.initialize(
      () => this.loadData(),
      data => this.saveData(data)
    );

    setLogLevel(this.configManager.get('logLevel'));
    this.configManager.subscribe('logLevel', (_key, value) =>
      setLogLevel(value)
    );

    this.registerView(VIEW_TYPE, leaf => new TasksCalendarItemView(leaf, this));

    this.addCommand({
      id: 'open',
      name: 'Open calendar',
      icon: 'lucide-calendar-check',
      callback: () => this.activateView(),
    });

    this.addSettingTab(new SettingTab(this.app, this));

    this.registerHoverLinkSource(HOVER_LINK_SOURCE, {
      defaultMod: true,
      display: 'Tasks Calendar',
    });

    const taskPropertySuggest = new TaskPropertySuggest(
      this.app,
      this.configManager
    );
    this.registerEditorSuggest(taskPropertySuggest);
    moveEditorSuggestFirst(this.app, taskPropertySuggest);
    this.registerEditorExtension(createBracketInputHandler());
    this.registerEditorExtension(
      createDatePropertyExtension(this.app, this.configManager)
    );
    this.registerMarkdownPostProcessor(
      createDatePropertyPostProcessor(this.app, this.configManager)
    );

    const checkboxHost: TaskCheckboxHost = {
      app: this.app,
      configManager: this.configManager,
      showDateInCalendar: date => this.showDateInCalendar(date),
    };
    this.registerEditorExtension(createTaskCheckboxExtension(checkboxHost));
    this.registerMarkdownPostProcessor(
      createTaskCheckboxPostProcessor(checkboxHost)
    );
    registerDataviewTaskCheckboxes(this, checkboxHost);
    registerAddTaskCommand(this, checkboxHost);
    registerTaskCommands(this, checkboxHost);
    registerNoteStatusActions(this, checkboxHost);

    this.app.workspace.onLayoutReady(() => {
      this.addRibbonIcon('lucide-calendar-check', 'Tasks calendar', () => {
        void this.activateView();
      });

      if (this.configManager.get('autoOpenOnStartup')) {
        setTimeout(() => {
          void this.activateView();
        }, AUTO_OPEN_DELAY);
      }
    });
  }

  onunload() {
    this.logger.log('Unloading plugin');
  }

  async onExternalSettingsChange() {
    this.logger.log('Settings changed on disk, reloading');
    await this.configManager.reload();
  }

  private async activateView(): Promise<WorkspaceLeaf | null> {
    const { workspace } = this.app;
    const leaves = workspace.getLeavesOfType(VIEW_TYPE);
    let leaf: WorkspaceLeaf | null;
    if (leaves.length > 0) {
      leaf = leaves[0];
    } else {
      leaf = workspace.getRightLeaf(false);
      if (leaf) {
        await leaf.setViewState({
          type: VIEW_TYPE,
          active: true,
        });
      }
    }
    if (leaf) {
      await workspace.revealLeaf(leaf);
    }
    return leaf;
  }

  private async showDateInCalendar(date: Date) {
    const leaf = await this.activateView();
    if (leaf?.view instanceof TasksCalendarItemView) leaf.view.showDate(date);
  }
}
