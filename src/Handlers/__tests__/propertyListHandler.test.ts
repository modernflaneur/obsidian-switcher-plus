import { Handler, PropertyListHandler } from 'src/Handlers';
import { SwitcherPlusSettings } from 'src/settings';
import { Mode, MatchType, PropertyListSuggestion, SuggestionType } from 'src/types';
import { makeInputInfo, makeMockFolder } from '@fixtures';
import { mock, MockProxy } from 'jest-mock-extended';
import {
  App,
  MetadataCache,
  prepareFuzzySearch,
  SearchResult,
  TFile,
  Vault,
} from 'obsidian';

function makeFile(path: string, mtime = 0): TFile {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  const file = new TFile();
  file.basename = name.slice(0, dot);
  file.extension = name.slice(dot + 1);
  file.name = name;
  file.path = path;
  file.stat = { mtime, ctime: 0, size: 0 };
  return file;
}

// A tiny stand in for Obsidian's fuzzy search: a case-insensitive substring match.
function substringSearch(query: string) {
  return (text: string): SearchResult => {
    const index = text.toLowerCase().indexOf(query);
    return index === -1
      ? null
      : { score: -index, matches: [[index, index + query.length]] };
  };
}

describe('propertyListHandler', () => {
  let settings: SwitcherPlusSettings;
  let mockApp: MockProxy<App>;
  let mockVault: MockProxy<Vault>;
  let mockMetadataCache: MockProxy<MetadataCache>;
  let sut: PropertyListHandler;
  let frontmatterByPath: Record<string, Record<string, unknown>>;

  const inputFor = (parsedInput: string) =>
    makeInputInfo({
      mode: Mode.PropertyList,
      parsedCommand: { parsedInput, isValidated: true },
    });

  const setFiles = (files: TFile[], folders: string[] = []) => {
    const children = [
      ...files,
      ...folders.map((f) => makeMockFolder(f, f, [makeFile(`${f}/Hidden.md`, 99)])),
    ];
    mockVault.getRoot.mockReturnValue(makeMockFolder('', '/', children));
  };

  beforeAll(() => {
    (prepareFuzzySearch as jest.Mock).mockImplementation(substringSearch);
  });

  beforeEach(() => {
    settings = new SwitcherPlusSettings(null);
    mockVault = mock<Vault>();
    mockMetadataCache = mock<MetadataCache>();
    mockApp = mock<App>({ vault: mockVault, metadataCache: mockMetadataCache });
    sut = new PropertyListHandler(mockApp, settings);
    frontmatterByPath = {};

    mockMetadataCache.getFileCache.mockImplementation((file: TFile) => {
      const frontmatter = frontmatterByPath[file.path];
      return frontmatter ? { frontmatter } : {};
    });
  });

  afterAll(() => {
    (prepareFuzzySearch as jest.Mock).mockReset();
  });

  test('getCommandString should return the property list trigger', () => {
    settings.propertyListCommand = '=';
    expect(sut.getCommandString()).toBe('=');
  });

  test('validateCommand should switch to property filter mode', () => {
    const inputInfo = makeInputInfo();
    const cmd = sut.validateCommand(inputInfo, 0, 'book ada', null, null);

    expect(inputInfo.mode).toBe(Mode.PropertyList);
    expect(cmd).toMatchObject({ isValidated: true, index: 0, parsedInput: 'book ada' });
  });

  describe('parseFilter', () => {
    test.each([
      ['', 'type', '', false, ''],
      [null, 'type', '', false, ''],
      ['bo', 'type', 'bo', false, ''],
      ['Book', 'type', 'book', false, ''],
      ['book ', 'type', 'book', true, ''],
      ['  book ada lovelace ', 'type', 'book', true, 'ada lovelace'],
      ['status:done ada', 'status', 'done', true, 'ada'],
      ['status:', 'status', '', false, ''],
      ['"therapy log" ada', 'type', 'therapy log', true, 'ada'],
      ['"therapy lo', 'type', 'therapy lo', false, ''],
      ['"therapy log"', 'type', 'therapy log', false, ''],
      ['kind:"therapy log" x', 'kind', 'therapy log', true, 'x'],
    ])('should parse %p', (text, property, value, isValueComplete, searchText) => {
      expect(PropertyListHandler.parseFilter(text, 'type')).toEqual({
        property,
        value,
        isValueComplete,
        searchText,
      });
    });

    it('should cope with a missing default property', () => {
      expect(PropertyListHandler.parseFilter('book', null).property).toBe('');
    });
  });

  describe('findMatchingValue', () => {
    const filter = (value: string, isValueComplete: boolean) => ({
      property: 'type',
      value,
      isValueComplete,
      searchText: '',
    });

    it('should match any value when none is typed', () => {
      expect(PropertyListHandler.findMatchingValue(['Book'], filter('', false))).toBe(
        'Book',
      );
      expect(PropertyListHandler.findMatchingValue([], filter('', false))).toBeNull();
    });

    it('should match the start of a value that is still being typed', () => {
      expect(
        PropertyListHandler.findMatchingValue(['person', 'Book'], filter('bo', false)),
      ).toBe('Book');
    });

    it('should match a finished value exactly', () => {
      expect(
        PropertyListHandler.findMatchingValue(['bookmark'], filter('book', true)),
      ).toBeNull();
      expect(PropertyListHandler.findMatchingValue(['BOOK'], filter('book', true))).toBe(
        'BOOK',
      );
    });
  });

  describe('getSuggestions', () => {
    it('should return nothing without inputInfo', () => {
      expect(sut.getSuggestions(null)).toEqual([]);
    });

    it('should return nothing when there is no property to filter on', () => {
      settings.propertyFilter.defaultProperty = '';
      setFiles([makeFile('a.md')]);

      expect(sut.getSuggestions(inputFor('book'))).toEqual([]);
      expect(mockVault.getRoot).not.toHaveBeenCalled();
    });

    it('should list notes with the value, most recently edited first', () => {
      const older = makeFile('Older.md', 1);
      const newer = makeFile('Newer.md', 5);
      const person = makeFile('Ada.md', 9);
      const canvas = makeFile('Board.canvas', 9);
      const noStat = makeFile('NoStat.md');
      noStat.stat = undefined;
      setFiles([older, newer, person, canvas, noStat, makeFile('Untyped.md')]);
      frontmatterByPath = {
        'Older.md': { type: 'book' },
        'Newer.md': { type: ['Book'] },
        'Ada.md': { type: 'person' },
        'Board.canvas': { type: 'book' },
        'NoStat.md': { type: 'book' },
      };

      const results = sut.getSuggestions(inputFor('book '));

      expect(results.map((s) => s.file)).toEqual([newer, older, noStat]);
      expect(results[0]).toMatchObject({
        type: SuggestionType.PropertyList,
        item: newer,
        propertyValue: 'Book',
        matchType: MatchType.None,
        match: null,
      });
    });

    it('should leave out archived notes', () => {
      const kept = makeFile('Kept.md');
      const old = makeFile('Old.md');
      setFiles([kept, old]);
      frontmatterByPath = {
        'Kept.md': { type: 'book' },
        'Old.md': { type: 'book', status: 'archived' },
      };
      settings.archive.propertyValue = 'status: archived';

      expect(sut.getSuggestions(inputFor('book ')).map((s) => s.file)).toEqual([kept]);
    });

    it('should leave out excluded folders and ignored files', () => {
      const kept = makeFile('Kept.md');
      const ignored = makeFile('Ignored.md');
      setFiles([kept, ignored], ['Archive']);
      frontmatterByPath = {
        'Kept.md': { type: 'book' },
        'Ignored.md': { type: 'book' },
        'Archive/Hidden.md': { type: 'book' },
      };
      settings.excludeFolders = ['^Archive'];
      settings.excludeObsidianIgnoredFiles = true;
      mockMetadataCache.isUserIgnored.mockImplementation((p) => p === 'Ignored.md');

      const results = sut.getSuggestions(inputFor('book '));

      expect(results.map((s) => s.file)).toEqual([kept]);
    });

    it('should search names first, then aliases, and drop notes that match neither', () => {
      const byName = makeFile('Ada Lovelace.md');
      const byAlias = makeFile('Countess.md');
      const noMatch = makeFile('Babbage.md');
      setFiles([byName, byAlias, noMatch]);
      frontmatterByPath = {
        'Ada Lovelace.md': { type: 'person', aliases: ['Augusta Ada'] },
        'Countess.md': { type: 'person', aliases: ['Lady Ada', 'Ada K'] },
        'Babbage.md': { type: 'person', aliases: ['Charles'] },
      };

      const results = sut.getSuggestions(inputFor('person ada'));
      const byFile = new Map(results.map((s) => [s.file, s]));

      expect(results).toHaveLength(2);
      expect(byFile.get(byName)).toMatchObject({ matchType: MatchType.Basename });
      expect(byFile.get(byName).alias).toBeUndefined();
      expect(byFile.get(byAlias)).toMatchObject({
        matchType: MatchType.Primary,
        alias: 'Ada K',
        matchText: 'Ada K',
      });
    });

    it('should cap the results at the limit setting', () => {
      settings.limit = 2;
      setFiles([makeFile('a.md'), makeFile('b.md'), makeFile('c.md')]);
      frontmatterByPath = {
        'a.md': { type: 'book' },
        'b.md': { type: 'book' },
        'c.md': { type: 'book' },
      };

      expect(sut.getSuggestions(inputFor(''))).toHaveLength(2);
    });
  });

  describe('renderSuggestion', () => {
    let renderAsFileInfoPanelSpy: jest.SpyInstance;
    let renderIndicatorSpy: jest.SpyInstance;

    beforeEach(() => {
      renderAsFileInfoPanelSpy = jest
        .spyOn(Handler.prototype, 'renderAsFileInfoPanel')
        .mockReturnValue(null);
      jest.spyOn(Handler.prototype, 'renderOptionalIndicators').mockReturnValue(null);
      renderIndicatorSpy = jest
        .spyOn(Handler.prototype, 'renderIndicator')
        .mockReturnValue(null);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should not render a null suggestion', () => {
      expect(sut.renderSuggestion(null, null)).toBe(false);
    });

    it('should render the note with its property value', () => {
      const file = makeFile('Book.md');
      const sugg: PropertyListSuggestion = {
        type: SuggestionType.PropertyList,
        file,
        item: file,
        propertyValue: 'book',
        matchType: MatchType.Basename,
        match: null,
      };
      const parentEl = mock<HTMLElement>();

      expect(sut.renderSuggestion(sugg, parentEl)).toBe(true);
      expect(renderAsFileInfoPanelSpy).toHaveBeenCalledWith(
        parentEl,
        ['qsp-suggestion-property'],
        null,
        file,
        MatchType.Basename,
        null,
        true,
      );
      expect(renderIndicatorSpy).toHaveBeenCalledTimes(1);
      expect(renderIndicatorSpy).toHaveBeenCalledWith(
        null,
        ['qsp-property-value-indicator', 'nav-file-tag'],
        null,
        'book',
      );
    });

    it('should render an alias match with the alias indicator', () => {
      const file = makeFile('Countess.md');
      const sugg: PropertyListSuggestion = {
        type: SuggestionType.PropertyList,
        file,
        item: file,
        alias: 'Lady Ada',
        propertyValue: 'person',
        matchType: MatchType.Primary,
        match: null,
      };

      const parentEl = mock<HTMLElement>();
      sut.renderSuggestion(sugg, parentEl);

      expect(renderAsFileInfoPanelSpy).toHaveBeenCalledWith(
        parentEl,
        ['qsp-suggestion-property'],
        'Lady Ada',
        file,
        MatchType.Primary,
        null,
        false,
      );
      expect(renderIndicatorSpy).toHaveBeenCalledWith(
        null,
        ['qsp-alias-indicator'],
        'lucide-forward',
      );
    });
  });

  describe('onChooseSuggestion', () => {
    it('should not handle a null suggestion', () => {
      expect(sut.onChooseSuggestion(null, null)).toBe(false);
    });

    it('should open the note', () => {
      const navigateSpy = jest
        .spyOn(Handler.prototype, 'navigateToLeafOrOpenFile')
        .mockReturnValueOnce();
      const file = makeFile('Book.md');
      const evt = mock<KeyboardEvent>();

      const handled = sut.onChooseSuggestion(
        {
          type: SuggestionType.PropertyList,
          file,
          item: file,
          propertyValue: 'book',
          match: null,
        },
        evt,
      );

      expect(handled).toBe(true);
      expect(navigateSpy).toHaveBeenCalledWith(evt, file, expect.any(String));
      navigateSpy.mockRestore();
    });
  });
});
