import {
  Events,
  ItemView,
  Notice,
  WorkspaceLeaf,
  debounce,
  TFile,
} from 'obsidian';
import { Calendar, EventApi, EventInput } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import interactionPlugin from '@fullcalendar/interaction';
import {
  CalendarSettings,
  DEFAULT_CALENDAR_SETTINGS,
  VIEW_TYPE,
  HOVER_LINK_SOURCE,
  FIRST_DAY,
  externalSourceName,
} from './TasksCalendarSettings';
import {
  CalendarLocalState,
  loadCalendarLocalState,
  saveCalendarLocalState,
} from './CalendarLocalState';
import TasksCalendarPlugin from './main';
import React from 'react';
import {
  CalendarFooter,
  CalendarFooterCallbacks,
} from './frontend/CalendarFooter';
import { TaskTooltipModal } from './frontend/TaskClickTooltip';
import { ExternalEventModal } from './frontend/ExternalEventModal';
import { PeriodScroller } from './frontend/PeriodScroller';
import getTasksAsEvents from './backend/query';
import openTask from './backend/open';
import updateTaskDates, {
  updateTaskStatus,
  updateTaskText,
  updateTaskRecurrence,
  updateTaskProperty,
  UpdateStatusResult,
} from './backend/update';
import { type NewTask, createTask } from './backend/create';
import { archiveTask } from './backend/archive';
import { deleteTask } from './backend/delete';
import handleError, { StaleTaskError } from './backend/error-handling';
import { ExternalSourceReader, readsPath } from './backend/external-sources';
import { createLogger } from './logging';

const REINDEX_WAIT_MS = 5000;
const FEED_CHECK_INTERVAL_MS = 60 * 1000;
const ICS_CHANGE_DEBOUNCE_MS = 300;
const PAST_EXTERNAL_EVENT_OPACITY = 0.5;

const VIEW_OPTIONS = [
  { name: 'Month', value: 'dayGridMonth' },
  { name: 'Week', value: 'timeGridWeek' },
  { name: '3 Days', value: 'timeGridThreeDay' },
  { name: 'Day', value: 'timeGridDay' },
  { name: 'List', value: 'listWeek' },
];

function viewName(viewType: string): string {
  return VIEW_OPTIONS.find(view => view.value === viewType)?.name ?? 'Views';
}

/**
 * Shows the name of the current view on the view menu button. FullCalendar
 * renders the button's text only from its options, so the text node is
 * updated in place, which keeps the dropdown appended to the button.
 */
function setViewMenuLabel(calendarEl: HTMLElement, viewType: string): void {
  const button = calendarEl.querySelector('.fc-viewMenu-button');
  const label = Array.from(button?.childNodes ?? []).find(
    node => node.nodeType === Node.TEXT_NODE
  );
  if (label) label.textContent = viewName(viewType);
}

export class TasksCalendarItemView extends ItemView {
  private readonly logger = createLogger('ItemView');
  calendar: Calendar | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private activeTooltipModal: TaskTooltipModal | null = null;
  private readonly recentWrites = new Map<string, number>();
  private calendarFooter: CalendarFooter | null = null;
  private settings: CalendarSettings = DEFAULT_CALENDAR_SETTINGS;
  private plugin: TasksCalendarPlugin;
  private footerEl: HTMLElement | null = null;
  private closeDropdown: ((event: MouseEvent) => void) | null = null;
  private periodScroller: PeriodScroller | null = null;
  private pendingDate: Date | null = null;
  private readonly externalSources: ExternalSourceReader;

  constructor(leaf: WorkspaceLeaf, plugin: TasksCalendarPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.externalSources = new ExternalSourceReader(this.app, () =>
      this.calendar?.refetchEvents()
    );
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return 'Tasks calendar';
  }

  getIcon(): string {
    return 'lucide-calendar-check';
  }

  /**
   * Moves the calendar to the period that contains `date`, once the calendar
   * has been created if the view has just been opened.
   */
  showDate(date: Date) {
    if (this.calendar) {
      this.calendar.gotoDate(date);
    } else {
      this.pendingDate = date;
    }
  }

