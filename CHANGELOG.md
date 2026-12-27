# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<!-- links start -->

[Unreleased]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.2.0...HEAD
[0.2.0]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.10...0.2.0
[0.1.10]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.9...0.1.10
[0.1.9]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.8...0.1.9
[0.1.8]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.7...0.1.8
[0.1.7]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.6...0.1.7
[0.1.6]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.5...0.1.6
[0.1.5]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.4...0.1.5
[0.1.4]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.3...0.1.4
[0.1.3]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.2...0.1.3
[0.1.2]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.1...0.1.2
[0.1.1]:
  https://github.com/aviatesk/obsidian-tasks-calendar/compare/0.1.0...0.1.1

<!-- links end -->

## [Unreleased]

### Added

- Checking a task in a note, in live preview or reading view, changes its status
  as the calendar does: a `completion` date is added, a recurring task gets its
  next instance, and unchecking a completed or cancelled task reopens it.
  Right-clicking the checkbox shows a menu with every status, editing the dates,
  showing the task's date in the calendar, and deleting the task. The new
  setting **Handle task checkboxes in notes**, on by default, turns this off.
- The same goes for the task lists of Dataview query views (`TASK` queries and
  `dv.taskList`).
- The command **Set status of current task** changes the status of the task on
  the line of the cursor in the same way.
- The command **Add task at cursor** asks for a task as a click on a date of the
  calendar does, with today as the date, and adds it to the note at the cursor.
- New tasks get a `created` date, whether created from the calendar or at the
  cursor. The new setting **Add created date to new tasks** turns this off.
- Tasks can be archived: the command **Archive current task**, the menu of a
  task's checkbox and the task's details in the calendar move a task with its
  body to the end of the section under the `# Archived` heading of its note,
  which is added if it is missing. A task that is still open is completed first,
  and the next instance of a recurring task stays where the task was. The task's
  details in the calendar ask for confirmation first. The new setting **Archive
  heading** changes the heading.
- The status of a note that is a task can be changed as the calendar changes it,
  with its `completion` or `cancelled` date and the next instance of a recurring
  note: from **Set status** in the menu of the note (the file explorer, its tab,
  or a base, several notes at once included), or from the command **Set status
  of current note**.
- The commands **Open calendar**, **Set status of current note** and **Set
  status of current task** have icons, which Obsidian shows on the mobile
  toolbars instead of a question mark.
- In the date picker, clicking the month's title opens the list of months, as
  the calendar's title does, to jump to another month.
- The date picker marks each day with dots for its incomplete, completed and
  other tasks of the active calendar, darker for more tasks, and shows the
  counts of the day last clicked below the calendar.
- The text of a task in its details shows as Markdown, as in the note. Its links
  open their note on a click and show a preview on a hover, while a click
  elsewhere on the text starts editing it as before.
- Links in the lines below the text of a task in its details also show a preview
  on a hover.
- Each file among the task creation destinations of a calendar can take new
  tasks at its top, right below the properties, instead of its bottom: select
  the arrow of the file in the calendar settings to switch.
- Creating a task selects the destination of the last task created on the
  device, instead of the first destination.
- External calendar sources can be folders. The events of all the ICS files in
  the folder are shown as one source, and the calendar follows files added to or
  removed from it.

### Changed

- On a phone, the source toggles in the footer stay in one row with the calendar
  selector and the buttons, and scroll sideways when they do not all fit,
  instead of moving to a row of their own.
- The date picker always shows six weeks with rows of the same height, so that
  it keeps its size from month to month. The weeks of the desktop picker are
  shorter, without the empty space below the day numbers.
- Selecting **Time** in the date picker for a task without a time starts from
  the current time, to the nearest 5 minutes, instead of from 00:00.
- The `completion`, `cancelled` and `deferred` dates of a task with a time
  include the time when the status was changed, such as
  `[completion:: 2026-12-21T14:35]`. All-day tasks keep the date alone.
- Past events of external calendar sources are shown at half their source's
  opacity, keeping their color, so that they recede as completed tasks do.
- Titles of external events on light colors, such as yellow, are black instead
  of white, where white would be hard to read.
- The calendar has no background of its own, but shows that of the pane it is
  in, so that a translucent window shows through it in the sidebars as through
  other views. Completed and cancelled tasks have a slightly stronger
  background, which stands out in the sidebars too.

### Fixed

- The footer follows changes made in the calendar settings: a new external
  source gets its toggle, and a changed color or calendar name shows at once.
