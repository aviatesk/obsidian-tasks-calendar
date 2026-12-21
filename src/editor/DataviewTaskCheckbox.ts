import { type App, type Events, type Plugin, TFile } from 'obsidian';
import {
  type CheckboxTask,
  type TaskCheckboxHost,
  getTaskCheckbox,
  showTaskMenu,
  toggleTask,
} from './TaskCheckboxActions';
import {
  type TaskLocation,
  type TaskBlockProcessor,
  processTaskBlockInFile,
} from './TaskLocation';

const REINDEX_WAIT_MS = 5000;

/** The task of a `TaskItem` component of Dataview, as Dataview indexed it */
interface DataviewTaskItem {
  path: string;
  line: number;
  status: string;
  text: string; // The task text, followed by the lines that continue it
  children: unknown[];
}

function isDataviewTaskItem(value: unknown): value is DataviewTaskItem {
  const item = value as Partial<DataviewTaskItem> | null;
  return (
    typeof item?.path === 'string' &&
    typeof item.line === 'number' &&
    typeof item.status === 'string' &&
    typeof item.text === 'string' &&
    Array.isArray(item.children)
  );
}

/** The part of a Preact vnode, as Preact names its fields when bundled */
interface PreactVNode {
  props?: { item?: unknown };
  __e?: Node | null; // The (first) DOM node of the vnode
  __k?: PreactVNode | (PreactVNode | null)[] | null; // The children
}

/**
 * Finds the task that Dataview renders as `li`. Dataview keeps the file and
 * the line of a task only in the props of its `TaskItem` component, so they
 * are looked up in the tree of Preact, which Dataview renders with. Preact
 * keeps the root of the tree on the element it renders into, and the vnode of
 * a component points to its first DOM node, which is the `li` of a task.
 */
function findDataviewTask(li: HTMLElement): DataviewTaskItem | null {
  let root: HTMLElement | null = li.parentElement;
  while (root && !(root as { __k?: unknown }).__k) root = root.parentElement;
  if (!root) return null;

  const stack: (PreactVNode | null | undefined)[] = [
    (root as { __k?: PreactVNode }).__k,
  ];
  while (stack.length > 0) {
    const vnode = stack.pop();
    if (!vnode) continue;
    if (vnode.__e === li && isDataviewTaskItem(vnode.props?.item)) {
      return vnode.props.item;
    }
    const children = vnode.__k;
    if (Array.isArray(children)) stack.push(...children);
    else stack.push(children);
  }
  return null;
}

/**
 * Has the views of Dataview show a change to `file` as soon as Dataview has
 * indexed it, as Dataview does after checking a task itself. Otherwise they
 * would wait for its refresh interval.
 */
function refreshDataviewViewsOnReindex(app: App, file: TFile) {
  const metadataCache = app.metadataCache as Events;
  const ref = metadataCache.on(
    'dataview:metadata-change',
    (_type: unknown, changed: unknown) => {
      if (!(changed instanceof TFile) || changed.path !== file.path) return;
      metadataCache.offref(ref);
      app.workspace.trigger('dataview:refresh-views');
    }
  );
  window.setTimeout(() => metadataCache.offref(ref), REINDEX_WAIT_MS);
}

/**
 * A task in a task list of Dataview. Its line is the one of Dataview's index,
 * which lags behind the file, so the line is verified to still hold the task
 * before it is changed. If it does not, the views of Dataview are refreshed,
 * so that the task can be acted on again.
 */
function dataviewTaskLocation(
  app: App,
  file: TFile,
  item: DataviewTaskItem
): TaskLocation {
  const [taskText] = item.text.split('\n');
  return {
    file,
    taskLine: `- [${item.status}] ${taskText}`,
    hasBody: item.text.includes('\n') || item.children.length > 0,
    processBlock: async (processor: TaskBlockProcessor) => {
      try {
        await processTaskBlockInFile(app, file, item.line, taskText, processor);
      } catch (error) {
        app.workspace.trigger('dataview:refresh-views');
        throw error;
      }
      refreshDataviewViewsOnReindex(app, file);
    },
  };
}

const DATAVIEW_CHECKBOX_SELECTOR =
  'li.dataview.task-list-item > input.dataview';

function locate(
  host: TaskCheckboxHost,
  event: MouseEvent
): CheckboxTask | null {
  const checkbox = getTaskCheckbox(host, event.target);
  if (!checkbox?.matches(DATAVIEW_CHECKBOX_SELECTOR)) return null;
  const item = findDataviewTask(checkbox.parentElement!);
  if (!item) return null;
  const file = host.app.vault.getFileByPath(item.path);
  if (!file) return null;
  return { checkbox, location: dataviewTaskLocation(host.app, file, item) };
}

/**
 * Handles the clicks on the checkboxes of task lists of Dataview, as those in
 * notes. Dataview listens on the checkboxes themselves, so the listeners
 * capture the events on the document, which comes first. A checkbox whose
 * task cannot be found is left to Dataview.
 */
export function registerDataviewTaskCheckboxes(
  plugin: Plugin,
  host: TaskCheckboxHost
) {
  const listen = (doc: Document) => {
    plugin.registerDomEvent(
      doc,
      'click',
      event => {
        const task = locate(host, event);
        if (!task) return;
        event.preventDefault();
        event.stopPropagation();
        toggleTask(host, task);
      },
      { capture: true }
    );
    plugin.registerDomEvent(
      doc,
      'contextmenu',
      event => {
        const task = locate(host, event);
        if (!task) return;
        event.preventDefault();
        event.stopPropagation();
        showTaskMenu(host, task, event);
      },
      { capture: true }
    );
  };

  listen(document);
  plugin.registerEvent(
    plugin.app.workspace.on('window-open', win => listen(win.doc))
  );
}