  async onOpen() {
    await super.onOpen();
    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass('tasks-calendar-container');

    const calendarEl = container.createDiv('calendar-container');

    this.footerEl = container.createDiv('calendar-footer-container');
    this.renderFooter();

    this.register(
      this.plugin.configManager.onReload(() => this.applyReloadedSettings())
    );

    // Delay calendar initialization to ensure container is properly sized
    setTimeout(() => {
      this.settings = this.plugin.configManager.getCalendarSettings();
      this.initializeCalendar(calendarEl);
    }, 100);
  }

  private onKeydown = (event: KeyboardEvent) => {
    if (event.metaKey) {
      // Reserved for future meta key handling
    }
  };

  private onHoverLink = (
    event: React.MouseEvent,
    hoverFilePath: string,
    hoverLine?: number
  ) => {
    this.app.workspace.trigger('hover-link', {
      event: event.nativeEvent,
      source: HOVER_LINK_SOURCE,
      targetEl: event.currentTarget as HTMLElement,
      hoverParent: {
        hoverPopover: null,
      },
      linktext: hoverFilePath,
      sourcePath: hoverFilePath,
      state: {
        scroll: hoverLine,
      },
    });
  };

  private initializeCalendar(calendarEl: HTMLElement) {
    const calendar = new Calendar(calendarEl, {
      plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
      initialView: this.settings.viewType,
      headerToolbar: {
        left: 'prev,next todayButton',
        center: 'title',
        right: 'viewMenu',
      },
      views: {
        timeGridThreeDay: {
          type: 'timeGrid',
          duration: { days: 3 },
          buttonText: '3 days',
        },
      },
      nowIndicator: true,
      dateClick: info => {
        const isTimeGridView = info.view.type.includes('timeGrid');
        this.showTaskCreationTooltip(info.date, !isTimeGridView);
      },
      editable: true,
      dayMaxEvents: true,
      events: (_fetchInfo, successCallback, failureCallback) => {
        this.fetchCalendarEvents(successCallback, failureCallback);
      },
      eventOrder: '-priority',
      firstDay: FIRST_DAY,
      eventTimeFormat: {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      },
      datesSet: info => setViewMenuLabel(calendarEl, info.view.type),
      eventDidMount: info => {
        const opacity = info.event.extendedProps.opacity as number | undefined;
        if (opacity !== undefined) {
          const factor = info.isPast ? PAST_EXTERNAL_EVENT_OPACITY : 1;
          info.el.style.opacity = String(opacity * factor);
        }
      },
      eventDrop: info => {
        if (info.event && info.oldEvent)
          void this.handleTaskDateChange(info.event, info.oldEvent);
      },
      eventResize: info => {
        if (info.event && info.oldEvent)
          void this.handleTaskDateChange(info.event, info.oldEvent);
      },
      eventClick: info => {
        this.closeActiveTooltip();

        if (info.event.extendedProps.isExternal) {
          new ExternalEventModal(this.app, info.event).open();
          return;
        }

        const filePath = info.event.extendedProps.filePath;
        const line = info.event.extendedProps.line;
        const taskText = info.event.extendedProps.taskText;
        const cleanText =
          info.event.extendedProps.cleanText || info.event.title;
        const startDate = info.event.startStr;
        const endDate = info.event.endStr;
        const tags = info.event.extendedProps.tags;
        const status = info.event.extendedProps.status;
        const isAllDay = info.event.allDay;
        const recurrence = info.event.extendedProps.recurrence;
        const hasBody = info.event.extendedProps.hasBody;
        const isGhost = info.event.extendedProps.isGhost;

        if (filePath) {
          this.openTaskTooltip({
            taskText: taskText || 'Task details not available',
            cleanText,
            filePath,
            startDate,
            endDate,
            tags,
            status,
            line,
            isAllDay,
            event: info.event,
            recurrence,
            hasBody,
            isGhost,
          });
        }
      },
      customButtons: {
        todayButton: {
          text: '📅',
          hint: 'Go to today',
          click: () => {
            if (this.calendar) {
              this.calendar.today();
            }
          },
        },
        viewMenu: {
          text: viewName(this.settings.viewType),
          click: e => {
            const button = e.currentTarget as HTMLElement;
            let dropdown = button.querySelector<HTMLElement>('.view-dropdown');

            if (!dropdown) {
              dropdown = document.createElement('div');
              dropdown.className = 'view-dropdown';
              button.appendChild(dropdown);

              this.closeDropdown = (event: MouseEvent) => {
                if (!button.contains(event.target as Node)) {
                  dropdown!.classList.remove('show');
                }
              };
              document.addEventListener('click', this.closeDropdown);
            }

            dropdown.empty();
            const currentView =
              this.calendar?.view.type ?? this.settings.viewType;

            VIEW_OPTIONS.forEach(view => {
              const option = dropdown.createDiv({
                cls:
                  'view-option' +
                  (view.value === currentView ? ' is-active' : ''),
                text: view.name,
              });
              option.addEventListener('click', () => {
                if (this.calendar) {
                  this.calendar.changeView(view.value);
                  dropdown.classList.remove('show');
                  this.settings.viewType = view.value;
                  void this.plugin.configManager.saveCalendarSettings(
                    this.settings
                  );
                }
              });
            });

            dropdown.classList.toggle('show');
          },
        },
      },
      eventMouseEnter: info => {
        const filePath = info.event.extendedProps.filePath;
        const line = info.event.extendedProps.line;

        if (filePath && line) {
          this.app.workspace.trigger('hover-link', {
            event: info.jsEvent,
            source: HOVER_LINK_SOURCE,
            targetEl: info.el,
            hoverParent: {
              hoverPopover: null,
            },
            linktext: filePath,
            sourcePath: filePath,
            state: {
              scroll: line,
            },
          });
        }
      },
    });

    document.addEventListener('keydown', this.onKeydown);

    this.calendar = calendar;

    const refetchLater = debounce(
      () => {
        this.calendar?.refetchEvents();
      },
      3000,
      true
    );
    this.registerEvent(
      (this.app.metadataCache as Events).on(
        'dataview:metadata-change',
        (_type, file) => {
          if (file instanceof TFile) this.refetchIfRecentlyWritten(file.path);
          refetchLater();
        }
      )
    );

    this.calendar.render();
    if (this.pendingDate) {
      this.calendar.gotoDate(this.pendingDate);
      this.pendingDate = null;
    }

    // FullCalendar may replace the title element, so the click on it is
    // caught on the calendar.
    this.registerDomEvent(calendarEl, 'click', evt => {
      const title = (evt.target as HTMLElement).closest<HTMLElement>(
        '.fc-toolbar-title'
      );
      if (title) this.togglePeriodScroller(title);
    });

    setTimeout(() => {
      if (this.calendar) {
        this.calendar.updateSize();
      }
    }, 200);

    this.setupResizeObserver(calendarEl);

    const deferUpdateSize = () => {
      setTimeout(() => {
        if (this.calendar) {
          this.calendar.updateSize();
        }
      }, 100);
    };
    this.registerEvent(this.app.workspace.on('resize', deferUpdateSize));
    this.registerEvent(this.app.workspace.on('layout-change', deferUpdateSize));

    const { vault } = this.app;
    const refetchIcs = debounce(
      () => {
        this.calendar?.refetchEvents();
      },
      ICS_CHANGE_DEBOUNCE_MS,
      true
    );
    const refetchFor = (...paths: string[]) => {
      if (
        this.settings.externalSources.some(s =>
          paths.some(p => readsPath(s, p))
        )
      ) {
        refetchIcs();
      }
    };
    this.registerEvent(vault.on('create', file => refetchFor(file.path)));
    this.registerEvent(vault.on('modify', file => refetchFor(file.path)));
    this.registerEvent(vault.on('delete', file => refetchFor(file.path)));
    this.registerEvent(
      vault.on('rename', (file, oldPath) => refetchFor(file.path, oldPath))
    );
    this.registerInterval(
      window.setInterval(() => {
        this.externalSources.refreshStaleFeeds(this.visibleExternalSources());
      }, FEED_CHECK_INTERVAL_MS)
    );
  }

