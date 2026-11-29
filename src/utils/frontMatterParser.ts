import { FrontMatterCache } from 'obsidian';

export class FrontMatterParser {
  static getAliases(frontMatter: FrontMatterCache): string[] {
    let aliases: string[] = [];

    if (frontMatter) {
      aliases = FrontMatterParser.getValueForKey(frontMatter, /^alias(es)?$/i);
    }

    return aliases;
  }

  /**
   * Extracts tags from frontmatter, supporting both 'tag' (singular) and 'tags' (plural) keys.
   * Handles both string (comma-separated) and array formats.
   *
   * @param frontMatter - The frontmatter cache object from Obsidian
   * @returns An array of tag strings, empty array if no tags found or frontmatter is falsy
   */
  static getTags(frontMatter: FrontMatterCache): string[] {
    let tags: string[] = [];

    if (frontMatter) {
      tags = FrontMatterParser.getValueForKey(frontMatter, /^tags?$/i);
    }

    return tags;
  }

  /**
   * Fork: reads the values of one frontmatter property, for property filter mode and
   * property icons. The property name is matched without regard to case. Strings,
   * numbers and booleans are returned as text, lists give one entry per item, and a
   * wikilink value such as `[[Folder/Book|Shown]]` gives its display text, or the
   * linked note's name when it has none. Unlike aliases and tags, a string is not split
   * on commas, because a value such as "Smith, Ada" is one value.
   *
   * @param frontMatter - The frontmatter cache object from Obsidian
   * @param property - The property name
   * @returns The non-empty values, empty when the property is missing
   */
  static getPropertyValues(frontMatter: FrontMatterCache, property: string): string[] {
    const values: string[] = [];
    const wanted = property?.trim().toLowerCase();

    if (!frontMatter || !wanted) {
      return values;
    }

    const key = Object.keys(frontMatter).find((k) => k.toLowerCase() === wanted);
    const raw: unknown = key === undefined ? undefined : frontMatter[key];
    const items: unknown[] = Array.isArray(raw) ? raw : [raw];

    for (const item of items) {
      if (typeof item === 'string') {
        const text = FrontMatterParser.stripWikilink(item.trim());

        if (text.length) {
          values.push(text);
        }
      } else if (typeof item === 'number' || typeof item === 'boolean') {
        values.push(String(item));
      }
    }

    return values;
  }

  /**
   * Turns `[[target|display]]` into `display` and `[[folder/target#heading]]` into
   * `target`. Any other text is returned unchanged.
   * @param value - The trimmed property text
   * @returns string
   */
  static stripWikilink(value: string): string {
    const match = /^\[\[([^\]|]*)(?:\|([^\]]*))?\]\]$/.exec(value);

    if (!match) {
      return value;
    }

    const [, target, display] = match;
    if (display?.trim().length) {
      return display.trim();
    }

    const withoutSubpath = target.split('#')[0];
    return withoutSubpath.slice(withoutSubpath.lastIndexOf('/') + 1).trim();
  }

  private static getValueForKey(
    frontMatter: FrontMatterCache,
    keyPattern: RegExp,
  ): string[] {
    const retVal: string[] = [];
    const fmKeys = Object.keys(frontMatter);
    const key = fmKeys.find((val) => keyPattern.test(val));

    if (key) {
      let value: unknown = frontMatter[key];

      if (typeof value === 'string') {
        value = value.split(',');
      }

      if (Array.isArray(value)) {
        value.forEach((val) => {
          if (typeof val === 'string') {
            retVal.push(val.trim());
          }
        });
      }
    }

    return retVal;
  }
}
