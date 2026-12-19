import { App, TFile, requestUrl } from 'obsidian';
import { EventInput } from '@fullcalendar/core';
import {
  ExternalSource,
  FileExternalSource,
  UrlExternalSource,
  isUrlSource,
} from '../TasksCalendarSettings';
import { parseIcsEvents } from './ics';
import { createLogger } from '../logging';

const logger = createLogger('ExternalSources');

const URL_REFRESH_MS = 15 * 60 * 1000;
const URL_RETRY_MS = 60 * 1000;

interface FeedEntry {
  content: string | null;
  checkedAt: number;
  ok: boolean;
}

/**
 * Reads the events of external calendar sources. ICS files are read from the
 * vault each time. ICS URLs are never waited for: the last fetched content is
 * used, and a feed older than `URL_REFRESH_MS` is fetched again in the
 * background, after which `onFeedChange` is called if its content changed.
 */
export class ExternalSourceReader {
  private readonly feeds = new Map<string, FeedEntry>();
  private readonly fetching = new Set<string>();

  constructor(
    private readonly app: App,
    private readonly onFeedChange: () => void
  ) {}

  async readEvents(sources: ExternalSource[]): Promise<EventInput[]> {
    const events: EventInput[] = [];
    for (const source of sources) {
      const content = isUrlSource(source)
        ? this.readUrl(source)
        : await this.readFile(source);
      if (content !== null) events.push(...parseIcsEvents(content, source));
    }
    return events;
  }

  refreshStaleFeeds(sources: ExternalSource[]): void {
    for (const source of sources) {
      if (isUrlSource(source)) this.readUrl(source);
    }
  }

  expireFeeds(): void {
    for (const entry of this.feeds.values()) entry.checkedAt = 0;
  }

  private readUrl(source: UrlExternalSource): string | null {
    const url = this.app.secretStorage.getSecret(source.secret);
    if (!url) {
      logger.warn(`Secret not found for external source: ${source.secret}`);
      return null;
    }
    const entry = this.feeds.get(url);
    if (!entry || isStale(entry)) void this.fetchFeed(url, source.secret);
    return entry?.content ?? null;
  }

  private async fetchFeed(url: string, name: string): Promise<void> {
    if (this.fetching.has(url)) return;
    this.fetching.add(url);
    const content = await fetchIcs(url, name);
    this.fetching.delete(url);

    const previous = this.feeds.get(url);
    this.feeds.set(url, {
      content: content ?? previous?.content ?? null,
      checkedAt: Date.now(),
      ok: content !== null,
    });
    if (content !== null && content !== previous?.content) {
      logger.log(`Fetched external source ${name}`);
      this.onFeedChange();
    }
  }

  private async readFile(source: FileExternalSource): Promise<string | null> {
    const file = this.app.vault.getAbstractFileByPath(source.path);
    if (!(file instanceof TFile)) {
      logger.warn(`External source file not found: ${source.path}`);
      return null;
    }
    try {
      return await this.app.vault.read(file);
    } catch (error) {
      logger.warn(`Failed to read external source ${source.path}: ${error}`);
      return null;
    }
  }
}

function isStale(entry: FeedEntry): boolean {
  const maxAge = entry.ok ? URL_REFRESH_MS : URL_RETRY_MS;
  return Date.now() - entry.checkedAt > maxAge;
}

/**
 * Logs the secret's ID rather than the URL, which grants access to the
 * calendar.
 */
async function fetchIcs(url: string, name: string): Promise<string | null> {
  let response;
  try {
    response = await requestUrl({
      url: url.trim().replace(/^webcal:/i, 'https:'),
      throw: false,
    });
  } catch (error) {
    logger.warn(`Failed to fetch external source ${name}: ${error}`);
    return null;
  }
  if (response.status !== 200) {
    logger.warn(
      `Failed to fetch external source ${name}: HTTP ${response.status}`
    );
    return null;
  }
  if (!response.text.includes('BEGIN:VCALENDAR')) {
    logger.warn(`Failed to fetch external source ${name}: not an ICS feed`);
    return null;
  }
  return response.text;
}