  private openTaskTooltip(props: {
    taskText: string;
    cleanText: string;
    filePath: string;
    startDate: string;
    endDate: string | undefined;
    tags: string[];
    status: string;
    line?: number;
    isAllDay: boolean;
    event?: EventApi;
    recurrence?: string;
    hasBody?: boolean;
    isGhost?: boolean;
  }) {
    const isGhost = props.isGhost ?? false;
    let filePath = props.filePath;
    let expectedTaskText: string = props.event?.extendedProps.taskText ?? '';

    this.activeTooltipModal = new TaskTooltipModal(this.app, {
      configManager: this.plugin.configManager,
      taskText: props.taskText || 'Task details not available',
      cleanText: props.cleanText,
      filePath,
      onOpenFile: () => {
        void openTask(this.app, filePath, props.line);
        this.closeActiveTooltip();
      },
      startDate: props.startDate,
      endDate: props.endDate,
      tags: props.tags,
      status: props.status,
      line: props.line,
      isAllDay: props.isAllDay,
      recurrence: props.recurrence,
      hasBody: props.hasBody,
      onUpdateDates: isGhost
        ? undefined
        : (
            newStartDate: Date | null,
            newEndDate: Date | null,
            isAllDay: boolean,
            wasMultiDay: boolean
          ) => {
            void this.handleTaskDateUpdate(
              props.event || ({} as EventApi),
              newStartDate,
              newEndDate,
              isAllDay,
              wasMultiDay,
              filePath,
              props.line,
              expectedTaskText
            );
          },
      onUpdateRecurrence: (newPattern: string) => {
        void this.handleTaskRecurrenceUpdate(
          props.event || ({} as EventApi),
          newPattern,
          filePath,
          props.line,
          expectedTaskText
        );
      },
      onUpdateProperty: isGhost
        ? undefined
        : (propertyName: string, newValue: string) => {
            void this.handleTaskPropertyUpdate(
              propertyName,
              newValue,
              filePath,
              props.line,
              expectedTaskText
            );
          },
      onUpdateStatus: (newStatus: string) => {
        void this.handleTaskStatusUpdate(
          newStatus,
          filePath,
          props.line,
          expectedTaskText
        );
      },
      onUpdateText: async (newText: string, originalText: string) => {
        const updatedFilePath = await this.handleTaskTextUpdate(
          newText,
          originalText,
          filePath,
          props.line,
          expectedTaskText
        );
        if (updatedFilePath) {
          filePath = updatedFilePath;
          expectedTaskText = newText;
        }
        return updatedFilePath;
      },
      onDeleteTask: (taskFilePath: string, line?: number) => {
        return this.handleTaskDeletion(taskFilePath, line, expectedTaskText);
      },
      onArchiveTask:
        isGhost || props.line === undefined
          ? undefined
          : (taskFilePath: string, line: number) =>
              this.handleTaskArchiving(taskFilePath, line, expectedTaskText),
      onHoverLink: this.onHoverLink,
    });

    this.activeTooltipModal.open();
  }

