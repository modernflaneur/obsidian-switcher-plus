import { App, Chooser, Component, MarkdownRenderer, Platform, TFile } from 'obsidian';
import { AnySuggestion, PreviewPaneConfig } from 'src/types';
import {
  getDestinationFileForSuggestion,
  logError,
  PropertyIconSettings,
  SuggestionIcons,
} from 'src/utils';

/** The settings the preview pane reads. */
export type PreviewPaneSettings = PropertyIconSettings & {
  previewPane: PreviewPaneConfig;
};

const IMAGE_EXTENSIONS = new Set([
  'avif',
  'bmp',
  'gif',
  'jpeg',
  'jpg',
  'png',
  'svg',
  'webp',
]);

/**
 * Fork: an optional pane beside the results that shows the highlighted note: its
 * icon, name, folder, when it was last edited and the start of its text (or the image
 * itself, for an image). Off by default, and never shown on phones, where there is no
 * room beside the list.
 */
export class PreviewPane {
  /** The most characters of a note's text that are rendered. */
  static readonly MAX_PREVIEW_CHARS = 3000;

  containerEl: HTMLElement = null;
  private modalEl: HTMLElement = null;
  private component: Component = null;
  private currentFile: TFile = null;
  private renderToken = 0;

  constructor(
    private app: App,
    private settings: PreviewPaneSettings,
  ) {}

  get isAttached(): boolean {
    return !!this.containerEl;
  }

  /**
   * True when the pane should be shown: the setting is on and this isn't a phone.
   */
  get isEnabled(): boolean {
    return !!this.settings.previewPane?.isEnabled && !Platform.isPhone;
  }

  /**
   * Wraps the chooser so the pane follows the highlighted result, whether it moves by
   * keyboard, mouse, or because the list was replaced. Left alone while the pane is
   * off or on a phone, so the switcher's own chooser is untouched then.
   * @param  {Chooser<AnySuggestion>} chooser
   */
  bindChooser(chooser: Chooser<AnySuggestion>): void {
    if (!chooser || !this.isEnabled) {
      return;
    }

    const setSelectedItem = chooser.setSelectedItem.bind(chooser);
    const setSuggestions = chooser.setSuggestions.bind(chooser);

    const follow = () => {
      if (this.isAttached) {
        this.showSuggestion(chooser.values?.[chooser.selectedItem] ?? null);
      }
    };

    chooser.setSelectedItem = (index, evt) => {
      setSelectedItem(index, evt);
      follow();
    };

    chooser.setSuggestions = (suggestions) => {
      setSuggestions(suggestions);
      follow();
    };
  }

  /**
   * Adds the pane to the modal when it is enabled. Safe to call on every open.
   * @param  {HTMLElement} modalEl the switcher's `.prompt` element
   */
  attach(modalEl: HTMLElement): void {
    this.detach();

    if (!modalEl || !this.isEnabled) {
      return;
    }

    this.modalEl = modalEl;
    this.containerEl = modalEl.createDiv({ cls: ['qsp-preview'] });
    modalEl.addClass('qsp-has-preview');
    this.renderEmpty();
  }

  /**
   * Removes the pane and releases anything rendered in it.
   */
  detach(): void {
    this.unloadComponent();
    this.containerEl?.remove();
    this.modalEl?.removeClass('qsp-has-preview');
    this.containerEl = null;
    this.modalEl = null;
    this.currentFile = null;
    this.renderToken++;
  }

  /**
   * Shows the file behind a suggestion, or the empty state when it has none.
   * @param  {AnySuggestion} sugg
   */
  showSuggestion(sugg: AnySuggestion): void {
    const file = sugg ? getDestinationFileForSuggestion(sugg) : null;

    if (file !== this.currentFile) {
      this.currentFile = file;

      if (file) {
        this.renderFile(file).catch((error) => {
          logError('Switcher++: unable to render the preview', error);
        });
      } else {
        this.renderEmpty();
      }
    }
  }

  renderEmpty(): void {
    const { containerEl } = this;

    if (containerEl) {
      this.unloadComponent();
      this.renderToken++;
      containerEl.empty();
      containerEl.createDiv({ cls: ['qsp-preview-empty'], text: 'No preview' });
    }
  }

