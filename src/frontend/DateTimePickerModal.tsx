import { type App, Modal, Platform, type Scope } from 'obsidian';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Calendar } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import { CalendarDays, Clock, X } from 'lucide-react';
import { FIRST_DAY } from '../TasksCalendarSettings';
import type { ConfigManager } from '../ConfigManager';
import { MINUTE_STEP, nearestTimeStep } from '../backend/date';
import {
  type DayTaskCountMap,
  TASK_CATEGORIES,
  collectDayTaskCounts,
  dayKey,
} from '../backend/day-stats';
import { PeriodScroller } from './PeriodScroller';
import { ReactRenderer } from './ReactRoot';

interface DateTimePickerModalProps {
  app: App;
  scope: Scope;
  configManager: ConfigManager;
  initialStartDate: Date;
  initialEndDate?: Date | null;
  isAllDay: boolean;
  onClose: () => void;
  onDone: (
    startDate: Date,
    endDate: Date | null,
    isAllDay: boolean,
    wasMultiDay: boolean
  ) => void;
}

export const DateTimePickerModal: React.FC<DateTimePickerModalProps> = ({
  app,
  scope,
  configManager,
  initialStartDate,
  initialEndDate,
  isAllDay: initialIsAllDay,
  onClose,
  onDone,
}) => {
  // Track whether this was initially a multi-day event
  const wasMultiDay = useRef<boolean>(!!initialEndDate);

  // State for current values
  const [startDate, setStartDate] = useState<Date>(new Date(initialStartDate));

  // For all-day events, the displayed end date is the inclusive end date
  // (one day before the exclusive end date stored in the task)
  const [endDate, setEndDate] = useState<Date | null>(() => {
    if (initialEndDate) {
      const endDate = new Date(initialEndDate);
      if (initialIsAllDay) endDate.setDate(endDate.getDate() - 1);
      return endDate;
    }
    return null;
  });

  const [dayTaskCounts] = useState<DayTaskCountMap | null>(() =>
    collectDayTaskCounts(app, configManager)
  );
  const [statsDate, setStatsDate] = useState<Date>(
    () => new Date(initialStartDate)
  );

  const [isAllDay, setIsAllDay] = useState<boolean>(initialIsAllDay);
  const [isRange, setIsRange] = useState<boolean>(!!initialEndDate);
  const awaitingEndDate = useRef<boolean>(false);
  const [hours, setHours] = useState<string>(
    initialStartDate.getHours().toString().padStart(2, '0')
  );
  const [minutes, setMinutes] = useState<string>(
    initialStartDate.getMinutes().toString().padStart(2, '0')
  );
  const [endHours, setEndHours] = useState<string>(
    initialEndDate
      ? initialEndDate.getHours().toString().padStart(2, '0')
      : hours
  );
  const [endMinutes, setEndMinutes] = useState<string>(
    initialEndDate
      ? initialEndDate.getMinutes().toString().padStart(2, '0')
      : minutes
  );
  const hasTime = useRef<boolean>(!initialIsAllDay);

  // Refs
  const calendarRef = useRef<HTMLDivElement>(null);
  const calendarInstance = useRef<Calendar | null>(null);
  const isRangeRef = useRef<boolean>(isRange);
  const startDateRef = useRef<Date>(startDate);
  const endDateRef = useRef<Date | null>(endDate);

  // For time input changes - using a shorter debounce
  const timeInputDebounceTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  // Input focus states
  const [hoursInputFocused, setHoursInputFocused] = useState(false);
  const [minutesInputFocused, setMinutesInputFocused] = useState(false);
  const [endHoursInputFocused, setEndHoursInputFocused] = useState(false);
  const [endMinutesInputFocused, setEndMinutesInputFocused] = useState(false);

  const isMobile = Platform.isMobile;

  // Create result dates from current state
  const createResultDates = useCallback(() => {
    const resultStartDate = new Date(startDate);

    if (!isAllDay) {
      const parsedHours = parseInt(hours, 10);
      const parsedMinutes = parseInt(minutes, 10);

      resultStartDate.setHours(isNaN(parsedHours) ? 0 : parsedHours);
      resultStartDate.setMinutes(isNaN(parsedMinutes) ? 0 : parsedMinutes);
    } else {
      resultStartDate.setHours(0);
      resultStartDate.setMinutes(0);
      resultStartDate.setSeconds(0);
      resultStartDate.setMilliseconds(0);
    }

    let resultEndDate: Date | null = null;

    // Use endDate if set, or fall back to startDate for same-day time ranges
    const effectiveEndDate =
      endDate ?? (isRange && !isAllDay ? startDate : null);

    if (effectiveEndDate) {
      // For all-day events, the end date needs to be adjusted:
      // - Display: Inclusive end date (last day of event)
      // - Storage: Exclusive end date (day after last day of event)
      if (isAllDay) {
        resultEndDate = new Date(effectiveEndDate);
        resultEndDate.setDate(resultEndDate.getDate() + 1);
        resultEndDate.setHours(0);
        resultEndDate.setMinutes(0);
        resultEndDate.setSeconds(0);
        resultEndDate.setMilliseconds(0);
      } else {
        resultEndDate = new Date(effectiveEndDate);
        const parsedHours = parseInt(endHours, 10);
        const parsedMinutes = parseInt(endMinutes, 10);
        resultEndDate.setHours(isNaN(parsedHours) ? 0 : parsedHours);
        resultEndDate.setMinutes(isNaN(parsedMinutes) ? 0 : parsedMinutes);
      }
    }

    return { startDate: resultStartDate, endDate: resultEndDate };
  }, [
    startDate,
    endDate,
    isAllDay,
    isRange,
    hours,
    minutes,
    endHours,
    endMinutes,
  ]);

  // Handlers for automatic updates while interacting
  const handleDataChange = useCallback(() => {
    // Cancel any pending time input debounce
    if (timeInputDebounceTimerRef.current) {
      clearTimeout(timeInputDebounceTimerRef.current);
      timeInputDebounceTimerRef.current = null;
    }
  }, []);

  // Handle date changes
  const handleDateChange = useCallback(
    (newStartDate: Date, newEndDate: Date | null) => {
      setStartDate(newStartDate);
      setEndDate(newEndDate);
      handleDataChange();
    },
    [handleDataChange]
  );

  // Handle all-day toggle. A task without a time starts from the current one.
  const handleAllDayToggle = useCallback(
    (newIsAllDay: boolean) => {
      if (!newIsAllDay && !hasTime.current) {
        const { hour, minute } = nearestTimeStep(new Date());
        const paddedHour = hour.toString().padStart(2, '0');
        const paddedMinute = minute.toString().padStart(2, '0');
        setHours(paddedHour);
        setMinutes(paddedMinute);
        setEndHours(paddedHour);
        setEndMinutes(paddedMinute);
        hasTime.current = true;
      }
      setIsAllDay(newIsAllDay);
      handleDataChange();
    },
    [handleDataChange]
  );

  // Handle range toggle
  const handleRangeToggle = useCallback(() => {
    const newIsRange = !isRange;
    setIsRange(newIsRange);
    if (newIsRange) {
      if (!endDate) {
        awaitingEndDate.current = true;
      }
    } else {
      setEndDate(null);
      awaitingEndDate.current = false;
    }
    handleDataChange();
  }, [isRange, endDate, handleDataChange]);

  // Handle time input changes with a short debounce
  const handleTimeInputChange = useCallback(
    (
      newValue: string,
      setter: React.Dispatch<React.SetStateAction<string>>
    ) => {
      setter(newValue);

      // Use a short debounce for time inputs to avoid excessive updates while typing
      if (timeInputDebounceTimerRef.current) {
        clearTimeout(timeInputDebounceTimerRef.current);
      }

      timeInputDebounceTimerRef.current = setTimeout(() => {
        timeInputDebounceTimerRef.current = null;
      }, 300); // Short debounce time
    },
    []
  );

  // Handle clearing the end date
  const handleClearEndDate = useCallback(() => {
    setEndDate(null);
    if (isRange) {
      awaitingEndDate.current = true;
    }
    handleDataChange();
  }, [isRange, handleDataChange]);

  // Cancel button handler - close the picker without saving
  const handleCancel = useCallback(() => {
    if (timeInputDebounceTimerRef.current) {
      clearTimeout(timeInputDebounceTimerRef.current);
      timeInputDebounceTimerRef.current = null;
    }
    onClose();
  }, [onClose]);

  // Keep refs in sync with state for calendar callbacks
  useEffect(() => {
    isRangeRef.current = isRange;
  }, [isRange]);
  useEffect(() => {
    startDateRef.current = startDate;
  }, [startDate]);
  useEffect(() => {
    endDateRef.current = endDate;
  }, [endDate]);

  // Clean up pending timeouts on unmount
  useEffect(() => {
    return () => {
      if (timeInputDebounceTimerRef.current) {
        clearTimeout(timeInputDebounceTimerRef.current);
      }
    };
  }, []);

  // Function to highlight the selected date range. Reads from refs so the
  // callback identity stays stable and can be safely captured by the calendar
  // initialization effect, which only runs on mount.
  const updateSelectedDateHighlight = useCallback(() => {
    if (!calendarRef.current) return;

    const currentStartDate = startDateRef.current;
    const currentEndDate = endDateRef.current;

    // Remove existing selections
    const selectedCells = calendarRef.current.querySelectorAll(
      '.fc-day-selected, .fc-day-selected-start, .fc-day-selected-end, .fc-day-in-range'
    );
    selectedCells.forEach(el => {
      el.classList.remove('fc-day-selected');
      el.classList.remove('fc-day-selected-start');
      el.classList.remove('fc-day-selected-end');
      el.classList.remove('fc-day-in-range');
    });

    const formatDateForSelector = (date: Date) => {
      const pad = (n: number) => n.toString().padStart(2, '0');
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    };

    const startDateStr = formatDateForSelector(currentStartDate);
    const startCell = calendarRef.current.querySelector(
      `[data-date="${startDateStr}"]`
    );
    if (startCell) {
      startCell.classList.add('fc-day-selected-start');
      startCell.classList.add('fc-day-selected');
    }

    if (currentEndDate) {
      const endDateStr = formatDateForSelector(currentEndDate);
      const endCell = calendarRef.current.querySelector(
        `[data-date="${endDateStr}"]`
      );
      if (endCell) {
        endCell.classList.add('fc-day-selected-end');
        endCell.classList.add('fc-day-selected');
      }

      if (currentStartDate < currentEndDate) {
        const start = new Date(currentStartDate);
        start.setDate(start.getDate() + 1);

        const end = new Date(currentEndDate);

        for (let d = new Date(start); d < end; d.setDate(d.getDate() + 1)) {
          const dateStr = formatDateForSelector(d);
          const dayCell = calendarRef.current.querySelector(
            `[data-date="${dateStr}"]`
          );
          if (dayCell) {
            dayCell.classList.add('fc-day-in-range');
          }
        }
      }
    }
  }, []);

  const renderDayStats = useCallback(() => {
    if (!calendarRef.current || !dayTaskCounts) return;
    const cells = calendarRef.current.querySelectorAll<HTMLElement>(
      '.fc-daygrid-day[data-date]'
    );
    cells.forEach(cell => {
      cell.querySelector('.date-time-picker-day-stats')?.remove();
      const counts = dayTaskCounts.get(cell.dataset.date ?? '');
      const frame = cell.querySelector<HTMLElement>('.fc-daygrid-day-frame');
      if (!counts || !frame) return;
      const statsEl = frame.createDiv({ cls: 'date-time-picker-day-stats' });
      for (const category of TASK_CATEGORIES) {
        const count = counts[category];
        if (!count) continue;
        statsEl.createSpan({
          cls: `date-time-picker-day-stat is-${category}`,
          attr: { 'data-level': String(Math.min(count, 3)) },
        });
      }
    });
  }, [dayTaskCounts]);

  // Initialize calendar
  useEffect(() => {
    if (calendarRef.current) {
      const calendar = new Calendar(calendarRef.current, {
        plugins: [dayGridPlugin, interactionPlugin],
        initialView: 'dayGridMonth',
        initialDate: startDate,
        headerToolbar: {
          left: 'prev,next',
          center: 'title',
          right: 'selectedDateButton,todayButton',
        },
        customButtons: {
          todayButton: {
            text: '📅',
            hint: 'Go to today',
            click: () => {
              calendar.today();
              updateSelectedDateHighlight();
            },
          },
          selectedDateButton: {
            text: '📌',
            hint: 'Go to selected date',
            click: () => {
              calendar.gotoDate(startDateRef.current);
              updateSelectedDateHighlight();
            },
          },
        },
        height: 'auto',
        contentHeight: 'auto',
        selectable: true,
        selectMirror: true,
        unselectAuto: false,
        events: [],
        navLinks: false,
        firstDay: FIRST_DAY,
        dayCellDidMount: info => {
          const cellDate = info.date;

          // Check if this date is the start date
          const isStart =
            cellDate.getFullYear() === startDate.getFullYear() &&
            cellDate.getMonth() === startDate.getMonth() &&
            cellDate.getDate() === startDate.getDate();

          // Check if this date is the end date (which is already the inclusive end date in this component)
          const isEnd =
            endDate &&
            cellDate.getFullYear() === endDate.getFullYear() &&
            cellDate.getMonth() === endDate.getMonth() &&
            cellDate.getDate() === endDate.getDate();

          // Check if this date is between start and end
          let isBetween = false;
          if (endDate && startDate < endDate) {
            const cellTime = cellDate.getTime();
            const startTime = startDate.getTime();
            const endTime = endDate.getTime();
            // Check if the current cell date is between start and end (inclusive)
            isBetween = cellTime > startTime && cellTime < endTime;
          }

          if (isStart) {
            info.el.classList.add('fc-day-selected-start');
            info.el.classList.add('fc-day-selected');
          } else if (isEnd) {
            info.el.classList.add('fc-day-selected-end');
            info.el.classList.add('fc-day-selected');
          } else if (isBetween) {
            info.el.classList.add('fc-day-in-range');
          }
        },
        // Clicks and taps on a day come here. On touch screens a tap starts
        // no selection, which takes a long press there.
        dateClick: info => {
          const clickedDate = new Date(info.date);
          clickedDate.setHours(startDate.getHours());
          clickedDate.setMinutes(startDate.getMinutes());

          if (!isRangeRef.current) {
            handleDateChange(clickedDate, null);
          } else if (awaitingEndDate.current) {
            // Set as end date, auto-swap if before start
            let finalStart = startDateRef.current;
            let finalEnd = clickedDate;
            if (clickedDate < finalStart) {
              finalEnd = finalStart;
              finalStart = clickedDate;
            }
            awaitingEndDate.current = false;
            handleDateChange(finalStart, finalEnd);
          } else {
            // New start, clear end, await end again
            awaitingEndDate.current = true;
            handleDateChange(clickedDate, null);
          }

          setStatsDate(new Date(info.date));
          updateSelectedDateHighlight();
        },
        // Selections over several days come from dragging; a single day
        // is left to `dateClick`.
        select: info => {
          calendar.unselect();

          // For FullCalendar, the end date is exclusive but we want to display inclusive dates
          const inclusiveEnd = new Date(info.end);
          inclusiveEnd.setDate(inclusiveEnd.getDate() - 1);
          if (info.start.toDateString() === inclusiveEnd.toDateString()) return;

          const newStartDate = new Date(info.start);
          newStartDate.setHours(startDate.getHours());
          newStartDate.setMinutes(startDate.getMinutes());

          if (isRangeRef.current) {
            awaitingEndDate.current = false;
            handleDateChange(newStartDate, inclusiveEnd);
          } else {
            // Non-range modes: set as start only
            handleDateChange(newStartDate, null);
          }

          setStatsDate(new Date(info.start));
          updateSelectedDateHighlight();
        },
        datesSet: () => {
          // Update highlighting when the view changes (e.g., month changes)
          setTimeout(() => {
            calendar.updateSize();
            updateSelectedDateHighlight();
            renderDayStats();
          }, 0);
        },
        dayHeaderFormat: { weekday: 'narrow' },
      });

      calendar.render();
      calendarInstance.current = calendar;

      let periodScroller: PeriodScroller | null = null;
      const calendarEl = calendarRef.current;
      const onTitleClick = (evt: MouseEvent) => {
        const title = (evt.target as HTMLElement).closest<HTMLElement>(
          '.fc-toolbar-title'
        );
        if (!title) return;
        if (periodScroller?.isOpen) {
          periodScroller.close();
          return;
        }
        periodScroller = new PeriodScroller(app, calendar, title, scope);
        periodScroller.open();
      };
      calendarEl.addEventListener('click', onTitleClick);

      // Recalculate size and apply highlighting after render
      setTimeout(() => {
        calendar.updateSize();
        updateSelectedDateHighlight();
        renderDayStats();
      }, 0);

      return () => {
        calendarEl.removeEventListener('click', onTitleClick);
        periodScroller?.close();
        calendar.destroy();
      };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally run only on mount
  }, []);

  // Update highlight when dates change
  useEffect(() => {
    if (calendarInstance.current) {
      // Schedule an update after the calendar has been fully rendered
      setTimeout(() => {
        updateSelectedDateHighlight();
      }, 50);
    }
  }, [startDate, endDate, updateSelectedDateHighlight]);

  // Create specific handlers inline
  const handleHoursChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const maxValue = 23;

      if (value === '') {
        handleTimeInputChange('', setHours);
        return;
      }

      const numericValue = value.replace(/[^0-9]/g, '');
      const numValue = parseInt(numericValue, 10);

      if (isNaN(numValue)) return;

      if (hoursInputFocused) {
        if (numValue <= maxValue) {
          handleTimeInputChange(numericValue, setHours);
        }
      } else {
        if (numValue >= 0 && numValue <= maxValue) {
          handleTimeInputChange(numValue.toString().padStart(2, '0'), setHours);
        }
      }
    },
    [hoursInputFocused, handleTimeInputChange]
  );

  const handleMinutesChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const maxValue = 59;

      if (value === '') {
        handleTimeInputChange('', setMinutes);
        return;
      }

      const numericValue = value.replace(/[^0-9]/g, '');
      const numValue = parseInt(numericValue, 10);

      if (isNaN(numValue)) return;

      if (minutesInputFocused) {
        if (numValue <= maxValue) {
          handleTimeInputChange(numericValue, setMinutes);
        }
      } else {
        if (numValue >= 0 && numValue <= maxValue) {
          handleTimeInputChange(
            numValue.toString().padStart(2, '0'),
            setMinutes
          );
        }
      }
    },
    [minutesInputFocused, handleTimeInputChange]
  );

  const handleEndHoursChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const maxValue = 23;

      if (value === '') {
        handleTimeInputChange('', setEndHours);
        return;
      }

      const numericValue = value.replace(/[^0-9]/g, '');
      const numValue = parseInt(numericValue, 10);

      if (isNaN(numValue)) return;

      if (endHoursInputFocused) {
        if (numValue <= maxValue) {
          handleTimeInputChange(numericValue, setEndHours);
        }
      } else {
        if (numValue >= 0 && numValue <= maxValue) {
          handleTimeInputChange(
            numValue.toString().padStart(2, '0'),
            setEndHours
          );
        }
      }
    },
    [endHoursInputFocused, handleTimeInputChange]
  );

  const handleEndMinutesChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      const maxValue = 59;

      if (value === '') {
        handleTimeInputChange('', setEndMinutes);
        return;
      }

      const numericValue = value.replace(/[^0-9]/g, '');
      const numValue = parseInt(numericValue, 10);

      if (isNaN(numValue)) return;

      if (endMinutesInputFocused) {
        if (numValue <= maxValue) {
          handleTimeInputChange(numericValue, setEndMinutes);
        }
      } else {
        if (numValue >= 0 && numValue <= maxValue) {
          handleTimeInputChange(
            numValue.toString().padStart(2, '0'),
            setEndMinutes
          );
        }
      }
    },
    [endMinutesInputFocused, handleTimeInputChange]
  );

  // Focus and blur handlers
  const handleHoursFocus = useCallback(() => {
    setHoursInputFocused(true);
    if (hours.startsWith('0') && hours !== '0') {
      setHours(hours.replace(/^0+/, ''));
    }
  }, [hours]);

  const handleHoursBlur = useCallback(() => {
    setHoursInputFocused(false);
    if (hours !== '') {
      const numValue = parseInt(hours, 10);
      if (!isNaN(numValue) && numValue >= 0 && numValue <= 23) {
        const paddedValue = numValue.toString().padStart(2, '0');
        setHours(paddedValue);
        handleDataChange();
      }
    }
  }, [hours, handleDataChange]);

  const handleMinutesFocus = useCallback(() => {
    setMinutesInputFocused(true);
    if (minutes.startsWith('0') && minutes !== '0') {
      setMinutes(minutes.replace(/^0+/, ''));
    }
  }, [minutes]);

  const handleMinutesBlur = useCallback(() => {
    setMinutesInputFocused(false);
    if (minutes !== '') {
      const numValue = parseInt(minutes, 10);
      if (!isNaN(numValue) && numValue >= 0 && numValue <= 59) {
        const paddedValue = numValue.toString().padStart(2, '0');
        setMinutes(paddedValue);
        handleDataChange();
      }
    }
  }, [minutes, handleDataChange]);

  const handleEndHoursFocus = useCallback(() => {
    setEndHoursInputFocused(true);
    if (endHours.startsWith('0') && endHours !== '0') {
      setEndHours(endHours.replace(/^0+/, ''));
    }
  }, [endHours]);

  const handleEndHoursBlur = useCallback(() => {
    setEndHoursInputFocused(false);
    if (endHours !== '') {
      const numValue = parseInt(endHours, 10);
      if (!isNaN(numValue) && numValue >= 0 && numValue <= 23) {
        const paddedValue = numValue.toString().padStart(2, '0');
        setEndHours(paddedValue);
        handleDataChange();
      }
    }
  }, [endHours, handleDataChange]);

  const handleEndMinutesFocus = useCallback(() => {
    setEndMinutesInputFocused(true);
    if (endMinutes.startsWith('0') && endMinutes !== '0') {
      setEndMinutes(endMinutes.replace(/^0+/, ''));
    }
  }, [endMinutes]);

  const handleEndMinutesBlur = useCallback(() => {
    setEndMinutesInputFocused(false);
    if (endMinutes !== '') {
      const numValue = parseInt(endMinutes, 10);
      if (!isNaN(numValue) && numValue >= 0 && numValue <= 59) {
        const paddedValue = numValue.toString().padStart(2, '0');
        setEndMinutes(paddedValue);
        handleDataChange();
      }
    }
  }, [endMinutes, handleDataChange]);

  // Handle select changes for mobile (immediate update)
  const handleSelectChange = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    setter(value);

    // Update immediately
    setTimeout(() => {
      handleDataChange();
    }, 0);
  };

  // Handle select changes for end time on mobile
  const handleEndSelectChange = (
    value: string,
    setter: React.Dispatch<React.SetStateAction<string>>
  ) => {
    setter(value);

    // Update immediately
    setTimeout(() => {
      handleDataChange();
    }, 0);
  };

  // Done button handler - save changes and close the picker
  const handleDone = useCallback(() => {
    if (timeInputDebounceTimerRef.current) {
      clearTimeout(timeInputDebounceTimerRef.current);
      timeInputDebounceTimerRef.current = null;
    }

    const { startDate: resultStartDate, endDate: resultEndDate } =
      createResultDates();

    const isNowMultiDay = !!resultEndDate;
    const needsMultiDayConversion = wasMultiDay.current && !isNowMultiDay;

    onDone(resultStartDate, resultEndDate, isAllDay, needsMultiDayConversion);
  }, [createResultDates, isAllDay, onDone]);

  const renderTimeFields = (which: 'start' | 'end') => {
    const isEnd = which === 'end';

    if (isMobile) {
      return (
        <div className="date-time-picker-time-fields">
          <div className="time-input-with-controls">
            <select
              className="date-time-picker-time-select"
              value={isEnd ? endHours : hours}
              onChange={e =>
                isEnd
                  ? handleEndSelectChange(e.target.value, setEndHours)
                  : handleSelectChange(e.target.value, setHours)
              }
            >
              {Array.from({ length: 24 }, (_, i) =>
                i.toString().padStart(2, '0')
              ).map(val => (
                <option key={val} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </div>
          <span className="date-time-picker-time-separator">:</span>
          <div className="time-input-with-controls">
            <select
              className="date-time-picker-time-select"
              value={isEnd ? endMinutes : minutes}
              onChange={e =>
                isEnd
                  ? handleEndSelectChange(e.target.value, setEndMinutes)
                  : handleSelectChange(e.target.value, setMinutes)
              }
            >
              {Array.from({ length: 60 / MINUTE_STEP }, (_, i) =>
                (i * MINUTE_STEP).toString().padStart(2, '0')
              ).map(val => (
                <option key={val} value={val}>
                  {val}
                </option>
              ))}
            </select>
          </div>
        </div>
      );
    }

    return (
      <div className="date-time-picker-time-fields">
        <div className="time-input-with-controls">
          <input
            type="text"
            inputMode="numeric"
            className="date-time-picker-time-input"
            value={isEnd ? endHours : hours}
            onChange={isEnd ? handleEndHoursChange : handleHoursChange}
            onFocus={isEnd ? handleEndHoursFocus : handleHoursFocus}
            onBlur={isEnd ? handleEndHoursBlur : handleHoursBlur}
            maxLength={2}
            placeholder="00"
          />
        </div>
        <span className="date-time-picker-time-separator">:</span>
        <div className="time-input-with-controls">
          <input
            type="text"
            inputMode="numeric"
            className="date-time-picker-time-input"
            value={isEnd ? endMinutes : minutes}
            onChange={isEnd ? handleEndMinutesChange : handleMinutesChange}
            onFocus={isEnd ? handleEndMinutesFocus : handleMinutesFocus}
            onBlur={isEnd ? handleEndMinutesBlur : handleMinutesBlur}
            maxLength={2}
            placeholder="00"
          />
        </div>
      </div>
    );
  };

  const renderDaySummary = () => {
    if (!dayTaskCounts) return null;
    const counts = dayTaskCounts.get(dayKey(statsDate));
    const items = TASK_CATEGORIES.filter(category => counts?.[category]);
    return (
      <div className="date-time-picker-day-summary">
        <span className="date-time-picker-day-summary-date">
          {statsDate.toLocaleDateString(undefined, {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          })}
        </span>
        {items.length === 0 ? (
          <span className="date-time-picker-day-summary-item">No tasks</span>
        ) : (
          items.map(category => (
            <span key={category} className="date-time-picker-day-summary-item">
              <span className={`date-time-picker-day-stat is-${category}`} />
              {counts?.[category]} {category}
            </span>
          ))
        )}
      </div>
    );
  };

  // The row of dates stays while the end date is being picked, showing the
  // start date in its place, so that the layout does not move. The times
  // sit below the dates they belong to, and stay hidden in the grid for all-day
  // ranges so that the dates keep their places.
  const renderRange = () => (
    <div className={`date-time-picker-range${isAllDay ? ' is-all-day' : ''}`}>
      <CalendarDays size={18} className="date-time-picker-date-icon" />
      <span className="date-time-picker-range-date">
        {startDate.toLocaleDateString()}
      </span>
      <span className="date-time-picker-range-separator">–</span>
      <span
        className={`date-time-picker-range-date${endDate ? '' : ' is-placeholder'}`}
      >
        {(endDate ?? startDate).toLocaleDateString()}
      </span>
      <button
        className="clickable-icon date-range-clear"
        onClick={handleClearEndDate}
        disabled={!endDate}
        aria-label="Clear end date"
      >
        <X size={16} />
      </button>
      <div className="date-time-picker-range-times">
        <Clock size={18} className="date-time-picker-time-icon" />
        {renderTimeFields('start')}
        <span className="date-time-picker-range-separator">–</span>
        {renderTimeFields('end')}
      </div>
    </div>
  );

  const renderControls = () => (
    <div className="date-time-picker-controls">
      {renderDaySummary()}
      <div className="date-time-picker-control-row">
        <div className="date-time-picker-segment">
          <button
            className={`date-time-picker-segment-button${isAllDay ? ' active' : ''}`}
            onClick={() => handleAllDayToggle(true)}
          >
            All day
          </button>
          <button
            className={`date-time-picker-segment-button${!isAllDay ? ' active' : ''}`}
            onClick={() => handleAllDayToggle(false)}
          >
            Time
          </button>
        </div>
        <button
          className={`date-time-picker-range-toggle${isRange ? ' active' : ''}`}
          onClick={handleRangeToggle}
        >
          Range
        </button>
      </div>

      {isRange
        ? renderRange()
        : !isAllDay && (
            <div className="date-time-picker-time">
              <Clock size={18} className="date-time-picker-time-icon" />
              {renderTimeFields('start')}
            </div>
          )}

      <div className="date-time-picker-actions">
        <button
          className="date-time-picker-cancel-button"
          onClick={handleCancel}
        >
          Cancel
        </button>
        <button className="date-time-picker-done-button" onClick={handleDone}>
          Done
        </button>
      </div>
    </div>
  );

  return (
    <div className="date-time-picker-modal">
      <div className="date-time-picker-calendar-container">
        <div className="date-time-picker-calendar" ref={calendarRef}></div>
      </div>
      {renderControls()}
    </div>
  );
};

interface DateTimePickerNativeModalProps {
  configManager: ConfigManager;
  title?: string;
  initialStartDate: Date;
  initialEndDate?: Date | null;
  isAllDay: boolean;
  onDone: (
    startDate: Date,
    endDate: Date | null,
    isAllDay: boolean,
    wasMultiDay: boolean
  ) => void;
}

export class DateTimePickerNativeModal extends Modal {
  private renderer: ReactRenderer | null = null;
  private readonly props: DateTimePickerNativeModalProps;

  constructor(app: App, props: DateTimePickerNativeModalProps) {
    super(app);
    this.props = props;
    this.modalEl.addClass('tasks-calendar-datetime-picker-modal');
    if (props.title) this.setTitle(props.title);
  }

  onOpen(): void {
    this.renderer = new ReactRenderer(this.contentEl);
    this.renderer.render(
      React.createElement(DateTimePickerModal, {
        app: this.app,
        scope: this.scope,
        configManager: this.props.configManager,
        initialStartDate: this.props.initialStartDate,
        initialEndDate: this.props.initialEndDate,
        isAllDay: this.props.isAllDay,
        onClose: () => this.close(),
        onDone: (
          startDate: Date,
          endDate: Date | null,
          isAllDay: boolean,
          wasMultiDay: boolean
        ) => {
          this.props.onDone(startDate, endDate, isAllDay, wasMultiDay);
          this.close();
        },
      })
    );
  }

  onClose(): void {
    this.renderer?.unmount();
    this.renderer = null;
    this.contentEl.empty();
  }
}
