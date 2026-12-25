import {
  App,
  Modal,
  SecretComponent,
  Setting,
  normalizePath,
  setIcon,
  setTooltip,
} from 'obsidian';
import {
  CalendarSettings,
  DEFAULT_CALENDAR_SETTINGS,
  ExternalSource,
  ExternalSourceStyle,
  externalSourceName,
  isUrlSource,
} from '../TasksCalendarSettings';
import { isFolderPath, toFolderPath } from '../backend/create';
import { isIcsPath } from '../backend/external-sources';
import { normalizeTag } from '../backend/tag';
import { ConfirmModal } from './ConfirmModal';
import { PathSuggest } from './PathSuggest';

const DEFAULT_SOURCE_COLOR = '#3788d8';
const DEFAULT_SOURCE_OPACITY = 1;

function prependColorInput(
  setting: Setting,
  value: string,
  onInput: (color: string) => void
): void {
  const input = setting.controlEl.createEl('input', { type: 'color', value });
  input.addClass('tasks-calendar-external-source-color-input');
  input.addEventListener('input', () => onInput(input.value));
  setting.controlEl.insertBefore(input, setting.controlEl.firstChild);
}

export class CalendarSettingsModal extends Modal {
  private settings: CalendarSettings;
  private onSettingsChange: (settings: CalendarSettings) => void;
  private onDeleteCalendar?: () => void;

  constructor(
    app: App,
    settings: CalendarSettings,
    onSettingsChange: (settings: CalendarSettings) => void,
    onDeleteCalendar?: () => void
  ) {
    super(app);
    this.settings = { ...settings };
    this.onSettingsChange = onSettingsChange;
    this.onDeleteCalendar = onDeleteCalendar;
    this.modalEl.addClass('tasks-calendar-settings-modal');
  }

  onOpen(): void {
    this.setTitle('Calendar settings');
    this.buildContent();
  }

  onClose(): void {
    this.contentEl.empty();
  }

  private update<K extends keyof CalendarSettings>(
    field: K,
    value: CalendarSettings[K]
  ): void {
    this.settings = { ...this.settings, [field]: value };
    this.onSettingsChange({ ...this.settings });
  }

  private buildContent(): void {
    const { contentEl } = this;
    contentEl.empty();
    this.buildBasicSection(contentEl);
    this.buildFilterSection(contentEl);
    this.buildExternalSourcesSection(contentEl);
    this.buildDangerSection(contentEl);
  }

