import { App, TFile } from 'obsidian';
import { FileSuggestion, SuggestionType } from 'src/types';
import { ArchiveFilter, ArchiveSettings, matcherFnForRegExList } from 'src/utils';

/** The settings the grouped recent list reads. */
export type RecentGroupsSettings = ArchiveSettings & {
  recentGroups: { isEnabled: boolean };
  maxRecentFileSuggestionsOnInit: number;
  excludeFolders: string[];
  excludeObsidianIgnoredFiles: boolean;
};

/** The file types the list shows, as Typefold's panel does: notes, canvases, Bases. */
const RECENT_EXTENSIONS = new Set(['md', 'canvas', 'base']);

const DAY = 86400000;

/**
 * Fork: with nothing typed, Typefold's search panel lists the most recently edited
 * notes grouped Today, Yesterday, Previous 7 days, Previous 30 days, then by month.
 * This builds that list as Standard mode suggestions, each group's first row carrying
 * the group's name.
 */
export class RecentGroups {
  /**
   * The group a time falls in, counted in calendar days in the user's time zone.
   * @param  {number} time epoch milliseconds
   * @param  {number} now epoch milliseconds
   * @returns string
   */
  static groupLabelFor(time: number, now: number): string {
    const startOfDay = (t: number) => {
      const d = new Date(t);
      return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    };
    const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY);

    if (days <= 0) {
      return 'Today';
    } else if (days === 1) {
      return 'Yesterday';
    } else if (days <= 7) {
      return 'Previous 7 days';
    } else if (days <= 30) {
      return 'Previous 30 days';
    }

    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
      new Date(time),
    );
  }

  /**
   * The most recently edited files, newest first, with group names set on the first
   * file of each group. Excluded folders, ignored files and hidden archived notes are
   * left out.
   * @returns FileSuggestion[]
   */
  static getSuggestions(
    app: App,
    settings: RecentGroupsSettings,
    now = Date.now(),
  ): FileSuggestion[] {
    const isExcludedFolder = matcherFnForRegExList(settings.excludeFolders);
    const limit = settings.maxRecentFileSuggestionsOnInit;

    const files = app.vault
      .getFiles()
      .filter(
        (file) =>
          RECENT_EXTENSIONS.has(file.extension) &&
          !isExcludedFolder(file.parent?.path ?? '') &&
          !(
            settings.excludeObsidianIgnoredFiles &&
            app.metadataCache.isUserIgnored(file.path)
          ) &&
          !ArchiveFilter.shouldHide(app, settings, file),
      )
      .sort((a, b) => RecentGroups.mtime(b) - RecentGroups.mtime(a))
      .slice(0, Number.isFinite(limit) ? Math.max(0, limit) : undefined);

    let lastLabel: string = null;
    return files.map((file) => {
      const sugg: FileSuggestion = { type: SuggestionType.File, file, match: null };
      const label = RecentGroups.groupLabelFor(RecentGroups.mtime(file), now);

      if (label !== lastLabel) {
        sugg.groupLabel = label;
        lastLabel = label;
      }

      return sugg;
    });
  }

  private static mtime(file: TFile): number {
    return file.stat?.mtime ?? 0;
  }
}
