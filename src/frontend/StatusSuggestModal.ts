import { type App, SuggestModal, setIcon } from 'obsidian';
import {
  DROPDOWN_STATUS_OPTIONS,
  type TaskStatusOption,
} from '../backend/status';
import { getStatusIconName } from './statusIcon';

/**
 * Lets the user choose a status, with the current one checked.
 */
export class StatusSuggestModal extends SuggestModal<TaskStatusOption> {
  constructor(
    app: App,
    placeholder: string,
    private readonly currentStatus: string | undefined,
    private readonly onChoose: (status: string) => void
  ) {
    super(app);
    this.setPlaceholder(placeholder);
  }

  getSuggestions(query: string): TaskStatusOption[] {
    const lowerQuery = query.toLowerCase();
    return DROPDOWN_STATUS_OPTIONS.filter(option =>
      option.label.toLowerCase().includes(lowerQuery)
    );
  }

  renderSuggestion(option: TaskStatusOption, el: HTMLElement): void {
    el.addClass('mod-complex');
    const content = el.createDiv('suggestion-content');
    content.createDiv({ cls: 'suggestion-title', text: option.label });
    const aux = el.createDiv('suggestion-aux');
    const icon = aux.createSpan('suggestion-flair');
    setIcon(
      icon,
      option.value === this.currentStatus
        ? 'check'
        : getStatusIconName(option.value)
    );
  }

  onChooseSuggestion(option: TaskStatusOption): void {
    this.onChoose(option.value);
  }
}
