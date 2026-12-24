import { App, PluginSettingTab, Setting } from 'obsidian';
import {
  DEFAULT_PLUGIN_SETTINGS,
  type LogLevel,
} from './TasksCalendarSettings';
import { parseHeadingText } from './backend/archive';
import TasksCalendarPlugin from './main';

export class SettingTab extends PluginSettingTab {
  plugin: TasksCalendarPlugin;

  constructor(app: App, plugin: TasksCalendarPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    new Setting(containerEl)
      .setName('Auto-open on startup')
      .setDesc(
        'Automatically open the tasks calendar view when Obsidian starts'
      )
      .addToggle(toggle =>
        toggle
          .setValue(this.plugin.configManager.get('autoOpenOnStartup'))
          .onChange(async value => {
            await this.plugin.configManager.set('autoOpenOnStartup', value);
          })
      );

    new Setting(containerEl)
      .setName('Handle task checkboxes in notes')
      .setDesc(
        'Checking a task in a note records its completion date as the calendar does, and right-clicking a checkbox shows the actions of the calendar on the task'
      )
      .addToggle(toggle =>
        toggle
          .setValue(this.plugin.configManager.get('handleNoteCheckboxes'))
          .onChange(async value => {
            await this.plugin.configManager.set('handleNoteCheckboxes', value);
          })
      );

    new Setting(containerEl)
      .setName('Add created date to new tasks')
      .setDesc(
        'Tasks created from the calendar or at the cursor get a "created" date. A task that is a note of its own does not.'
      )
      .addToggle(toggle =>
        toggle
          .setValue(this.plugin.configManager.get('addCreatedDate'))
          .onChange(async value => {
            await this.plugin.configManager.set('addCreatedDate', value);
          })
      );

    new Setting(containerEl)
      .setName('Archive heading')
      .setDesc(
        'Archiving a task moves it to the end of the section under this heading in its note. The heading is added at the end of the note if it is missing.'
      )
      .addText(text =>
        text
          .setPlaceholder(DEFAULT_PLUGIN_SETTINGS.archiveHeading)
          .setValue(this.plugin.configManager.get('archiveHeading'))
          .onChange(async value => {
            const heading = parseHeadingText(value);
            if (!heading) return;
            await this.plugin.configManager.set('archiveHeading', heading);
          })
      );

    new Setting(containerEl).setName('Advanced').setHeading();

    new Setting(containerEl)
      .setName('Log level')
      .setDesc('Controls which messages appear in the developer console')
      .addDropdown(dropdown =>
        dropdown
          .addOptions({
            error: 'Error',
            warn: 'Warning',
            log: 'All',
          })
          .setValue(this.plugin.configManager.get('logLevel'))
          .onChange(async value => {
            await this.plugin.configManager.set('logLevel', value as LogLevel);
          })
      );
  }
}
