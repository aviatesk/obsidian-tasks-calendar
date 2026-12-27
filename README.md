# Tasks Calendar

Tasks Calendar is an [Obsidian.md](https://obsidian.md/) plugin that leverages
[FullCalendar](https://fullcalendar.io/) to visualize tasks on an interactive
calendar. By integrating with the
[Dataview](https://blacksmithgu.github.io/obsidian-dataview/) plugin, it
automatically gathers tasks from your notes and presents them in a flexible,
easy-to-manage interface.

## Supported task formats

- Tasks with a due date:
  ```
  - [ ] Task description [due:: YYYY-MM-DD]
  ```
- Multi-day tasks:
  ```
  - [ ] Task description [start:: YYYY-MM-DD] [due:: YYYY-MM-DD]
  ```
- Tasks with a specific time:
  ```
  - [ ] Task description [due:: YYYY-MM-DDTHH:mm]
  ```
- Recurring tasks:
  ```
  - [ ] Weekly review [due:: 2026-03-01] [recurrence:: every week]
  ```
- Tasks with a body:
  ```
  - [ ] Task description [due:: YYYY-MM-DD]
    Additional notes about the task
    - Nested list items work too
  ```
  The first line becomes the event title. The indented lines are shown as
  Markdown in the task tooltip.
- File property tasks (using frontmatter):
  ```yaml
  ---
  due: YYYY-MM-DD
  start: YYYY-MM-DD # optional, for multi-day tasks
  status: ' ' # optional, empty means "Incomplete"
  recurrence: every week # optional
  ---
  ```
  The file name becomes the task title, and the entire note becomes a task.

That's it. You are free to write your tasks wherever you want.

## Features

- **Dynamic task aggregation**: Scans your vault for tasks regardless of
  location.
  - Customizable Dataview queries to filter target files
  - Filter tasks by status or tags
  - Supports multi-day tasks and events with specific times

- **Interactive calendar interface**: Offers multiple views: Month, Week, 3
  Days, Day, and List.
  - Drag & drop to update task dates
  - Intuitive tooltips and popovers for quick task edits

- **Editor helpers**: Assists writing and editing task properties directly in
  your notes.
  - Autocomplete for property names and recurrence patterns when typing `[` on a
    task line
  - Click any date inline field to open a date picker (works in both live
    preview and reading view)
  - Check a task in a note to complete it as the calendar does, and right-click
    its checkbox for the other actions of the calendar

- **External calendar sources**: Overlay events from local ICS files, or folders
  of them, onto the calendar. Configure path, color, and opacity per source.
  Events auto-refresh when the ICS files change in the vault.

- **Customization options**: Configure calendar settings such as view type,
  first day of the week, and date properties. Manage multiple calendars with
  individual settings.

## Preview

### Calendar views

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="./images/month-view.png" width="300" style="height:auto;" /><br>
        <strong>Month View</strong><br>
        <small>Overview of all tasks for the month</small>
      </td>
      <td align="center">
        <img src="./images/3days-view.png" width="300" style="height:auto;" /><br>
        <strong>3 Days View</strong><br>
        <small>Focused view of upcoming days</small>
      </td>
    </tr>
  </table>
</div>

### Task management

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="./images/eventpopover.png" width="300" style="height:auto;" /><br>
        <strong>Task Popover</strong><br>
        <small>Quickly edit task details</small>
      </td>
      <td align="center">
        <img src="./images/eventclicktooltip.png" width="300" style="height:auto;" /><br>
        <strong>Task Tooltip</strong><br>
        <small>View task information at a glance</small>
      </td>
    </tr>
    <tr>
      <td align="center">
        <img src="./images/statuspicker.png" width="300" style="height:auto;" /><br>
        <strong>Status Picker</strong><br>
        <small>Update task status effortlessly</small>
      </td>
      <td align="center">
        <img src="./images/datetimepicker.png" width="300" style="height:auto;" /><br>
        <strong>Date Time Picker</strong><br>
        <small>Set precise task schedules</small>
      </td>
    </tr>
  </table>
</div>

## Requirements

- [Obsidian](https://obsidian.md/) v1.8.0+
- [Dataview](https://blacksmithgu.github.io/obsidian-dataview/) plugin installed
  and enabled

## Installation

### 1. Install the plugin

You can install Tasks Calendar either via

- **BRAT:**
  1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from the
     community plugins
  2. Open BRAT settings and select **Add Beta plugin**
  3. Enter `https://github.com/aviatesk/obsidian-tasks-calendar` and click **Add
     Plugin**

- **Manual installation** (requires Node.js 18+):
  ```bash
  git clone https://github.com/aviatesk/obsidian-tasks-calendar.git
  cd obsidian-tasks-calendar
  npm install
  npm run build
  cp main.js manifest.json styles.css /path/to/your/vault/.obsidian/plugins/tasks-calendar/
  ```

### 2. Enable the plugin

1. Open Obsidian and go to **Settings → Community plugins**
2. Enable **Tasks Calendar** from your installed plugins list

## Usage

- **Opening the calendar** Use the ribbon icon or the `Open Tasks Calendar`
  command. The calendar view opens automatically on startup after a brief delay.

- **Moving to another period** Click the title, such as "December 2026", to open
  a list of the months, weeks, or days around the one shown, following the view.
  Scroll it and click a row to go there.

- **Writing tasks** Add a Dataview inline field `[due:: YYYY-MM-DD]` to any
  checklist item to make it appear on the calendar. Use `[start:: YYYY-MM-DD]`
  together with `[due:: YYYY-MM-DD]` for multi-day tasks, or append a time like
  `[due:: YYYY-MM-DDTHH:mm]` for timed events. Tasks can live anywhere in your
  vault — the plugin uses Dataview to discover them automatically.

- **Interacting with tasks** Click a task on the calendar to view its details,
  or drag & drop to adjust dates. The view refreshes automatically when tasks
  are updated in your vault.

- **Creating tasks** Click a date to create a task there, in one of the
  destinations listed under **Task creation destinations** in the calendar
  settings. A file takes the task at its bottom, or at its top below the
  properties once you select its arrow. A folder takes a new note for each task.
  The destination of the last task created on a device is selected at first.

  To write a task in the note you are editing, run **Add task at cursor**: it
  asks for the same details, with today as the date, and puts the task on the
  line of the cursor if that is blank or an empty list item, or else on a new
  line below. Select the date to pick another one, a time or a range.

  Tasks created either way get a `created` date, such as
  `[created:: 2026-12-24]`, unless you turn off **Add created date to new
  tasks** in the plugin settings. Notes created for a task do not get one.

- **File property tasks** Add status and date properties to your frontmatter to
  treat entire notes as tasks. The file name will display as the task title on
  the calendar. To change the status of such a note as the calendar does, with
  its `completion` or `cancelled` date, select **Set status** in the menu of the
  note (right-click it in the file explorer, its tab or a base, several notes at
  once included), or run **Set status of current note** from the command
  palette, which also turns any note into a task.

- **Editor helpers** On a task line, type `[` to trigger autocomplete for
  property names (`due`, `start`, `created`, `completion`, `cancelled`,
  `recurrence`). Date properties are pre-filled with today's date; recurrence
  values offer pattern suggestions like `every week`. Clicking a date inline
  field (e.g., `[due:: 2026-03-01]`) in either live preview or reading view
  opens a date picker to update the value in place.

- **Task checkboxes in notes** Checking a task in a note completes it as the
  calendar does: it adds a `completion` date (with the time for a task with a
  time), and a recurring task gets its next instance. Unchecking a completed or
  cancelled task reopens it and removes that date. Right-clicking a checkbox
  shows a menu to set any status, edit the dates, show the task's date in the
  calendar, archive the task, or delete it. This works in live preview and
  reading view, including the task lists of Dataview queries (`TASK` queries and
  `dv.taskList`), where it takes the place of Dataview's own handling of the
  checkboxes. It can be turned off with **Handle task checkboxes in notes** in
  the plugin settings. To set the status from the keyboard, run **Set status of
  current task** from the command palette with the cursor on the line of the
  task.

- **Archiving tasks** Archiving a task moves it, together with the lines below
  it that belong to it, to the end of the section under the `# Archived` heading
  of its note, which is added at the end of the note if it is missing. A task
  that is still open is completed first, and the next instance of a recurring
  task stays where the task was. Run **Archive current task** from the command
  palette with the cursor on the line of the task, or select the archive action
  in the menu of its checkbox or in its details in the calendar, which ask for
  confirmation first. **Archive heading** in the plugin settings changes the
  heading.

- **Recurring tasks** Add a `[recurrence:: <pattern>]` property to any task.
  When the task is marked as completed, a new incomplete task is automatically
  created with the next due date. The original task stays completed, and the new
  task appears on the calendar at the next occurrence.

  Supported patterns:
  - `every day`, `every N days`
  - `every week`, `every N weeks`
  - `every month`, `every N months`
  - `every year`, `every N years`
  - `every weekday` (Monday through Friday)
  - `every monday`, `every tuesday`, ..., `every sunday`

  For inline tasks, the new task is inserted on the line immediately after the
  completed task. For file property tasks, the completed file is renamed to
  `<name> (completed <date>).md` and a new file with the original name is
  created with the updated due date.

- **External calendar sources** You can overlay events from ICS files in the
  vault or from ICS URLs onto the calendar. Open a calendar's settings modal and
  scroll to the "External calendar sources" section. Add an `.ics` file path
  from your vault, or an ICS URL, choose a color and opacity, and the events
  will appear as read-only overlays. Past events are shown at half that opacity,
  in the same color. Click an event to see its date and time, location, and
  description. The calendar automatically refreshes when a configured ICS file
  changes.

  Instead of a file, you can add a folder, such as one that gets a new ICS file
  every month. The events of all the ICS files in it and its subfolders are
  shown as one source, and the calendar follows files added to or removed from
  the folder. An event that is in two of the files is shown twice.

  The footer then shows a colored toggle for the calendar's tasks and for each
  source next to the calendar selector. Click one to hide or show its events;
  each device remembers its own choice.

  An ICS URL, such as the secret address of a Google Calendar, is kept in
  Obsidian's secret storage (**Settings → Keychain**) rather than in the
  plugin's `data.json`, since anyone who knows it can read the calendar. Select
  **Link...** to choose or create the secret that holds it. The secret storage
  is local to each device, so create the secret under the same name on each
  device. While a calendar view is open, the plugin fetches each ICS URL with
  Obsidian's `requestUrl`, and fetches it again when it is older than 15 minutes
  or when you select **Refresh tasks**. No other data is sent.

  The ICS parser supports standard `VEVENT` entries including all-day events,
  timed events with UTC or timezone-aware datetimes, and RFC 5545 line
  unfolding.

## Related plugins

### Comparison with obsidian-full-calendar

[obsidian-full-calendar](https://github.com/obsidian-community/obsidian-full-calendar)
is a similar plugin that also uses the FullCalendar library. The key difference
is in how tasks are managed:

|                    | Tasks Calendar                                                      | obsidian-full-calendar                   |
| ------------------ | ------------------------------------------------------------------- | ---------------------------------------- |
| **Task storage**   | Tasks can be written anywhere in your vault or use file frontmatter | One note per task approach               |
| **Task discovery** | Uses Dataview to scan and aggregate tasks                           | Relies on dedicated note properties      |
| **Philosophy**     | Freedom to organize tasks in any note structure                     | Structured approach with dedicated notes |

### Compatibility with Tasks plugin

Tasks Calendar works seamlessly with the
[Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) plugin as both
share similar philosophies for task management:

- Both allow tasks to be written anywhere in your vault
- Both scan your vault to gather and display tasks
- Use Tasks for powerful task filtering and management
- Use Tasks Calendar for visual calendar representation and simple task
  management

### Feature parity note

Tasks Calendar is not intended to be a direct replacement for
obsidian-full-calendar. Certain obsidian-full-calendar features (like Google
Calendar integration) may or may not be added in the future.

## License

Distributed under the MIT License.

## Support

If you find this plugin useful and would like to support its development, you
can donate via:

- [Ko-fi](https://ko-fi.com/aviatesk)
- [Buy Me A Coffee](https://www.buymeacoffee.com/aviatesk)

Your support helps maintain and improve Tasks Calendar! Thank you!🙏