  private async handleTaskDateUpdate(
    event: EventApi,
    newStartDate: Date | null,
    newEndDate: Date | null,
    isAllDay: boolean,
    wasMultiDay: boolean,
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<void> {
    if (!filePath || !newStartDate) {
      this.logger.warn('Unable to update task: missing required information');
      new Notice('Unable to update task: missing required information');
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return;
    }

    const dateProperty = this.settings.dateProperty;
    const startDateProperty = this.settings.startDateProperty;

    try {
      await updateTaskDates(
        this.app,
        file,
        line,
        expectedTaskText,
        newStartDate,
        newEndDate || null,
        isAllDay,
        startDateProperty,
        dateProperty,
        event.allDay,
        wasMultiDay
      );

      new Notice('Task date updated successfully');
      this.refetchNowAndOnReindex(filePath);
    } catch (error) {
      this.handleTaskError(error, 'Failed to update task date', filePath);
    }
  }

  private async handleTaskRecurrenceUpdate(
    _event: EventApi,
    newPattern: string,
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<void> {
    if (!filePath) {
      this.logger.warn('Unable to update task: missing file information');
      new Notice('Unable to update task: missing file information');
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return;
    }

    try {
      await updateTaskRecurrence(
        this.app,
        file,
        line,
        expectedTaskText,
        newPattern
      );
      new Notice(
        newPattern ? 'Task recurrence updated' : 'Task recurrence removed'
      );
      this.refetchNowAndOnReindex(filePath);
    } catch (error) {
      this.handleTaskError(error, 'Failed to update task recurrence', filePath);
    }
  }

  private async handleTaskPropertyUpdate(
    propertyName: string,
    newValue: string,
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<void> {
    if (!filePath) {
      this.logger.warn('Unable to update task: missing file information');
      new Notice('Unable to update task: missing file information');
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return;
    }

    try {
      await updateTaskProperty(
        this.app,
        file,
        line,
        expectedTaskText,
        propertyName,
        newValue
      );
      new Notice(`Task ${propertyName} updated`);
      this.refetchNowAndOnReindex(filePath);
    } catch (error) {
      this.handleTaskError(
        error,
        `Failed to update task ${propertyName}`,
        filePath
      );
    }
  }

  private async handleTaskStatusUpdate(
    newStatus: string,
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<void> {
    if (!filePath) {
      this.logger.warn('Unable to update task: missing file information');
      new Notice('Unable to update task: missing file information');
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return;
    }

    try {
      const statusResult: UpdateStatusResult = await updateTaskStatus(
        this.app,
        file,
        line,
        expectedTaskText,
        newStatus,
        this.settings.dateProperty,
        this.settings.startDateProperty
      );

      if (statusResult.recurringTaskCreated) {
        new Notice('Task completed — next recurrence created');
      } else {
        new Notice('Task status updated successfully');
      }

      if (statusResult.createdFilePath) {
        this.expectReindex(statusResult.createdFilePath);
      }
      this.refetchNowAndOnReindex(filePath);
    } catch (error) {
      this.handleTaskError(error, 'Failed to update task status', filePath);
    }
  }

  private async handleTaskTextUpdate(
    newText: string,
    originalText: string,
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<string | undefined> {
    if (!filePath) {
      this.logger.warn('Unable to update task: missing file information');
      new Notice('Unable to update task: missing file information');
      return undefined;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return undefined;
    }

    try {
      const newFilePath = await updateTaskText(
        this.app,
        file,
        line,
        expectedTaskText,
        originalText,
        newText
      );

      if (newFilePath) {
        new Notice('Task text updated successfully');
        this.refetchNowAndOnReindex(newFilePath);
      }

      return newFilePath;
    } catch (error) {
      this.handleTaskError(error, 'Failed to update task text', filePath);
      return undefined;
    }
  }

  private async handleTaskCreation(
    task: NewTask,
    targetPath: string
  ): Promise<boolean> {
    try {
      const createdFilePath = await createTask(
        this.app,
        targetPath,
        task,
        {
          dateProperty: this.settings.dateProperty,
          startDateProperty: this.settings.startDateProperty,
          addCreatedDate: this.plugin.configManager.get('addCreatedDate'),
        },
        this.settings.prependTaskFilePaths.includes(targetPath)
          ? 'prepend'
          : 'append'
      );

      this.refetchNowAndOnReindex(createdFilePath);
      this.saveLocalState({
        ...this.localState(),
        lastDestination: targetPath,
      });
      new Notice('Task created successfully');
      return true;
    } catch (error) {
      handleError(error, 'Failed to create task', this.logger);
      return false;
    }
  }

  private async handleTaskDateChange(newEvent: EventApi, oldEvent: EventApi) {
    const filePath = newEvent.extendedProps.filePath;
    const line = newEvent.extendedProps.line;
    const expectedTaskText: string = newEvent.extendedProps.taskText ?? '';

    if (!filePath) {
      this.logger.warn('Unable to update task: missing file information');
      new Notice('Unable to update task: missing file information');
      return;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return;
    }

    const dateProperty = this.settings.dateProperty;
    const startDateProperty = this.settings.startDateProperty;

    const newStart = newEvent.start;
    const newEnd = newEvent.end;
    const isAllDay = newEvent.allDay;
    const wasAllDay = oldEvent.allDay;

    if (!newStart) {
      this.logger.warn('Event without start date cannot be updated');
      new Notice('Event without start date cannot be updated');
      return;
    }

    try {
      await updateTaskDates(
        this.app,
        file,
        line,
        expectedTaskText,
        newStart,
        newEnd,
        isAllDay,
        startDateProperty,
        dateProperty,
        wasAllDay
      );

      this.expectReindex(filePath);
      new Notice('Task date updated successfully');
    } catch (error) {
      this.handleTaskError(error, 'Failed to update task date', filePath);
    }
  }

  private async handleTaskDeletion(
    filePath: string,
    line: number | undefined,
    expectedTaskText: string
  ): Promise<boolean> {
    if (!filePath) {
      this.logger.warn('Unable to delete task: missing file information');
      new Notice('Unable to delete task: missing file information');
      return false;
    }

    const file = this.app.vault.getAbstractFileByPath(filePath);
    if (!file || !(file instanceof TFile)) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return false;
    }

    const dateProperty = this.settings.dateProperty;
    const startDateProperty = this.settings.startDateProperty;

    try {
      const success = await deleteTask(
        this.app,
        file,
        line,
        expectedTaskText,
        dateProperty,
        startDateProperty
      );

      if (success) {
        new Notice('Task deleted successfully');

        this.refetchNowAndOnReindex(filePath);
        return true;
      }

      this.logger.warn('Failed to delete task');
      new Notice('Failed to delete task');
      return false;
    } catch (error) {
      this.handleTaskError(error, 'Failed to delete task', filePath);
      return false;
    }
  }

  private async handleTaskArchiving(
    filePath: string,
    line: number,
    expectedTaskText: string
  ): Promise<boolean> {
    const file = this.app.vault.getFileByPath(filePath);
    if (!file) {
      this.logger.warn(`File not found: ${filePath}`);
      new Notice(`File not found: ${filePath}`);
      return false;
    }

    try {
      await archiveTask(this.app, file, line, expectedTaskText, {
        heading: this.plugin.configManager.get('archiveHeading'),
        dateProperty: this.settings.dateProperty,
        startDateProperty: this.settings.startDateProperty,
      });
    } catch (error) {
      this.handleTaskError(error, 'Failed to archive task', filePath);
      return false;
    }
    new Notice('Task archived successfully');
    this.refetchNowAndOnReindex(filePath);
    return true;
  }

  private handleTaskError(error: unknown, context: string, filePath: string) {
    handleError(error, context, this.logger);
    if (error instanceof StaleTaskError) this.refetchNowAndOnReindex(filePath);
  }

  /**
   * Dataview indexes a modified file asynchronously, so the events fetched
   * right after a write still carry the old state of the file, including the
   * line numbers of its tasks. Remember the write, so that the events are
   * fetched again as soon as Dataview has indexed the file.
   */
  private expectReindex(filePath: string) {
    const now = Date.now();
    for (const [path, writtenAt] of this.recentWrites) {
      if (now - writtenAt > REINDEX_WAIT_MS) this.recentWrites.delete(path);
    }
    this.recentWrites.set(filePath, now);
  }

  private refetchNowAndOnReindex(filePath: string) {
    this.expectReindex(filePath);
    this.calendar?.refetchEvents();
  }

  private refetchIfRecentlyWritten(filePath: string) {
    const writtenAt = this.recentWrites.get(filePath);
    if (writtenAt === undefined) return;
    if (Date.now() - writtenAt > REINDEX_WAIT_MS) {
      this.recentWrites.delete(filePath);
      return;
    }
    this.calendar?.refetchEvents();
  }

  private closeActiveTooltip() {
    if (this.activeTooltipModal) {
      this.activeTooltipModal.close();
      this.activeTooltipModal = null;
    }
  }

  private fetchCalendarEvents(
    successCallback: (events: EventInput[]) => void,
    failureCallback: (error: Error) => void
  ) {
    void (async () => {
      let taskEvents: EventInput[] = [];
      if (!this.localState().tasksHidden) {
        const dataviewApi = this.plugin.dataviewApi;
        if (!dataviewApi) {
          this.logger.warn('Dataview plugin not available');
          new Notice(
            'Dataview plugin is not available. Tasks calendar may not work correctly.'
          );
          failureCallback(new Error('Dataview plugin is not available'));
          return;
        }
        try {
          taskEvents = getTasksAsEvents(dataviewApi, this.settings);
        } catch (error) {
          this.logger.warn(`Failed to fetch task events: ${error}`);
          failureCallback(
            error instanceof Error ? error : new Error(String(error))
          );
          return;
        }
      }
      const externalEvents = await this.externalSources.readEvents(
        this.visibleExternalSources()
      );
      this.logger.log(
        `Fetched ${taskEvents.length} task events, ${externalEvents.length} external events`
      );
      successCallback([...taskEvents, ...externalEvents]);
    })();
  }

  private visibleExternalSources() {
    const { hiddenSources } = this.localState();
    return this.settings.externalSources.filter(
      s => !hiddenSources.includes(externalSourceName(s))
    );
  }

  private localState(): CalendarLocalState {
    return loadCalendarLocalState(this.app, this.settings.id);
  }

  private saveLocalState(state: CalendarLocalState) {
    saveCalendarLocalState(this.app, this.settings.id, state);
  }

  private setupResizeObserver(calendarEl: HTMLElement) {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }

    this.resizeObserver = new ResizeObserver(() => {
      if (this.calendar) {
        this.calendar.updateSize();
      }
    });

    this.resizeObserver.observe(calendarEl);
    this.resizeObserver.observe(this.containerEl);
  }

  /**
   * Shows settings that changed on disk, e.g. on another device. The view
   * type changes only with the active calendar, as when switching calendars
   * here, so that a view chosen on another device does not replace this one.
   */
  private applyReloadedSettings() {
    const previousId = this.settings.id;
    this.settings = this.plugin.configManager.getCalendarSettings();
    if (this.calendar) {
      if (this.settings.id !== previousId) {
        this.calendar.changeView(this.settings.viewType);
      }
      this.calendar.refetchEvents();
    }
    this.renderFooter();
  }

  private togglePeriodScroller(titleEl: HTMLElement) {
    if (this.periodScroller?.isOpen) {
      this.periodScroller.close();
      this.periodScroller = null;
      return;
    }
    if (!this.calendar) return;
    this.periodScroller = new PeriodScroller(this.app, this.calendar, titleEl);
    this.periodScroller.open();
  }

  async onClose() {
    await super.onClose();
    this.closeActiveTooltip();
    this.periodScroller?.close();
    this.periodScroller = null;
    this.recentWrites.clear();

    if (this.calendarFooter) {
      this.calendarFooter.destroy();
      this.calendarFooter = null;
    }

    if (this.calendar) {
      this.calendar.destroy();
      this.calendar = null;
    }

    if (this.closeDropdown) {
      document.removeEventListener('click', this.closeDropdown);
    }

    document.removeEventListener('keydown', this.onKeydown);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  onResize() {
    if (this.calendar) {
      this.calendar.updateSize();
    }
  }

  private renderFooter() {
    if (!this.footerEl) return;

    const callbacks: CalendarFooterCallbacks = {
      app: this.app,
      getCalendarSettings: (calendarId: string) => {
        return this.plugin.configManager.getCalendarSettings(calendarId);
      },
      getCalendarsList: () => {
        return this.plugin.configManager.getCalendarsList();
      },
      activeCalendarId: this.settings.id,
      localState: this.localState(),
      onCalendarChange: calendarId => {
        void this.plugin.configManager.setActiveCalendarId(calendarId);

        this.settings = this.plugin.configManager.getCalendarSettings();
        if (this.calendar) {
          this.calendar.changeView(this.settings.viewType);
          this.calendar.refetchEvents();
        }

        this.renderFooter();
      },
      onCalendarAdd: () => {
        const newId = `calendar-${Date.now()}`;
        const newCalendarSettings: CalendarSettings = {
          ...DEFAULT_CALENDAR_SETTINGS,
          id: newId,
          name: `New Calendar ${this.plugin.configManager.getCalendarsList().length + 1}`,
        };

        void this.plugin.configManager.addCalendar(newCalendarSettings);
        void this.plugin.configManager.setActiveCalendarId(newId);
        this.settings = newCalendarSettings;

        this.renderFooter();
        if (this.calendar) {
          this.calendar.refetchEvents();
        }
      },
      onCalendarDelete: calendarId => {
        void this.plugin.configManager.deleteCalendar(calendarId);
        saveCalendarLocalState(this.app, calendarId, null);

        this.settings = this.plugin.configManager.getCalendarSettings();

        this.renderFooter();
        if (this.calendar) {
          this.calendar.refetchEvents();
        }
      },
      onSettingsChange: (settings: CalendarSettings) => {
        this.settings = settings;
        void this.plugin.configManager.saveCalendarSettings(settings);

        // The footer shows the sources' colors and the calendar's name.
        this.renderFooter();
        if (this.calendar) {
          this.calendar.refetchEvents();
        }
      },
      onLocalStateChange: (state: CalendarLocalState) => {
        this.saveLocalState(state);
        this.renderFooter();
        if (this.calendar) {
          this.calendar.refetchEvents();
        }
      },
      onRefresh: () => {
        this.settings = this.plugin.configManager.getCalendarSettings();
        this.externalSources.expireFeeds();
        if (this.calendar) {
          this.calendar.refetchEvents();
        }
      },
    };

    if (this.calendarFooter) {
      this.calendarFooter.render(callbacks);
    } else {
      this.calendarFooter = new CalendarFooter(this.footerEl, callbacks);
    }
  }

  private showTaskCreationTooltip(date: Date, isAllDay: boolean = true) {
    this.closeActiveTooltip();

    const availableDestinations =
      this.settings.newTaskFilePaths &&
      this.settings.newTaskFilePaths.length > 0
        ? this.settings.newTaskFilePaths
        : ['Tasks.md'];

    const { lastDestination } = this.localState();
    const defaultPath =
      lastDestination && availableDestinations.includes(lastDestination)
        ? lastDestination
        : availableDestinations[0];

    this.activeTooltipModal = new TaskTooltipModal(this.app, {
      configManager: this.plugin.configManager,
      taskText: '',
      cleanText: '',
      filePath: defaultPath,
      onOpenFile: () => {},
      startDate: date.toISOString(),
      endDate: undefined,
      tags: [],
      line: 0,
      isAllDay: isAllDay,
      status: ' ',
      isCreateMode: true,
      selectedDate: date,
      availableDestinations: availableDestinations,
      onCreateTask: (task, targetPath) =>
        this.handleTaskCreation(task, targetPath),
      onUpdateDates: () => {},
      onUpdateStatus: () => {},
      onHoverLink: this.onHoverLink,
      onUpdateText: () => Promise.resolve(undefined),
    });

    this.activeTooltipModal.open();
  }
}
