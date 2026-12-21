import {
  type App,
  type Editor,
  type EditorPosition,
  EditorSuggest,
  type EditorSuggestContext,
  type EditorSuggestTriggerInfo,
  type TFile,
} from 'obsidian';
import { type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { DateTime } from 'luxon';
import type { ConfigManager } from '../ConfigManager';
import { getDatePropertyNames } from '../date-properties';

interface TaskPropertySuggestion {
  display: string;
  replacement: string;
  dateValue?: string;
}

const TASK_LINE_PATTERN = /^\s*- \[.\] /;
const PROPERTY_NAME_PATTERN = /(?<!\[)\[(\w*)$/;
const RECURRENCE_VALUE_PATTERN = /\[recurrence::\s+([^\]]*)$/;

const RECURRENCE_PATTERNS = [
  'every day',
  'every week',
  'every month',
  'every year',
  'every weekday',
  'every monday',
  'every tuesday',
  'every wednesday',
  'every thursday',
  'every friday',
  'every saturday',
  'every sunday',
  'every 2 weeks',
  'every 2 months',
];

type TriggerKind = 'property-name' | 'recurrence-value';

export class TaskPropertySuggest extends EditorSuggest<TaskPropertySuggestion> {
  private readonly configManager: ConfigManager;
  private triggerKind: TriggerKind = 'property-name';

  constructor(app: App, configManager: ConfigManager) {
    super(app);
    this.configManager = configManager;
  }

  onTrigger(
    cursor: EditorPosition,
    editor: Editor,
    _file: TFile | null
  ): EditorSuggestTriggerInfo | null {
    const line = editor.getLine(cursor.line);
    const taskPrefix = line.match(TASK_LINE_PATTERN);
    if (!taskPrefix || cursor.ch < taskPrefix[0].length) return null;

    const textBeforeCursor = line.slice(taskPrefix[0].length, cursor.ch);

    const recurrenceMatch = textBeforeCursor.match(RECURRENCE_VALUE_PATTERN);
    if (recurrenceMatch) {
      return this.triggerIfSuggestions(
        'recurrence-value',
        cursor,
        recurrenceMatch[1]
      );
    }

    const propertyMatch = textBeforeCursor.match(PROPERTY_NAME_PATTERN);
    if (propertyMatch) {
      return this.triggerIfSuggestions(
        'property-name',
        cursor,
        propertyMatch[1]
      );
    }

    return null;
  }

  private triggerIfSuggestions(
    kind: TriggerKind,
    cursor: EditorPosition,
    query: string
  ): EditorSuggestTriggerInfo | null {
    if (this.findSuggestions(kind, query).length === 0) return null;
    this.triggerKind = kind;
    return {
      start: { line: cursor.line, ch: cursor.ch - query.length },
      end: cursor,
      query,
    };
  }

  getSuggestions(context: EditorSuggestContext): TaskPropertySuggestion[] {
    return this.findSuggestions(this.triggerKind, context.query);
  }

  private findSuggestions(
    kind: TriggerKind,
    rawQuery: string
  ): TaskPropertySuggestion[] {
    const query = rawQuery.toLowerCase();

    if (kind === 'recurrence-value') {
      return RECURRENCE_PATTERNS.filter(p => p.includes(query)).map(p => ({
        display: p,
        replacement: p,
      }));
    }

    const datePropertyNames = getDatePropertyNames(this.configManager);
    const propertyNames = [...datePropertyNames, 'recurrence'];
    const unique = [...new Set(propertyNames)];
    const today = DateTime.now().toISODate();

    return unique
      .filter(name => name.toLowerCase().includes(query))
      .map(name => {
        const isDate = datePropertyNames.has(name);
        return {
          display: name,
          replacement: isDate ? `${name}:: ${today}` : `${name}:: `,
          dateValue: isDate ? today : undefined,
        };
      });
  }

  renderSuggestion(item: TaskPropertySuggestion, el: HTMLElement): void {
    el.setText(item.display);
  }

  selectSuggestion(
    item: TaskPropertySuggestion,
    _evt: MouseEvent | KeyboardEvent
  ): void {
    const { context } = this;
    if (!context) return;
    const { editor, start, end } = context;

    const line = editor.getLine(end.line);
    const replaceEnd =
      line[end.ch] === ']' ? { line: end.line, ch: end.ch + 1 } : end;
    const replacement = item.replacement + ']';

    editor.replaceRange(replacement, start, replaceEnd);

    if (this.triggerKind === 'property-name' && item.dateValue) {
      const dateOffset = replacement.indexOf(item.dateValue);
      editor.setSelection(
        { line: start.line, ch: start.ch + dateOffset },
        { line: start.line, ch: start.ch + dateOffset + item.dateValue.length }
      );
    } else if (this.triggerKind === 'property-name') {
      editor.setCursor({
        line: start.line,
        ch: start.ch + replacement.length - 1,
      });
    } else {
      editor.setCursor({ line: start.line, ch: start.ch + replacement.length });
    }
  }
}

export function createBracketInputHandler(): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    if (text !== '[') return false;

    const line = view.state.doc.lineAt(from);
    if (!TASK_LINE_PATTERN.test(line.text)) return false;

    const posInLine = from - line.from;
    if (posInLine > 0 && line.text[posInLine - 1] === '[') return false;

    view.dispatch({
      changes: { from, to, insert: '[' },
      selection: { anchor: from + 1 },
      userEvent: 'input.type',
    });
    return true;
  });
}

interface EditorSuggestManager {
  suggests: EditorSuggest<unknown>[];
}

export function moveEditorSuggestFirst(
  app: App,
  suggest: EditorSuggest<unknown>
): void {
  const manager = (
    app.workspace as unknown as { editorSuggest?: EditorSuggestManager }
  ).editorSuggest;
  if (!manager || !Array.isArray(manager.suggests)) return;
  manager.suggests.remove(suggest);
  manager.suggests.unshift(suggest);
}
