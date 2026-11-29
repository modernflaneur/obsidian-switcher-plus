import { App, MetadataCache, TFile, TFolder, Vault } from 'obsidian';
import { mock, MockProxy } from 'jest-mock-extended';
import { RecentGroups, RecentGroupsSettings } from 'src/switcherPlus';
import { SuggestionType } from 'src/types';

const DAY = 86400000;

function makeFile(path: string, mtime: number): TFile {
  const file = new TFile();
  file.path = path;
  file.extension = path.slice(path.lastIndexOf('.') + 1);
  const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/';
  file.parent = { path: folder } as TFolder;
  file.stat = { mtime, ctime: 0, size: 0 };
  return file;
}

describe('RecentGroups', () => {
  // Noon local time, so day arithmetic is not near midnight.
  const now = new Date(2026, 10, 29, 12).getTime();

  describe('groupLabelFor', () => {
    test.each([
      [0, 'Today'],
      [DAY / 4, 'Today'],
      [DAY, 'Yesterday'],
      [3 * DAY, 'Previous 7 days'],
      [7 * DAY, 'Previous 7 days'],
      [8 * DAY, 'Previous 30 days'],
      [30 * DAY, 'Previous 30 days'],
    ])('%p ms ago should be %p', (ago, expected) => {
      expect(RecentGroups.groupLabelFor(now - ago, now)).toBe(expected);
    });

    it('should name the month for older edits', () => {
      const time = new Date(2026, 5, 3).getTime();
      const expected = new Intl.DateTimeFormat(undefined, {
        month: 'long',
        year: 'numeric',
      }).format(new Date(time));

      expect(RecentGroups.groupLabelFor(time, now)).toBe(expected);
    });
  });

  describe('getSuggestions', () => {
    let mockVault: MockProxy<Vault>;
    let mockMetadataCache: MockProxy<MetadataCache>;
    let mockApp: MockProxy<App>;
    let settings: RecentGroupsSettings;

    beforeEach(() => {
      mockVault = mock<Vault>();
      mockMetadataCache = mock<MetadataCache>();
      mockApp = mock<App>({ vault: mockVault, metadataCache: mockMetadataCache });
      settings = {
        recentGroups: { isEnabled: true },
        maxRecentFileSuggestionsOnInit: 25,
        excludeFolders: [],
        excludeObsidianIgnoredFiles: true,
        archive: { folders: ['x/Archive'], propertyValue: '', includeArchived: false },
      };
    });

    it('should list notes, canvases and Bases newest first, labelling each group once', () => {
      const today1 = makeFile('a.md', now - 1000);
      const today2 = makeFile('b.canvas', now - 2000);
      const yesterday = makeFile('c.base', now - DAY);
      const old = makeFile('d.md', now - 10 * DAY);
      const noStat = makeFile('e.md', 0);
      noStat.stat = undefined;
      mockVault.getFiles.mockReturnValue([
        old,
        makeFile('pic.png', now),
        today2,
        noStat,
        yesterday,
        today1,
        makeFile('x/Archive/f.md', now),
      ]);

      const result = RecentGroups.getSuggestions(mockApp, settings, now);

      expect(result.map((s) => s.file)).toEqual([today1, today2, yesterday, old, noStat]);
      expect(result.map((s) => s.groupLabel)).toEqual([
        'Today',
        undefined,
        'Yesterday',
        'Previous 30 days',
        new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(
          new Date(0),
        ),
      ]);
      expect(result[0]).toMatchObject({ type: SuggestionType.File, match: null });
    });

    it('should leave out excluded folders and ignored files, and keep to the limit', () => {
      settings.excludeFolders = ['^Private'];
      settings.maxRecentFileSuggestionsOnInit = 1;
      const kept = makeFile('Notes/a.md', now - 10);
      const second = makeFile('Notes/b.md', now - 20);
      mockVault.getFiles.mockReturnValue([
        makeFile('Private/p.md', now),
        makeFile('ignored.md', now),
        kept,
        second,
      ]);
      mockMetadataCache.isUserIgnored.mockImplementation((p) => p === 'ignored.md');

      expect(
        RecentGroups.getSuggestions(mockApp, settings, now).map((s) => s.file),
      ).toEqual([kept]);
    });

    it('should show no notes when the limit is zero, as the ungrouped list does', () => {
      settings.maxRecentFileSuggestionsOnInit = 0;
      mockVault.getFiles.mockReturnValue([makeFile('a.md', now)]);

      expect(RecentGroups.getSuggestions(mockApp, settings, now)).toEqual([]);
    });

    it('should not limit the list when the limit is missing', () => {
      settings.maxRecentFileSuggestionsOnInit = undefined;
      mockVault.getFiles.mockReturnValue([makeFile('a.md', now), makeFile('b.md', now)]);

      expect(RecentGroups.getSuggestions(mockApp, settings, now)).toHaveLength(2);
    });

    it('should use the current time by default', () => {
      mockVault.getFiles.mockReturnValue([makeFile('a.md', Date.now())]);

      expect(RecentGroups.getSuggestions(mockApp, settings)[0].groupLabel).toBe('Today');
    });
  });
});
