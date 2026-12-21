const WIKILINK = /!?\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g;
const MARKDOWN_LINK = /!?\[([^\]]*)\]\([^)]*\)/g;

// A comment, or a code span, whose text is in the second group
const COMMENT_OR_CODE =
  /%%[\s\S]*?%%|(?<![`\\])(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g;

// Escaped punctuation is replaced by a character of the private use area
// while the rest is formatted, so that it does not count as formatting
const ESCAPED = /\\([!-/:-@[-`{-~])/g;
const ESCAPE_BASE = 0xe000;
const ESCAPE_PLACEHOLDER = /[\ue000-\ue07f]/g;

/**
 * Text between `marks` that neither starts nor ends with a space or another
 * mark, with no `outside` right before or after the marks.
 */
function formatting(marks: string, outside: string): RegExp {
  const mark = marks[0] === '*' ? '\\*' : marks[0];
  const run = mark.repeat(marks.length);
  return new RegExp(
    `(?<!${outside})${run}(?![\\s${mark}])(.+?)(?<![\\s${mark}])${run}(?!${outside})`,
    'gu'
  );
}

// `_` does not format inside words, such as in `snake_case`
const WORD = '[\\p{L}\\p{N}_]';
const FORMATTING = [
  formatting('~~', '~'),
  formatting('==', '='),
  formatting('***', '\\*'),
  formatting('**', '\\*'),
  formatting('*', '\\*'),
  formatting('___', WORD),
  formatting('__', WORD),
  formatting('_', WORD),
];

function linkTargetText(target: string): string {
  return target
    .split('#')
    .map(part => part.trim())
    .filter(part => part.length > 0)
    .join(' > ');
}

function formatText(text: string): string {
  let result = text
    .replace(ESCAPED, (_, char: string) =>
      String.fromCharCode(ESCAPE_BASE + char.charCodeAt(0))
    )
    .replace(WIKILINK, (_, target: string, alias?: string) =>
      alias !== undefined ? alias : linkTargetText(target)
    )
    .replace(MARKDOWN_LINK, (_, label: string) => label);
  for (const pattern of FORMATTING) {
    result = result.replace(pattern, (_, content: string) => content);
  }
  return result.replace(ESCAPE_PLACEHOLDER, char =>
    String.fromCharCode(char.charCodeAt(0) - ESCAPE_BASE)
  );
}

/**
 * The text of a task as Obsidian shows it, without Markdown: links become the
 * text they show, the alias of `[[note|alias]]`, `note > heading` for
 * `[[note#heading]]` and the text of `[text](url)`; emphasis, strikethrough,
 * highlights and code spans lose their marks, and comments are left out.
 */
export function displayText(text: string): string {
  let result = '';
  let position = 0;
  for (const match of text.matchAll(COMMENT_OR_CODE)) {
    result += formatText(text.slice(position, match.index));
    if (match[2] !== undefined) result += match[2];
    position = match.index + match[0].length;
  }
  result += formatText(text.slice(position));
  return result.replace(/[ \t]{2,}/g, ' ').trim();
}
