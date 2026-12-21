import type { App } from 'obsidian';
import type { DataviewApi } from 'obsidian-dataview';

export function getDataviewApi(app: App): DataviewApi | undefined {
  const plugins = (app as unknown as Record<string, unknown>).plugins as
    Record<string, unknown> | undefined;
  const inner = plugins?.plugins as
    Record<string, { api?: DataviewApi }> | undefined;
  return inner?.dataview?.api;
}
