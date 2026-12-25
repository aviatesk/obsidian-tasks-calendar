import { App, setIcon, setTooltip } from 'obsidian';
import {
  CalendarSettings,
  externalSourceLabel,
  externalSourceName,
} from '../TasksCalendarSettings';
import type { CalendarLocalState } from '../CalendarLocalState';
import { CalendarSettingsModal } from './CalendarSettingsModal';
import { ConfirmModal } from './ConfirmModal';

const MIN_TOGGLES_IN_ROW = 3;

export interface CalendarFooterCallbacks {
  app: App;
  getCalendarSettings: (calendarId: string) => CalendarSettings;
  getCalendarsList: () => { id: string; name: string }[];
  activeCalendarId: string;
  localState: CalendarLocalState;
  onCalendarChange: (calendarId: string) => void;
  onCalendarAdd: () => void;
  onCalendarDelete: (calendarId: string) => void;
  onSettingsChange: (settings: CalendarSettings) => void;
  onLocalStateChange: (state: CalendarLocalState) => void;
  onRefresh: () => void;
}

export class CalendarFooter {
  private containerEl: HTMLElement;
  private callbacks: CalendarFooterCallbacks;
  private resizeObserver: ResizeObserver;

  constructor(containerEl: HTMLElement, callbacks: CalendarFooterCallbacks) {
    this.containerEl = containerEl;
    this.callbacks = callbacks;
    // Deferred to the next frame: changing the footer's height inside the
    // observer's callback would make it report a loop.
    this.resizeObserver = new ResizeObserver(() => {
      window.requestAnimationFrame(() => this.updateLayout());
    });
    this.resizeObserver.observe(containerEl);
    this.render();
  }

  render(callbacks?: CalendarFooterCallbacks): void {
    if (callbacks) {
      this.callbacks = callbacks;
    }

    const { containerEl } = this;
    const scrollLeft = this.findToggles()?.scrollLeft ?? 0;
    containerEl.empty();

    const footerEl = containerEl.createDiv({ cls: 'calendar-footer' });
    const contentEl = footerEl.createDiv({ cls: 'calendar-footer-content' });

    this.buildSelector(contentEl);
    this.buildSourceToggles(contentEl);
    this.buildActions(contentEl);
    this.updateLayout();
    this.findToggles()?.scrollTo({ left: scrollLeft });
  }

  destroy(): void {
    this.resizeObserver.disconnect();
    this.containerEl.empty();
  }

  private findToggles(): HTMLElement | null {
    return this.containerEl.querySelector<HTMLElement>(
      '.calendar-source-toggles'
    );
  }

  /**
   * Keeps the selector, the source toggles and the actions in one row,
   * compacted if needed, as on a phone, where toggles that do not fit are
   * scrolled to. Gives the toggles a row of their own when the compact row has
   * no room for a few of them, as in a sidebar.
   */
  private updateLayout(): void {
    const contentEl = this.containerEl.querySelector<HTMLElement>(
      '.calendar-footer-content'
    );
    const togglesEl = this.findToggles();
    if (!contentEl || !togglesEl || contentEl.clientWidth === 0) return;

    contentEl.removeClass('is-compact', 'is-stacked');
    if (this.fitsInOneRow(contentEl, togglesEl)) return;
    contentEl.addClass('is-compact');
    if (this.fitsInOneRow(contentEl, togglesEl, MIN_TOGGLES_IN_ROW)) return;
    contentEl.removeClass('is-compact');
    contentEl.addClass('is-stacked');
  }

  private fitsInOneRow(
    contentEl: HTMLElement,
    togglesEl: HTMLElement,
    toggleCount = togglesEl.childElementCount
  ): boolean {
    const gap = (el: HTMLElement) =>
      parseFloat(getComputedStyle(el).columnGap) || 0;
    const widthOf = (els: HTMLElement[], gapWidth: number) =>
      els.reduce((sum, el) => sum + el.offsetWidth, 0) +
      gapWidth * Math.max(els.length - 1, 0);
    const toggles = Array.from(togglesEl.children).slice(
      0,
      toggleCount
    ) as HTMLElement[];
    const others = Array.from(contentEl.children).filter(
      el => el !== togglesEl
    ) as HTMLElement[];
    const rowWidth =
      widthOf(others, 0) +
      widthOf(toggles, gap(togglesEl)) +
      gap(contentEl) * others.length;
    return rowWidth <= contentEl.clientWidth;
  }

