import { App, getIcon, setIcon, TFile } from 'obsidian';
import { FrontMatterParser } from './frontMatterParser';
import { logError } from './utils';

/**
 * An icon for a result row: a Lucide (or other registered) icon id such as
 * `book-open`, or a short emoji. `color` is any CSS colour.
 */
export interface SuggestionIconSpec {
  icon: string;
  color?: string;
}

/**
 * Fork: given a note, returns the icon its result rows should show, or null/undefined
 * to leave the choice to the next resolver and then to the icon property setting.
 * Registered by other plugins through the public API, see `src/api`.
 */
export type SuggestionIconResolver = (
  file: TFile,
) => string | SuggestionIconSpec | null | undefined;

/** The settings the icon lookup reads. */
export interface PropertyIconSettings {
  propertyIcon: { isEnabled: boolean; property: string };
}

/**
 * Fork: icons before result titles. An icon comes from, in order, the resolvers
 * registered by other plugins, then (when switched on) a frontmatter property of the
 * note. Nothing is shown when neither gives one, so the default is unchanged.
 */
export class SuggestionIcons {
  private static resolvers: SuggestionIconResolver[] = [];

  /**
   * Adds a resolver. Resolvers are asked in the order they were added.
   * @returns a function that removes the resolver again
   */
  static addResolver(resolver: SuggestionIconResolver): () => void {
    SuggestionIcons.resolvers.push(resolver);

    return () => {
      SuggestionIcons.resolvers = SuggestionIcons.resolvers.filter((r) => r !== resolver);
    };
  }

  static clearResolvers(): void {
    SuggestionIcons.resolvers = [];
  }

  /**
   * Finds the icon for a note.
   * @returns the icon, or null when there is none
   */
  static getIconForFile(
    app: App,
    settings: PropertyIconSettings,
    file: TFile,
  ): SuggestionIconSpec | null {
    if (!file) {
      return null;
    }

    for (const resolver of SuggestionIcons.resolvers) {
      try {
        const result = resolver(file);
        const spec = typeof result === 'string' ? { icon: result } : result;

        if (spec?.icon) {
          return spec;
        }
      } catch (error) {
        logError('Switcher++: an icon resolver failed', error);
      }
    }

    const { propertyIcon } = settings;
    if (propertyIcon?.isEnabled && file.extension === 'md') {
      const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
      const [icon] = FrontMatterParser.getPropertyValues(
        frontmatter,
        propertyIcon.property,
      );

      if (icon) {
        return { icon };
      }
    }

    return null;
  }

  /**
   * True for short text without letters or digits, such as an emoji, which is shown
   * as it is when it isn't an icon id.
   */
  static isEmojiLike(text: string): boolean {
    return [...text].length <= 4 && !/[\p{L}\p{N}]/u.test(text);
  }

  /**
   * Renders the icon as the first child of a result row.
   * @param  {HTMLElement} parentEl the suggestion container element
   * @param  {SuggestionIconSpec} spec
   * @returns HTMLElement the icon element, or null when the icon can't be drawn
   */
  static renderIcon(parentEl: HTMLElement, spec: SuggestionIconSpec): HTMLElement {
    const { icon, color } = spec;
    const isIconId = !!getIcon(icon);

    if (!parentEl || (!isIconId && !SuggestionIcons.isEmojiLike(icon))) {
      return null;
    }

    const iconEl = parentEl.createDiv({ cls: ['suggestion-icon', 'qsp-file-icon'] });
    const flairEl = iconEl.createSpan({ cls: ['suggestion-flair'] });

    if (isIconId) {
      setIcon(flairEl, icon);
    } else {
      flairEl.setText(icon);
    }

    if (color) {
      iconEl.style.setProperty('--qsp-file-icon-color', color);
    }

    parentEl.prepend(iconEl);
    return iconEl;
  }
}