  /**
   * Renders the preview card for a file. A newer call cancels an older one that is
   * still reading or rendering.
   * @param  {TFile} file
   */
  async renderFile(file: TFile): Promise<void> {
    const { app, containerEl, settings } = this;
    if (!containerEl) {
      return;
    }

    const token = ++this.renderToken;
    this.unloadComponent();
    containerEl.empty();

    const coverSrc = this.getCoverSource(file);
    if (coverSrc) {
      containerEl.createEl('img', {
        cls: ['qsp-preview-cover'],
        attr: { src: coverSrc, alt: '' },
      });
    }

    const headerEl = containerEl.createDiv({ cls: ['qsp-preview-header'] });
    const spec = SuggestionIcons.getIconForFile(app, settings, file);
    if (spec) {
      SuggestionIcons.renderIcon(headerEl, spec);
    }

    headerEl.createDiv({ cls: ['qsp-preview-title'], text: file.basename });

    const folder = file.parent?.path;
    const meta: string[] = [];
    if (folder && folder !== '/') {
      meta.push(folder);
    }

    if (file.stat?.mtime) {
      meta.push(`Edited ${PreviewPane.formatRelativeTime(file.stat.mtime, Date.now())}`);
    }

    containerEl.createDiv({ cls: ['qsp-preview-meta'], text: meta.join(' · ') });
    const bodyEl = containerEl.createDiv({ cls: ['qsp-preview-body'] });

    if (IMAGE_EXTENSIONS.has(file.extension)) {
      bodyEl.createEl('img', {
        cls: ['qsp-preview-image'],
        attr: { src: app.vault.getResourcePath(file), alt: file.name },
      });
    } else if (file.extension === 'md') {
      const text = await app.vault.cachedRead(file);

      if (token === this.renderToken) {
        const offset =
          app.metadataCache.getFileCache(file)?.frontmatterPosition?.end?.offset ?? 0;
        const markdown = PreviewPane.excerpt(text.slice(offset));
        const component = new Component();

        this.component = component;
        component.load();
        await MarkdownRenderer.render(app, markdown, bodyEl, file.path, component);
      }
    }
  }

  /**
   * The address of a note's cover picture, from the first cover property that names
   * one: a web address as it is, or a wikilink or path resolved to a vault file.
   * @param  {TFile} file
   * @returns string | null
   */
  getCoverSource(file: TFile): string | null {
    const { app, settings } = this;
    const frontmatter =
      file.extension === 'md' ? app.metadataCache.getFileCache(file)?.frontmatter : null;
    const properties = (settings.previewPane?.coverProperties ?? '')
      .split(',')
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length);

    if (!frontmatter || !properties.length) {
      return null;
    }

    for (const property of properties) {
      const key = Object.keys(frontmatter).find((k) => k.toLowerCase() === property);
      const raw: unknown = key === undefined ? undefined : frontmatter[key];
      const value = Array.isArray(raw) ? (raw as unknown[])[0] : raw;
      const target = typeof value === 'string' ? PreviewPane.linkTarget(value) : '';

      if (!target) {
        continue;
      }

      if (/^(https?|app|data):/i.test(target)) {
        return target;
      }

      const dest = app.metadataCache.getFirstLinkpathDest(target, file.path);
      if (dest) {
        return app.vault.getResourcePath(dest);
      }
    }

    return null;
  }

  /**
   * The target of a cover value: `![[pic.png|300]]`, `[[pic.png]]`, `![](pic.png)`,
   * `"pic.png"` and `pic.png` all give `pic.png`.
   * @param  {string} value
   * @returns string
   */
  static linkTarget(value: string): string {
    let text = value.trim().replace(/^["']|["']$/g, '');

    const wikilink = /^!?\[\[([^\]|#]*)[^\]]*\]\]$/.exec(text);
    const mdLink = /^!?\[[^\]]*\]\(([^)]*)\)$/.exec(text);

    if (wikilink) {
      text = wikilink[1];
    } else if (mdLink) {
      text = mdLink[1];
    }

    return text.trim();
  }

  private unloadComponent(): void {
    this.component?.unload();
    this.component = null;
  }

  /**
   * The start of a note's text, cut at a line end near the limit.
   * @param  {string} text the note's text without frontmatter
   * @returns string
   */
  static excerpt(text: string): string {
    const trimmed = text.replace(/^\s+/, '');
    const max = PreviewPane.MAX_PREVIEW_CHARS;

    if (trimmed.length <= max) {
      return trimmed;
    }

    const lineEnd = trimmed.lastIndexOf('\n', max);
    return `${trimmed.slice(0, lineEnd > 0 ? lineEnd : max)}\n\n…`;
  }

  /**
   * "just now", "5 minutes ago", "yesterday", "3 weeks ago" and so on, in the user's
   * language.
   * @param  {number} time epoch milliseconds
   * @param  {number} now epoch milliseconds
   * @returns string
   */
  static formatRelativeTime(time: number, now: number): string {
    const seconds = Math.round((time - now) / 1000);
    const units: Array<[Intl.RelativeTimeFormatUnit, number]> = [
      ['year', 31536000],
      ['month', 2592000],
      ['week', 604800],
      ['day', 86400],
      ['hour', 3600],
      ['minute', 60],
    ];
    const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

    for (const [unit, size] of units) {
      if (Math.abs(seconds) >= size) {
        return format.format(Math.round(seconds / size), unit);
      }
    }

    return format.format(0, 'second');
  }
}
