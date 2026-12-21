const WIKILINK = /!?\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
const MARKDOWN_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;

function linkTargetText(target: string): string {
  return target
    .split('#')
    .map(part => part.trim())
    .filter(part => part.length > 0)
    .join(' > ');
}

/**
 * The text of a task as Obsidian shows it: links become the text they show,
 * the alias of `[[note|alias]]`, `note > heading` for `[[note#heading]]` and
 * the text of `[text](url)`.
 */
export function displayText(text: string): string {
  return text
    .replace(WIKILINK, (_, target: string, alias?: string) =>
      alias !== undefined ? alias : linkTargetText(target)
    )
    .replace(MARKDOWN_LINK, (_, label: string) => label);
}