  private buildSelector(parentEl: HTMLElement): void {
    const selectorContainer = parentEl.createDiv({
      cls: 'calendar-selector-container',
    });

    const calendarIcon = selectorContainer.createSpan({
      cls: 'calendar-selector-icon',
    });
    setIcon(calendarIcon, 'calendar');

    const select = selectorContainer.createEl('select', {
      cls: 'calendar-selector',
      attr: { 'aria-label': 'Select calendar' },
    });
    select.value = this.callbacks.activeCalendarId;
    select.addEventListener('change', () => {
      this.callbacks.onCalendarChange(select.value);
    });

    for (const cal of this.callbacks.getCalendarsList()) {
      select.createEl('option', { value: cal.id, text: cal.name });
    }
    select.value = this.callbacks.activeCalendarId;

    const chevronIcon = selectorContainer.createSpan({
      cls: 'calendar-selector-chevron',
    });
    setIcon(chevronIcon, 'chevron-down');
  }

  /**
   * One colored toggle for the tasks and one for each external source, shown
   * only when there are external sources to tell apart from the tasks.
   */
  private buildSourceToggles(parentEl: HTMLElement): void {
    const settings = this.callbacks.getCalendarSettings(
      this.callbacks.activeCalendarId
    );
    if (settings.externalSources.length === 0) return;

    const state = this.callbacks.localState;
    const togglesEl = parentEl.createDiv({ cls: 'calendar-source-toggles' });
    this.createSourceToggle(togglesEl, {
      label: 'tasks',
      color: 'var(--interactive-accent)',
      hidden: state.tasksHidden,
      cls: 'is-tasks',
      toggled: () => ({ ...state, tasksHidden: !state.tasksHidden }),
    });
    for (const source of settings.externalSources) {
      const name = externalSourceName(source);
      const hidden = state.hiddenSources.includes(name);
      this.createSourceToggle(togglesEl, {
        label: externalSourceLabel(source),
        color: source.color,
        hidden,
        toggled: () => ({
          ...state,
          hiddenSources: hidden
            ? state.hiddenSources.filter(n => n !== name)
            : [...state.hiddenSources, name],
        }),
      });
    }
  }

  private createSourceToggle(
    parentEl: HTMLElement,
    opts: {
      label: string;
      color: string;
      hidden: boolean;
      cls?: string;
      toggled: () => CalendarLocalState;
    }
  ): void {
    const button = parentEl.createEl('button', {
      cls: ['calendar-source-toggle', ...(opts.cls ? [opts.cls] : [])],
      attr: { 'aria-pressed': String(!opts.hidden) },
    });
    button.toggleClass('is-hidden', opts.hidden);
    button.style.setProperty('--source-color', opts.color);
    button.createSpan({ cls: 'calendar-source-toggle-dot' });
    setTooltip(button, `${opts.hidden ? 'Show' : 'Hide'} ${opts.label}`, {
      placement: 'top',
    });
    button.addEventListener('click', () => {
      this.callbacks.onLocalStateChange(opts.toggled());
    });
  }

  private buildActions(parentEl: HTMLElement): void {
    const actionsEl = parentEl.createDiv({ cls: 'calendar-actions' });

    this.createActionButton(actionsEl, {
      cls: 'calendar-add-button',
      title: 'Add new calendar',
      icon: 'plus',
      onClick: () => this.callbacks.onCalendarAdd(),
    });

    this.createActionButton(actionsEl, {
      cls: 'calendar-settings-button',
      title: 'Settings',
      icon: 'settings',
      onClick: () => this.openSettingsModal(),
    });

    this.createActionButton(actionsEl, {
      cls: 'calendar-refresh-button',
      title: 'Refresh tasks',
      icon: 'refresh-cw',
      onClick: () => this.callbacks.onRefresh(),
    });

    const activeSettings = this.callbacks.getCalendarSettings(
      this.callbacks.activeCalendarId
    );
    if (activeSettings.id !== 'default') {
      this.createActionButton(actionsEl, {
        cls: 'calendar-delete-button',
        title: 'Delete calendar',
        icon: 'trash-2',
        onClick: () => {
          new ConfirmModal(
            this.callbacks.app,
            `Are you sure you want to delete '${activeSettings.name}'?`,
            () => this.callbacks.onCalendarDelete(activeSettings.id)
          ).open();
        },
      });
    }
  }

  private createActionButton(
    parentEl: HTMLElement,
    opts: { cls: string; title: string; icon: string; onClick: () => void }
  ): void {
    const button = parentEl.createEl('button', {
      cls: `calendar-action-button ${opts.cls}`,
    });
    setTooltip(button, opts.title, { placement: 'top' });
    setIcon(button, opts.icon);
    button.addEventListener('click', opts.onClick);
  }

  private openSettingsModal(): void {
    const activeSettings = this.callbacks.getCalendarSettings(
      this.callbacks.activeCalendarId
    );
    new CalendarSettingsModal(
      this.callbacks.app,
      activeSettings,
      this.callbacks.onSettingsChange,
      activeSettings.id !== 'default'
        ? () => this.callbacks.onCalendarDelete(activeSettings.id)
        : undefined
    ).open();
  }
}