  private buildBasicSection(el: HTMLElement): void {
    new Setting(el).setName('Basic configuration').setHeading();

    new Setting(el)
      .setName('Calendar name')
      .addText(text =>
        text
          .setValue(this.settings.name)
          .onChange(value => this.update('name', value))
      )
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.update('name', this.settings.id.toUpperCase());
            this.buildContent();
          })
      );

    new Setting(el)
      .setName('Task creation destinations')
      .setDesc(
        'Destinations where new tasks will be created when clicking on dates. ' +
          'Specify a .md file path to add tasks as Markdown list items, ' +
          'or a folder path (ending with /) to create new notes. ' +
          'Select the arrow of a file to add its tasks at the top, below the properties, instead of the bottom.'
      );

    this.renderPathList(el);

    new Setting(el)
      .setName('Due date property')
      .addText(text =>
        text
          .setPlaceholder(DEFAULT_CALENDAR_SETTINGS.dateProperty)
          .setValue(this.settings.dateProperty)
          .onChange(value => this.update('dateProperty', value))
      )
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.update('dateProperty', DEFAULT_CALENDAR_SETTINGS.dateProperty);
            this.buildContent();
          })
      );

    new Setting(el)
      .setName('Start date property')
      .addText(text =>
        text
          .setPlaceholder(DEFAULT_CALENDAR_SETTINGS.startDateProperty)
          .setValue(this.settings.startDateProperty)
          .onChange(value => this.update('startDateProperty', value))
      )
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.update(
              'startDateProperty',
              DEFAULT_CALENDAR_SETTINGS.startDateProperty
            );
            this.buildContent();
          })
      );

    new Setting(el)
      .setName('Dataview query')
      .setDesc(
        'Examples: "" (all files), "work" (work folder), -"work" (exclude work folder), #tag (files with tag).'
      )
      .addText(text =>
        text
          .setPlaceholder(DEFAULT_CALENDAR_SETTINGS.query)
          .setValue(this.settings.query)
          .onChange(value => this.update('query', value))
      )
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.update('query', DEFAULT_CALENDAR_SETTINGS.query);
            this.buildContent();
          })
      );
  }

  private renderPathList(el: HTMLElement): void {
    const paths = this.settings.newTaskFilePaths;

    if (paths.length > 0) {
      const chipList = el.createDiv({ cls: 'tasks-calendar-chip-list' });
      for (const path of paths) {
        const chip = chipList.createDiv({ cls: 'tasks-calendar-chip' });
        chip.createSpan({ text: path });
        if (!isFolderPath(path)) this.renderPositionToggle(chip, path);
        const removeBtn = chip.createSpan({
          cls: 'tasks-calendar-chip-remove',
          text: '×',
        });
        removeBtn.addEventListener('click', () => {
          this.updateDestinations(
            paths.filter(p => p !== path),
            this.settings.prependTaskFilePaths.filter(p => p !== path)
          );
          this.buildContent();
        });
      }
    }

    let newPath = '';

    const addPath = () => {
      const trimmed = newPath.trim();
      if (trimmed && !paths.includes(trimmed)) {
        this.update('newTaskFilePaths', [...paths, trimmed]);
        this.buildContent();
      }
    };

    new Setting(el)
      .addSearch(search => {
        search.setPlaceholder('Add destination path...').onChange(value => {
          newPath = value;
        });
        search.inputEl.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addPath();
          }
        });
        new PathSuggest(this.app, search.inputEl, value => {
          newPath = value;
          addPath();
        });
      })
      .addButton(btn => btn.setButtonText('Add').onClick(addPath))
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.updateDestinations(
              [...DEFAULT_CALENDAR_SETTINGS.newTaskFilePaths],
              [...DEFAULT_CALENDAR_SETTINGS.prependTaskFilePaths]
            );
            this.buildContent();
          })
      );
  }

  private renderPositionToggle(chip: HTMLElement, path: string): void {
    const prependPaths = this.settings.prependTaskFilePaths;
    const prepends = prependPaths.includes(path);
    const toggle = chip.createSpan({ cls: 'tasks-calendar-chip-action' });
    setIcon(toggle, prepends ? 'arrow-up-to-line' : 'arrow-down-to-line');
    setTooltip(
      toggle,
      prepends ? 'New tasks go to the top' : 'New tasks go to the bottom'
    );
    toggle.addEventListener('click', () => {
      this.update(
        'prependTaskFilePaths',
        prepends
          ? prependPaths.filter(p => p !== path)
          : [...prependPaths, path]
      );
      this.buildContent();
    });
  }

  private updateDestinations(paths: string[], prependPaths: string[]): void {
    this.settings = {
      ...this.settings,
      newTaskFilePaths: paths,
      prependTaskFilePaths: prependPaths,
    };
    this.onSettingsChange({ ...this.settings });
  }

  private buildExternalSourcesSection(el: HTMLElement): void {
    new Setting(el)
      .setName('External calendar sources')
      .setDesc(
        // eslint-disable-next-line obsidianmd/ui/sentence-case -- ICS is a standard acronym
        'ICS files or folders of them from the vault, or ICS URLs, to overlay on the calendar.'
      )
      .setHeading();

    for (const source of this.settings.externalSources) {
      this.buildExternalSourceRow(el, source);
    }
    this.buildAddFileSourceRow(el);
    this.buildAddUrlSourceRow(el);
  }

  private buildExternalSourceRow(el: HTMLElement, source: ExternalSource) {
    const name = externalSourceName(source);
    const sourceSetting = new Setting(el);

    const swatch = sourceSetting.nameEl.createSpan({
      cls: 'tasks-calendar-external-source-swatch',
    });
    swatch.style.backgroundColor = source.color;
    swatch.style.opacity = String(source.opacity);
    sourceSetting.nameEl.appendText(name);
    if (isUrlSource(source)) {
      sourceSetting.setDesc('URL from the secret of this name');
    } else if (isFolderPath(source.path)) {
      // eslint-disable-next-line obsidianmd/ui/sentence-case -- ICS is a standard acronym
      sourceSetting.setDesc('ICS files in this folder');
    }

    prependColorInput(sourceSetting, source.color, color => {
      swatch.style.backgroundColor = color;
      this.updateExternalSource(name, { color });
    });

    sourceSetting.addSlider(slider =>
      slider
        .setLimits(0.1, 1.0, 0.1)
        .setValue(source.opacity)
        .onChange(value => {
          swatch.style.opacity = String(value);
          this.updateExternalSource(name, { opacity: value });
        })
    );

    sourceSetting.addExtraButton(btn =>
      btn
        .setIcon('x')
        .setTooltip('Remove')
        .onClick(() => {
          this.update(
            'externalSources',
            this.settings.externalSources.filter(
              s => externalSourceName(s) !== name
            )
          );
          this.buildContent();
        })
    );
  }

  private addExternalSource(source: ExternalSource): void {
    const sources = this.settings.externalSources;
    const name = externalSourceName(source);
    if (!name || sources.some(s => externalSourceName(s) === name)) return;
    this.update('externalSources', [...sources, source]);
    this.buildContent();
  }

  private buildAddFileSourceRow(el: HTMLElement): void {
    let newPath = '';
    let newColor = DEFAULT_SOURCE_COLOR;

    const addSource = () => {
      const typed = newPath.trim();
      if (!typed) return;
      const path = normalizePath(typed);
      const isFolder =
        isFolderPath(typed) || this.app.vault.getFolderByPath(path) !== null;
      this.addExternalSource({
        path: isFolder && path !== '/' ? `${path}/` : path,
        color: newColor,
        opacity: DEFAULT_SOURCE_OPACITY,
      });
    };

    const icsFolders = new Set(
      this.app.vault
        .getFiles()
        .filter(f => isIcsPath(f.path))
        .map(f => (f.parent ? toFolderPath(f.parent) : '/'))
    );

    const setting = new Setting(el)
      // eslint-disable-next-line obsidianmd/ui/sentence-case -- ICS is a standard acronym
      .setName('ICS file or folder');
    setting
      .addSearch(search => {
        search
          .setPlaceholder('Add path of .ics file or folder...')
          .onChange(value => {
            newPath = value;
          });
        search.inputEl.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addSource();
          }
        });
        new PathSuggest(
          this.app,
          search.inputEl,
          value => {
            newPath = value;
            addSource();
          },
          p => isIcsPath(p) || icsFolders.has(p)
        );
      })
      .addButton(btn => btn.setButtonText('Add').onClick(addSource));

    prependColorInput(setting, newColor, color => {
      newColor = color;
    });
  }

  private buildAddUrlSourceRow(el: HTMLElement): void {
    let newSecret: string | null = null;
    let newColor = DEFAULT_SOURCE_COLOR;

    const addSource = () => {
      if (!newSecret) return;
      this.addExternalSource({
        secret: newSecret,
        color: newColor,
        opacity: DEFAULT_SOURCE_OPACITY,
      });
    };

    const setting = new Setting(el)
      // eslint-disable-next-line obsidianmd/ui/sentence-case -- ICS is a standard acronym
      .setName('ICS URL')
      .setDesc(
        'Select or create a secret that holds the URL, such as the secret address of a Google calendar. The URL is fetched every 15 minutes while the calendar is open.'
      )
      .addComponent(controlEl =>
        new SecretComponent(this.app, controlEl).onChange(value => {
          newSecret = value;
        })
      )
      .addButton(btn => btn.setButtonText('Add').onClick(addSource));

    prependColorInput(setting, newColor, color => {
      newColor = color;
    });
  }

  private updateExternalSource(
    name: string,
    changes: Partial<ExternalSourceStyle>
  ): void {
    const sources = this.settings.externalSources.map(s =>
      externalSourceName(s) === name ? { ...s, ...changes } : s
    );
    this.update('externalSources', sources);
  }

  private buildFilterSection(el: HTMLElement): void {
    new Setting(el).setName('Task filtering').setHeading();

    this.renderStringList(
      el,
      'Excluded statuses',
      'Tasks with these statuses are excluded from the calendar, regardless of inclusion settings.',
      'excludedStatuses',
      false
    );

    this.renderStringList(
      el,
      'Included statuses',
      'Only tasks with these statuses are shown. Leave empty to include all (except excluded).',
      'includedStatuses',
      false
    );

    this.renderStringList(
      el,
      'Excluded tags',
      'Tasks with these tags are excluded from the calendar, regardless of inclusion settings.',
      'excludedTags',
      true
    );

    this.renderStringList(
      el,
      'Included tags',
      'Only tasks with these tags are shown. Leave empty to include all (except excluded).',
      'includedTags',
      true
    );
  }

  private renderStringList(
    el: HTMLElement,
    name: string,
    desc: string,
    field:
      'excludedStatuses' | 'includedStatuses' | 'excludedTags' | 'includedTags',
    isTag: boolean
  ): void {
    new Setting(el).setName(name).setDesc(desc);

    const items = this.settings[field];

    if (items.length > 0) {
      const chipList = el.createDiv({ cls: 'tasks-calendar-chip-list' });
      for (const item of items) {
        const chip = chipList.createDiv({ cls: 'tasks-calendar-chip' });
        chip.createSpan({ text: item });
        const removeBtn = chip.createSpan({
          cls: 'tasks-calendar-chip-remove',
          text: '×',
        });
        removeBtn.addEventListener('click', () => {
          this.update(
            field,
            items.filter(i => i !== item)
          );
          this.buildContent();
        });
      }
    }

    let newValue = '';

    const addItem = () => {
      const processed = isTag ? normalizeTag(newValue) : newValue.trim();
      if (processed && !items.includes(processed)) {
        this.update(field, [...items, processed]);
        this.buildContent();
      }
    };

    new Setting(el)
      .addText(text => {
        text.setPlaceholder(isTag ? '#tag' : 'e.g. x').onChange(value => {
          newValue = value;
        });
        text.inputEl.addEventListener('keydown', (e: KeyboardEvent) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            addItem();
          }
        });
      })
      .addButton(btn => btn.setButtonText('Add').onClick(addItem))
      .addExtraButton(btn =>
        btn
          .setIcon('reset')
          .setTooltip('Reset to default')
          .onClick(() => {
            this.update(field, [...DEFAULT_CALENDAR_SETTINGS[field]]);
            this.buildContent();
          })
      );
  }

  private buildDangerSection(el: HTMLElement): void {
    if (this.settings.id === 'default' || !this.onDeleteCalendar) return;

    new Setting(el)
      .setName('Delete calendar')
      .setDesc('This action cannot be undone.')
      .addButton(btn =>
        btn
          .setButtonText('Delete')
          .setWarning()
          .onClick(() => {
            new ConfirmModal(
              this.app,
              `Are you sure you want to delete '${this.settings.name}'?`,
              () => {
                this.onDeleteCalendar!();
                this.close();
              }
            ).open();
          })
      );
  }
}
