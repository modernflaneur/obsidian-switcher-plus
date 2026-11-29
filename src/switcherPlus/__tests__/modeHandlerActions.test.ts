import { mock } from 'jest-mock-extended';
import { App, Chooser, TFile } from 'obsidian';
import { ActionRegistry } from 'src/api';
import { HeadingsHandler } from 'src/Handlers';
import { SwitcherPlusSettings } from 'src/settings';
import {
  HandlerRegistry,
  InputInfo,
  ModeHandler,
  RecentGroups,
  SwitcherPlusKeymap,
} from 'src/switcherPlus';
import {
  ActionSuggestion,
  AnySuggestion,
  Mode,
  SuggestionType,
  SwitcherPlus,
} from 'src/types';
import { makeAliasSuggestion, makeFileSuggestion } from '@fixtures';

function makeFile(basename: string): TFile {
  const file = new TFile();
  file.basename = basename;
  return file;
}

describe('ModeHandler action rows', () => {
  let settings: SwitcherPlusSettings;
  let sut: ModeHandler;

  const inputFor = (text: string, mode = Mode.Standard, parsedInput?: string) => {
    const info = new InputInfo(text, mode);
    if (parsedInput !== undefined) {
      info.parsedCommand(mode).parsedInput = parsedInput;
    }
    return info;
  };

  beforeEach(() => {
    HandlerRegistry.reset();
    settings = new SwitcherPlusSettings(null);
    sut = new ModeHandler(mock<App>(), settings, mock<SwitcherPlusKeymap>());
  });

  afterEach(() => {
    ActionRegistry.clear();
  });

  afterAll(() => {
    HandlerRegistry.reset();
  });

  describe('insertActionSuggestions', () => {
    it('should return the same list when no action is registered', () => {
      const results: AnySuggestion[] = [];
      expect(sut.insertActionSuggestions(results)).toBe(results);
    });

    it('should return the same list when no action wants a row', () => {
      ActionRegistry.register({ id: 'a', getLabel: () => null, onChoose: jest.fn() });
      const results: AnySuggestion[] = [];

      expect(sut.insertActionSuggestions(results, inputFor('x'))).toBe(results);
    });

    it('should put rows before and after the results', () => {
      const onChoose = jest.fn();
      ActionRegistry.register({
        id: 'first',
        getLabel: () => 'First',
        position: 'start',
        onChoose,
      });
      ActionRegistry.register({
        id: 'last',
        getLabel: (c) => `New ${c.query}`,
        onChoose,
      });
      const file = makeFileSuggestion(makeFile('Dune'));

      const result = sut.insertActionSuggestions([file], inputFor(' Ada '));

      expect(result).toHaveLength(3);
      expect(result[1]).toBe(file);
      const [first, , last] = result as ActionSuggestion[];
      expect(first).toMatchObject({ type: SuggestionType.Action, label: 'First' });
      expect(last).toMatchObject({ type: SuggestionType.Action, label: 'New Ada' });
      expect(last.item.id).toBe('last');
      expect(last.context).toEqual({
        mode: 'Standard',
        inputText: ' Ada ',
        query: 'Ada',
        resultCount: 1,
        hasExactMatch: false,
      });
    });

    it('should cope with a missing result list', () => {
      ActionRegistry.register({ id: 'a', getLabel: () => 'A', onChoose: jest.fn() });

      expect(sut.insertActionSuggestions(null, inputFor(''))).toHaveLength(1);
    });

    it('should use the current input by default', () => {
      ActionRegistry.register({ id: 'a', getLabel: () => 'A', onChoose: jest.fn() });

      const [row] = sut.insertActionSuggestions([]) as ActionSuggestion[];

      expect(row.context.mode).toBe('Standard');
      expect(row.context.query).toBe('');
    });
  });

  describe('buildActionContext', () => {
    it('should hand over the property filter in property filter mode', () => {
      const info = inputFor('=book Dune', Mode.PropertyList, 'book Dune');

      const ctx = sut.buildActionContext([], info);

      expect(ctx).toEqual({
        mode: 'PropertyList',
        inputText: '=book Dune',
        query: 'Dune',
        propertyFilter: { property: 'type', value: 'book', isValueComplete: true },
        resultCount: 0,
        hasExactMatch: false,
      });
    });

    it('should use the text after the trigger in other modes', () => {
      expect(
        sut.buildActionContext([], inputFor('#intro', Mode.HeadingsList, 'intro')).query,
      ).toBe('intro');
      expect(sut.buildActionContext([], inputFor('#', Mode.HeadingsList)).query).toBe('');
    });

    it('should notice a result whose name or alias equals the query', () => {
      const byName = makeFileSuggestion(makeFile('Dune'));
      const byAlias = makeAliasSuggestion(makeFile('Frank Herbert'), 'herbert');
      const other = makeFileSuggestion(makeFile('Dune Messiah'));

      expect(
        sut.buildActionContext([other, byName], inputFor('dune')).hasExactMatch,
      ).toBe(true);
      expect(sut.buildActionContext([byAlias], inputFor('Herbert')).hasExactMatch).toBe(
        true,
      );
      expect(sut.buildActionContext([other], inputFor('dune')).hasExactMatch).toBe(false);
      expect(sut.buildActionContext([byName], inputFor('')).hasExactMatch).toBe(false);
      expect(
        sut.buildActionContext(
          [{ type: SuggestionType.CommandList } as AnySuggestion],
          inputFor('dune'),
        ).hasExactMatch,
      ).toBe(false);
    });
  });

  it('should add action rows to the results of custom modes', () => {
    ActionRegistry.register({
      id: 'a',
      modes: ['HeadingsList'],
      getLabel: () => 'A',
      onChoose: jest.fn(),
    });
    const getSuggestionsSpy = jest
      .spyOn(HeadingsHandler.prototype, 'getSuggestions')
      .mockReturnValue([]);
    const chooser = mock<Chooser<AnySuggestion>>();

    sut.getSuggestions(
      inputFor('#x', Mode.HeadingsList, 'x'),
      chooser,
      mock<SwitcherPlus>(),
    );

    const rows = chooser.setSuggestions.mock.calls.at(-1)[0];
    expect(rows).toHaveLength(1);
    expect(rows[0].type).toBe(SuggestionType.Action);
    getSuggestionsSpy.mockRestore();
  });

  describe('filterArchivedSuggestions', () => {
    it('should leave the list alone while nothing is archived', () => {
      const results = [makeFileSuggestion(makeFile('a'))];
      expect(sut.filterArchivedSuggestions(results)).toBe(results);
      expect(sut.filterArchivedSuggestions(null)).toBeNull();
    });

    it('should leave out archived notes', () => {
      settings.archive.folders = ['x/Archive'];
      const kept = makeFile('Kept');
      kept.path = 'Kept.md';
      const archived = makeFile('Old');
      archived.path = 'x/Archive/Old.md';
      const keptSugg = makeFileSuggestion(kept);

      expect(
        sut.filterArchivedSuggestions([keptSugg, makeFileSuggestion(archived)]),
      ).toEqual([keptSugg]);
    });
  });

  it('should leave archived notes out of Headings mode results, and out of no other mode', () => {
    settings.archive.folders = ['x/Archive'];
    const kept = makeFile('Kept');
    kept.path = 'Kept.md';
    const archived = makeFile('Old');
    archived.path = 'x/Archive/Old.md';
    const rows = [makeFileSuggestion(kept), makeFileSuggestion(archived)];
    const chooser = mock<Chooser<AnySuggestion>>();
    const headingsSpy = jest
      .spyOn(HeadingsHandler.prototype, 'getSuggestions')
      .mockReturnValue(rows);

    sut.getSuggestions(
      inputFor('#x', Mode.HeadingsList, 'x'),
      chooser,
      mock<SwitcherPlus>(),
    );

    expect(chooser.setSuggestions.mock.calls.at(-1)[0]).toEqual([rows[0]]);

    // Editor mode lists what is open, so an archived note stays.
    const editorSpy = jest
      .spyOn(HandlerRegistry.getInstance().getHandler(Mode.EditorList), 'getSuggestions')
      .mockReturnValue(rows);
    sut.getSuggestions(
      inputFor('edt ', Mode.EditorList, ''),
      chooser,
      mock<SwitcherPlus>(),
    );
    expect(chooser.setSuggestions.mock.calls.at(-1)[0]).toEqual(rows);

    headingsSpy.mockRestore();
    editorSpy.mockRestore();
  });

  describe('getRecentGroupedSuggestions', () => {
    it('should give nothing while the setting is off, in other modes, or with text', () => {
      expect(sut.getRecentGroupedSuggestions('')).toBeNull();

      settings.recentGroups.isEnabled = true;
      expect(sut.getRecentGroupedSuggestions('dune')).toBeNull();

      (sut as unknown as { _inputInfo: InputInfo })._inputInfo = inputFor(
        '#x',
        Mode.HeadingsList,
      );
      expect(sut.getRecentGroupedSuggestions('')).toBeNull();
    });

    it('should list recent notes grouped by day when nothing is typed', () => {
      settings.recentGroups.isEnabled = true;
      const expected = [makeFileSuggestion(makeFile('a'))];
      const spy = jest.spyOn(RecentGroups, 'getSuggestions').mockReturnValue(expected);

      expect(sut.getRecentGroupedSuggestions(null)).toBe(expected);
      spy.mockRestore();
    });
  });
});
