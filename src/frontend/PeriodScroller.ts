import { Calendar } from '@fullcalendar/core';
import { DateTime } from 'luxon';
import { type App, Scope } from 'obsidian';

/** The period that one row stands for, following the calendar's view. */
type Unit = 'month' | 'week' | 'threeDays' | 'day';

const BATCH: Record<Unit, number> = {
  month: 24,
  week: 26,
  threeDays: 30,
  day: 60,
};

/** Rows are added once the list is scrolled this close to one of its ends. */
const EDGE_PX = 120;

function unitOf(viewType: string): Unit {
  switch (viewType) {
    case 'dayGridMonth':
      return 'month';
    case 'timeGridThreeDay':
      return 'threeDays';
    case 'timeGridDay':
      return 'day';
    default:
      return 'week';
  }
}

function periodStart(origin: DateTime, unit: Unit, index: number): DateTime {
  switch (unit) {
    case 'month':
      return origin.plus({ months: index });
    case 'week':
      return origin.plus({ weeks: index });
    case 'threeDays':
      return origin.plus({ days: 3 * index });
    case 'day':
      return origin.plus({ days: index });
  }
}

/**
 * A list of the periods before and after the shown one, opened from the
 * calendar's title. Each row is a month, a week, three days, or a day, as the
 * view shows, under headers of the year or the month. Scrolling near an end
 * adds rows, and clicking a row goes to its period.
 */
export class PeriodScroller {
  private readonly unit: Unit;
  private readonly origin: DateTime;
  private lo: number;
  private hi: number;
  private el: HTMLElement | null = null;
  private listEl: HTMLElement | null = null;
  private readonly scope: Scope;

  /**
   * `parentScope` gets the keys that the scroller does not take, such as the
   * scope of the modal that holds the calendar.
   */
  constructor(
    private readonly app: App,
    private readonly calendar: Calendar,
    private readonly anchorEl: HTMLElement,
    parentScope: Scope = app.scope
  ) {
    this.unit = unitOf(calendar.view.type);
    this.origin = DateTime.fromJSDate(calendar.view.currentStart);
    this.lo = -BATCH[this.unit];
    this.hi = BATCH[this.unit];
    this.scope = new Scope(parentScope);
    this.scope.register([], 'Escape', () => {
      this.close();
      return false;
    });
  }

  get isOpen(): boolean {
    return this.el !== null;
  }

  open(): void {
    if (this.el) return;
    const doc = this.anchorEl.doc;
    this.el = doc.body.createDiv({ cls: 'tasks-calendar-period-scroller' });
    this.listEl = this.el.createDiv({ cls: 'period-scroller-list' });
    this.position();
    this.render();
    this.scrollToCurrent();

    this.listEl.addEventListener('scroll', this.onScroll);
    this.listEl.addEventListener('click', this.onClick);
    doc.addEventListener('pointerdown', this.onPointerDown, true);
    this.anchorEl.win.addEventListener('resize', this.close);
    this.app.keymap.pushScope(this.scope);
  }

  close = (): void => {
    if (!this.el) return;
    const doc = this.anchorEl.doc;
    this.app.keymap.popScope(this.scope);
    doc.removeEventListener('pointerdown', this.onPointerDown, true);
    this.anchorEl.win.removeEventListener('resize', this.close);
    this.el.remove();
    this.el = null;
    this.listEl = null;
  };

  private position(): void {
    if (!this.el) return;
    const win = this.anchorEl.win;
    const rect = this.anchorEl.getBoundingClientRect();
    const width = Math.min(240, win.innerWidth - 16);
    const left = Math.min(
      Math.max(rect.left + rect.width / 2 - width / 2, 8),
      win.innerWidth - width - 8
    );
    const top = rect.bottom + 6;
    this.el.setCssStyles({
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      maxHeight: `${Math.min(360, win.innerHeight - top - 16)}px`,
    });
  }

  private render(): void {
    const listEl = this.listEl;
    if (!listEl) return;
    const anchor = this.firstVisibleRow();

    listEl.empty();
    const today = DateTime.now().startOf('day');
    let lastGroup = '';
    for (let i = this.lo; i <= this.hi; i++) {
      const start = periodStart(this.origin, this.unit, i);
      const end = periodStart(this.origin, this.unit, i + 1);
      const group =
        this.unit === 'month'
          ? start.toFormat('yyyy')
          : start.toFormat('yyyy-MM');
      if (group !== lastGroup) {
        lastGroup = group;
        listEl.createDiv({
          cls: 'period-scroller-header',
          text: this.calendar.formatDate(
            start.toJSDate(),
            this.unit === 'month'
              ? { year: 'numeric' }
              : { year: 'numeric', month: 'long' }
          ),
        });
      }
      const row = listEl.createDiv({
        cls: 'period-scroller-row',
        text: this.label(start, end),
      });
      row.dataset.index = String(i);
      row.toggleClass('is-current', i === 0);
      row.toggleClass('is-today', start <= today && today < end);
    }

    if (anchor) {
      const row = this.rowAt(anchor.index);
      if (row) listEl.scrollTop = row.offsetTop - anchor.offset;
    }
  }

  private label(start: DateTime, end: DateTime): string {
    const date = start.toJSDate();
    switch (this.unit) {
      case 'month':
        return this.calendar.formatDate(date, { month: 'long' });
      case 'day':
        return this.calendar.formatDate(date, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        });
      default:
        return this.calendar.formatRange(
          date,
          end.minus({ days: 1 }).toJSDate(),
          { month: 'short', day: 'numeric', separator: ' – ' }
        );
    }
  }

  private rowAt(index: number): HTMLElement | null {
    return (
      this.listEl?.querySelector<HTMLElement>(
        `.period-scroller-row[data-index="${index}"]`
      ) ?? null
    );
  }

  private firstVisibleRow(): { index: number; offset: number } | null {
    const listEl = this.listEl;
    if (!listEl) return null;
    const rows = listEl.querySelectorAll<HTMLElement>('.period-scroller-row');
    for (const row of Array.from(rows)) {
      if (row.offsetTop + row.offsetHeight > listEl.scrollTop) {
        return {
          index: Number(row.dataset.index),
          offset: row.offsetTop - listEl.scrollTop,
        };
      }
    }
    return null;
  }

  private scrollToCurrent(): void {
    const listEl = this.listEl;
    const row = this.rowAt(0);
    if (!listEl || !row) return;
    listEl.scrollTop =
      row.offsetTop - (listEl.clientHeight - row.offsetHeight) / 2;
  }

  private onScroll = (): void => {
    const listEl = this.listEl;
    if (!listEl) return;
    if (listEl.scrollTop < EDGE_PX) {
      this.lo -= BATCH[this.unit];
      this.render();
    } else if (
      listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight <
      EDGE_PX
    ) {
      this.hi += BATCH[this.unit];
      this.render();
    }
  };

  private onClick = (evt: MouseEvent): void => {
    const row = (evt.target as HTMLElement).closest<HTMLElement>(
      '.period-scroller-row'
    );
    if (!row) return;
    const start = periodStart(
      this.origin,
      this.unit,
      Number(row.dataset.index)
    );
    this.calendar.gotoDate(start.toJSDate());
    this.close();
  };

  private onPointerDown = (evt: PointerEvent): void => {
    const target = evt.target as Node;
    // The title toggles the scroller itself.
    if (this.el?.contains(target) || this.anchorEl.contains(target)) return;
    this.close();
  };
}
