import {
  ActionSuggestion,
  BookmarksItemInfo,
  MatchType,
  SuggestionType,
} from 'src/types';
import { ActionRegistry } from 'src/api';
import { SuggestionIcons } from 'src/utils';
import { InputInfo } from 'src/switcherPlus';
import { SwitcherPlusSettings } from 'src/settings';
import { StringSearcher } from 'src/search';
import { Handler, StandardExHandler } from 'src/Handlers';
import { mock, MockProxy, mockReset } from 'jest-mock-extended';
import { App, MetadataCache, TFile } from 'obsidian';
import { makeAliasSuggestion, makeFileSuggestion, makeFuzzyMatch } from '@fixtures';
import { Chance } from 'chance';

const chance = new Chance();

describe('standardExHandler', () => {
  let settings: SwitcherPlusSettings;
  let mockApp: MockProxy<App>;
  let sut: StandardExHandler;

  beforeAll(() => {
    mockApp = mock<App>();
    settings = new SwitcherPlusSettings(null);
    sut = new StandardExHandler(mockApp, settings);
  });

  describe('getCommandString', () => {
    it('should return empty string', () => {
      expect(sut.getCommandString()).toBe('');
    });
  });

  test('validateCommand should throw', () => {
    expect(() => sut.validateCommand(null, 0, '', null, null)).toThrow(
      'Method not implemented.',
    );
  });

  test('getSuggestions should throw', () => {
    expect(() => sut.getSuggestions(null)).toThrow('Method not implemented.');
  });

  describe('renderSuggestion', () => {
    it('should not throw an error with a null suggestion', () => {
      expect(() => sut.renderSuggestion(null, null)).not.toThrow();
    });

    it('should render a suggestion with match offsets', () => {
      const mockFile = new TFile();
      const sugg = makeFileSuggestion(mockFile);
      const mockParentEl = mock<HTMLElement>();
      const renderAsFileInfoPanelSpy = jest
        .spyOn(Handler.prototype, 'renderAsFileInfoPanel')
        .mockReturnValueOnce(null);

      sut.renderSuggestion(sugg, mockParentEl);

      expect(renderAsFileInfoPanelSpy).toHaveBeenCalledWith(
        mockParentEl,
        ['qsp-suggestion-file'],
        null,
        sugg.file,
        sugg.matchType,
        sugg.match,
      );

      renderAsFileInfoPanelSpy.mockRestore();
    });

    it('should add a class for downranked suggestions', () => {
      const mockFile = new TFile();
      const alias = chance.word();
      const sugg = makeAliasSuggestion(mockFile, alias);
      sugg.downranked = true;

      const mockParentEl = mock<HTMLElement>();
      const renderAsFileInfoPanelSpy = jest
        .spyOn(Handler.prototype, 'renderAsFileInfoPanel')
        .mockReturnValueOnce(null);

      sut.renderSuggestion(sugg, mockParentEl);

      expect(mockParentEl.addClass).toHaveBeenCalledWith('mod-downranked');
      expect(renderAsFileInfoPanelSpy).toHaveBeenCalledWith(
        mockParentEl,
        ['qsp-suggestion-alias'],
        alias,
        sugg.file,
        sugg.matchType,
        sugg.match,
        false,
      );

      renderAsFileInfoPanelSpy.mockRestore();
    });
  });

  describe('onChooseSuggestion', () => {
    it('should not throw an error with a null suggestion', () => {
      expect(() => sut.onChooseSuggestion(null, null)).not.toThrow();
    });

    it('should navigate to the target file', () => {
      const mockEvt = mock<KeyboardEvent>();
      const navigateToLeafOrOpenFileSpy = jest
        .spyOn(Handler.prototype, 'navigateToLeafOrOpenFile')
        .mockImplementation();

      const sugg = makeFileSuggestion();

      sut.onChooseSuggestion(sugg, mockEvt);

      expect(navigateToLeafOrOpenFileSpy).toHaveBeenCalledWith(
        mockEvt,
        sugg.file,
        expect.any(String),
      );

      navigateToLeafOrOpenFileSpy.mockRestore();
    });
  });

  describe('addPropertiesToStandardSuggestions', () => {
    const mockFile = new TFile();
    const inputInfo = new InputInfo();
    inputInfo.currentWorkspaceEnvList.openWorkspaceFiles = new Set([mockFile]);
    inputInfo.currentWorkspaceEnvList.mostRecentFiles = new Set([mockFile]);
    inputInfo.currentWorkspaceEnvList.fileBookmarks = new Map<TFile, BookmarksItemInfo[]>(
      [[mockFile, []]],
    );

    it('should set extra properties on alias suggestions', () => {
      const sugg = makeAliasSuggestion(mockFile);

      sut.addPropertiesToStandardSuggestions(inputInfo.currentWorkspaceEnvList, sugg);

      expect(sugg).toMatchObject({
        ...sugg,
        matchType: MatchType.Primary,
        matchText: sugg.alias,
        isOpenInEditor: true,
        isRecent: true,
        isBookmarked: true,
      });
    });

    it('should set extra properties on file suggestions', () => {
      const sugg = makeFileSuggestion(mockFile);

      sut.addPropertiesToStandardSuggestions(inputInfo.currentWorkspaceEnvList, sugg);

      expect(sugg).toMatchObject({
        ...sugg,
        matchType: MatchType.Path,
        matchText: mockFile.path,
        isOpenInEditor: true,
        isRecent: true,
        isBookmarked: true,
      });
    });
  });

  describe('collectUnresolvedSuggestions', () => {
    const mockMetadataCache = mock<MetadataCache>();
    const mockSearcher = mock<StringSearcher>();

    beforeEach(() => {
      mockReset(mockMetadataCache);
      mockReset(mockSearcher);
    });

    it('should return a suggestion for each distinct matching unresolved link', () => {
      // the same linktext under multiple sources should produce one suggestion
      mockMetadataCache.unresolvedLinks = {
        'sourceA.md': { 'target one': 1, 'target two': 1 },
        'sourceB.md': { 'target one': 2 },
      };
      mockSearcher.searchWithFallback.mockImplementation((text: string) => ({
        matchType: MatchType.Primary,
        matchText: text,
        match: makeFuzzyMatch(),
      }));

      const results = StandardExHandler.collectUnresolvedSuggestions(
        mockMetadataCache,
        mockSearcher,
        settings,
      );

      expect(results).toHaveLength(2);
      expect(results.map((v) => v.linktext).sort()).toEqual(['target one', 'target two']);
      expect(results.every((v) => v.type === SuggestionType.Unresolved)).toBe(true);
    });

    it('should not return suggestions for unresolved links that do not match the search term', () => {
      mockMetadataCache.unresolvedLinks = {
        'sourceA.md': { 'target one': 1, unrelated: 1 },
      };
      mockSearcher.searchWithFallback.mockImplementation((text: string) => ({
        matchType: text === 'target one' ? MatchType.Primary : MatchType.None,
        matchText: text,
        match: text === 'target one' ? makeFuzzyMatch() : null,
      }));

      const results = StandardExHandler.collectUnresolvedSuggestions(
        mockMetadataCache,
        mockSearcher,
        settings,
      );

      expect(results).toHaveLength(1);
      expect(results[0].linktext).toBe('target one');
    });

    it('should return an empty array when there are no unresolved links', () => {
      mockMetadataCache.unresolvedLinks = {};

      const results = StandardExHandler.collectUnresolvedSuggestions(
        mockMetadataCache,
        mockSearcher,
        settings,
      );

      expect(results).toHaveLength(0);
      expect(mockSearcher.searchWithFallback).not.toHaveBeenCalled();
    });
  });

  describe('action rows', () => {
    const makeActionSugg = (icon?: string): ActionSuggestion => ({
      type: SuggestionType.Action,
      item: { id: 'test:new', icon, getLabel: () => 'New', onChoose: jest.fn() },
      label: 'New “Ada” as…',
      context: {
        mode: 'Standard',
        inputText: 'Ada',
        query: 'Ada',
        resultCount: 0,
        hasExactMatch: false,
      },
      match: null,
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should render the label, with the icon when there is one', () => {
      const renderContentSpy = jest.spyOn(sut, 'renderContent').mockReturnValue(null);
      const renderIconSpy = jest
        .spyOn(SuggestionIcons, 'renderIcon')
        .mockReturnValue(null);
      const parentEl = mock<HTMLElement>();
      const sugg = makeActionSugg('file-plus');

      expect(sut.renderSuggestion(sugg, parentEl)).toBe(true);

      expect(parentEl.addClasses).toHaveBeenCalledWith([
        'mod-complex',
        'qsp-suggestion-action',
      ]);
      expect(renderContentSpy.mock.calls[0][1]).toBe('New “Ada” as…');
      expect(renderIconSpy.mock.calls[0][1]).toEqual({ icon: 'file-plus' });

      renderIconSpy.mockClear();
      sut.renderSuggestion(makeActionSugg(), mock<HTMLElement>());
      expect(renderIconSpy).not.toHaveBeenCalled();
    });

    it('should run the action when chosen', () => {
      const runSpy = jest.spyOn(ActionRegistry, 'run').mockReturnValue();
      const sugg = makeActionSugg();
      const evt = mock<KeyboardEvent>();

      expect(sut.onChooseSuggestion(sugg, evt)).toBe(true);

      const [action, ctx, passedEvt] = runSpy.mock.calls[0];
      expect(action).toBe(sugg.item);
      expect(ctx).toBe(sugg.context);
      expect(passedEvt).toBe(evt);
    });
  });

  describe('renderGroupLabel', () => {
    it('should put the group name first in the row', () => {
      const labelEl = mock<HTMLDivElement>();
      const parentEl = mock<HTMLElement>();
      parentEl.createDiv.mockReturnValue(labelEl);

      expect(sut.renderGroupLabel(parentEl, 'Today')).toBe(labelEl);
      expect(parentEl.addClass).toHaveBeenCalledWith('qsp-has-group-label');
      expect(parentEl.createDiv).toHaveBeenCalledWith({
        cls: ['qsp-group-label'],
        text: 'Today',
      });
      expect(parentEl.prepend).toHaveBeenCalledWith(labelEl);
    });

    it('should do nothing without a label or element', () => {
      const parentEl = mock<HTMLElement>();

      expect(sut.renderGroupLabel(parentEl, undefined)).toBeNull();
      expect(sut.renderGroupLabel(null, 'Today')).toBeNull();
      expect(parentEl.addClass).not.toHaveBeenCalled();
    });
  });
});