- The completion of task properties, such as `[due:: …]`, works alongside other
  completion plugins such as
  [Various Complements](https://github.com/tadashi-aikawa/obsidian-various-complements-plugin).
  It opens as soon as `[` is typed, also with **Auto pair brackets** off, and
  leaves `[[` links and the rest of the line to the other completions.
- On touch screens, a tap on a day in the date picker's **Range** mode sets the
  start or end date, which took a long press.
- Links in the text of a task show as Obsidian shows them, such as `note` for
  `[[note]]` and `alias` for `[[note|alias]]`, in the calendar, the task's
  details and the date picker, instead of as their Markdown.
- Titles of tasks leave out tags in Japanese and other scripts, such as `#家計`,
  and nested tags, such as `#area/work`, which they showed. A `#` in a link,
  such as `[[note#heading]]`, no longer counts as a tag, so the title keeps it.
  The text of tasks with either can now be edited in the task's details.
- Titles of tasks show emphasis, strikethrough, highlights and code spans, such
  as `**bold**` and `==highlight==`, without their marks, and leave out comments
  (`%%…%%`), as Obsidian does.
- A task created in a file that does not end with a newline starts a line of its
  own, instead of joining the file's last line.
- In the list view with a dark theme, the headers of the days and the task under
  the pointer are readable. Their backgrounds follow the theme, instead of being
  light in every theme.
- After renaming or moving a note, its tasks open, and can be changed, from the
  calendar at once, instead of only after the note was edited.
- Tasks at midnight, such as `[due:: 2026-12-24T00:00]`, are tasks with a time.
  The calendar showed them as all-day tasks, and removed their time when they
  were moved or their dates were edited there.

## [0.2.0]

### Added

- The task tooltip shows the task's body (its indented lines) as Markdown, and
  events of tasks with a body are marked with an icon.
- External calendar sources can be ICS URLs, such as a Google Calendar's secret
  address. The URL is kept in Obsidian's secret storage, not in `data.json`, and
  fetched every 15 minutes and on **Refresh tasks**.
- Clicking an external event shows its date and time, location, and description.
- The footer has a colored toggle for the tasks and each external source, to
  hide or show their events.
- Clicking the title opens a scrollable list of months, weeks, or days,
  following the view, to jump to another period.

### Changed

- The minimum Obsidian version is now 1.11.4, for the secret storage.
- The calendar selector in the footer is only as wide as the calendar's name.
- The view menu button shows the current view instead of "Views".
- Event titles use only the first line of a task, not its body.
- Deleting a task also deletes its body. In a blockquote or callout, its line is
  removed instead of left empty.
- Completing a recurring task inserts the next occurrence after the body, with a
  copy of the body.
- The task text field no longer accepts line breaks, which detached the task
  from its properties and body. Enter saves the text.
- The calendar refreshes as soon as Dataview has indexed a change made from it,
  instead of three seconds later.
- Build and type checking use TypeScript 7.0.2; ESLint keeps TypeScript 6.0.

### Fixed

- Settings synced from another device, e.g. by Obsidian Sync, take effect in an
  open calendar instead of being overwritten by its next save. The view type
  stays per device.
- Editing the text of a multi-line task no longer fails with "Cannot safely
  update".
- Tasks in blockquotes and callouts can be updated instead of failing with
  "Invalid task format".
- External events read ICS properties with parameters, such as
  `SUMMARY;LANGUAGE=ja:…`.
- In the month view, a timed external event within one day has its source's
  color instead of the tasks'.
- Updating or deleting a task checks that its line still holds the task, so
  lines added or removed just before no longer make it change another line.
- Updating a task keeps the text after a tag or property, e.g. "at the store" in
  `- [ ] buy milk #errand at the store`, and the rest of the line as it was.
- Changing the date of a task with square brackets in its text, e.g. `[[Note]]`,
  updates its `due` property instead of adding a second one.
- After a file property task's title is edited, which renames its file, the
  tooltip follows the renamed file.
- With several calendars open, all of them refresh after vault changes, not only
  the last opened.
- Calendars listen to Dataview's `dataview:metadata-change` event instead of
  replacing its `index.onChange`, which could undo another plugin's replacement
  on unload. Bookmark changes no longer refetch.
- The calendar works when Dataview loads after Tasks Calendar or is enabled
  later, without restarting Obsidian.
- Notes with footnotes and no final newline no longer turn blank when scrolled
  in reading view or a page preview.

## [0.1.10]

### Fixed

- Calendar rendering misalignment after toggling the sidebar. The calendar now
  listens to the workspace `resize` event (in addition to `layout-change`) so
  that `updateSize()` is called when the sidebar is shown or hidden.

## [0.1.9]

### Fixed

- Task property autocomplete (`[due]`, `[start]`, etc.) now reliably triggers
  when typing `[` on a task line. Obsidian's built-in `[[` wikilink handler was
  intercepting the `[` keystroke and preventing the suggest popup from
  appearing. A CodeMirror input handler now bypasses this for task lines while
  preserving normal `[[` wikilink behavior elsewhere.

## [0.1.8]

### Added

- Task tooltip now shows the `created` date with elapsed days when the task has
  a `[created:: YYYY-MM-DD]` property

### Fixed

- Inline date picker for non-range properties (`created`, `completion`, etc.)
  now correctly edits only the clicked field instead of always modifying
  `start`/`due`

## [0.1.7]

### Fixed

- Today's date badge and selected date badge in the date picker wrapping
  two-digit numbers (10-31) onto two lines

## [0.1.6]

### Added

- External calendar source support: overlay events from local ICS files on the
  calendar. Configure per-calendar in the settings modal with file path, color,
  and opacity. Supports standard ICS `VEVENT` entries (all-day and timed events,
  UTC and timezone-aware datetimes). External events are read-only and visually
  distinguished by configurable color and opacity. The calendar auto-refreshes
  when a configured ICS file changes in the vault.

### Changed

- Migrated all custom-positioned tooltips and modals to native Obsidian `Modal`.
  This eliminates manual positioning logic, mobile overlay hacks, and fragile
  z-index management. Task tooltip, date-time picker, and status picker now use
  Obsidian's built-in modal infrastructure for consistent behavior across
  desktop and mobile.
- Addressed Obsidian plugin guideline compliance issues flagged by
  [`eslint-plugin-obsidian`](https://github.com/obsidianmd/eslint-plugin):
  eliminated `any` types, fixed floating promises, enforced sentence case in UI
  text, and replaced direct style manipulation with CSS classes.

### Fixed

- Removed dead CSS rules left over from the old tooltip/modal positioning
  system.

## [0.1.5]

### Changed

- Replaced native `confirm()` dialogs with Obsidian `Modal` for consistent UI
  and better mobile compatibility.
- Replaced hardcoded CSS colors on the delete button with Obsidian CSS variables
  for proper theme support.
- Restored original Dataview `onChange` handler on plugin unload to prevent
  leaked behavior across reloads.
- Marked `obsidian-dataview` as external in the build configuration to exclude
  unused bundled code, reducing `main.js` size by ~115KB.

## [0.1.4]

### Added

- Log level setting under **Settings → Advanced**. Defaults to Warning so only
  warnings and errors appear in the developer console.

### Changed

- Reserved `error` log level for unexpected logic errors. Race-condition
  scenarios (file not found, validation failures) now use `warn`. Added `warn`
  logs alongside Notice calls in early-return paths.

- Default `excludedStatuses` is now empty. New calendars show all tasks
  including completed and cancelled ones. Existing calendars are unaffected.

## [0.1.3]

### Added

- Recurring task support: add a `[recurrence:: <pattern>]` inline property or
  `recurrence` frontmatter field to a task, and completing it will automatically
  create the next occurrence with an updated due date. Supported patterns
  include `every day`, `every N days/weeks/months/years`, `every weekday`, and
  `every monday`..`every sunday`.

- Editor autocomplete for task properties: typing `[` on a task line suggests
  date property names and `recurrence`, with date properties pre-filled with
  today's date. Recurrence values also offer pattern suggestions.

- Click-to-edit date properties: clicking a date inline field (e.g.,
  `[due:: 2026-03-01]`) opens a date picker to update the value. Works in both
  live preview (via CodeMirror decoration) and reading view (via post
  processor), with or without Dataview decoration enabled.

### Changed

- Redesigned date-time picker modal: replaced the header and "All day" checkbox
  with a segmented control (All day / Time) and an independent Range toggle
  button below the calendar. Cancel and Done buttons are now side-by-side at the
  bottom. Modal width increased to 340px.

## [0.1.2]

### Added

- Built-in default styling for cancelled (`-`) and done (`x`/`X`) task statuses
  with strikethrough and muted colors
- Active view highlighting in the views dropdown
- Minified `main.js` output for smaller plugin size
- Added strikethrough style to cancelled events

### Changed

- Redesigned settings modal list items as compact chips
- Rewrote calendar settings modal with Obsidian native API

### Fixed

- Fixed null/empty `status` in frontmatter not showing the status section in
  task tooltip
- Fixed datetime picker calendar display on mobile
- Fixed initial calendar rendering misalignment
- Fixed popover positioning

## [0.1.1]

### Added

- Supports file property tasks (using frontmatter):
  ```yaml
  ---
  ---
  due: YYYY-MM-DD
  start: YYYY-MM-DD # Optional for multi-day tasks
  status: ' ' # optional, empty string means this task is "Incomplete"
  ---
  ```
  The file name becomes the task title, and the entire note becomes a task.
