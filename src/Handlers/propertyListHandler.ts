import { sortSearchResults, TFile, WorkspaceLeaf } from 'obsidian';
import { InputInfo, ParsedCommand } from 'src/switcherPlus';
import { Handler } from './handler';
import { Searcher, StringSearcher } from 'src/search';
import {
  ArchiveFilter,
  FrontMatterParser,
  matcherFnForRegExList,
  walkVaultTree,
} from 'src/utils';
import {
  AnySuggestion,
  MatchType,
  Mode,
  PropertyListSuggestion,
  SearchResultWithFallback,
  SessionOpts,
  SuggestionType,
} from 'src/types';

/**
 * What the text after the property filter trigger asks for.
 */
export interface PropertyFilterQuery {
  /** The frontmatter property to filter on. */
  property: string;
  /** The value typed for it, lower case. Empty means "any value". */
  value: string;
  /**
   * True once the value is followed by a space. A finished value must match a note's
   * value exactly; one still being typed matches values that start with it.
   */
  isValueComplete: boolean;
  /** The rest of the input, searched against note names and aliases. */
  searchText: string;
}

/**
 * Fork: property filter mode. After the mode trigger (default `=`, off until switched
 * on in settings), the first word is a property value and the rest is the search:
 *
 * - `=book ada` notes whose default property (`type`) is `book`, matching "ada"
 * - `=status:done ada` the same for another property
 * - `="therapy log" ada` quotes for a value with spaces, also `=type:"therapy log"`
 * - `=bo` while the value is still being typed, values starting with "bo"
 * - `=` every note that has the default property at all
 *
 * With no search text the notes are listed most recently edited first.
 */
export class PropertyListHandler extends Handler<PropertyListSuggestion> {
  getCommandString(_sessionOpts?: SessionOpts): string {
    return this.settings?.propertyListCommand;
  }

  validateCommand(
    inputInfo: InputInfo,
    index: number,
    filterText: string,
    _activeSuggestion: AnySuggestion,
    _activeLeaf: WorkspaceLeaf,
  ): ParsedCommand {
    inputInfo.mode = Mode.PropertyList;

    const cmd = inputInfo.parsedCommand(Mode.PropertyList);
    cmd.index = index;
    cmd.parsedInput = filterText;
    cmd.isValidated = true;

    return cmd;
  }

  /**
   * Splits the text typed after the trigger into property, value and search text.
   * @param  {string} text the text after the mode trigger
   * @param  {string} defaultProperty the property used when none is named
   * @returns PropertyFilterQuery
   */
  static parseFilter(text: string, defaultProperty: string): PropertyFilterQuery {
    const input = (text ?? '').trimStart();
    let property = defaultProperty ?? '';
    let rest = input;

    // An unquoted name directly followed by a colon names the property.
    const propMatch = /^([^\s:"]+):/.exec(rest);
    if (propMatch) {
      property = propMatch[1];
      rest = rest.slice(propMatch[0].length);
    }

    let value: string;
    let afterValue: string;

    if (rest.startsWith('"')) {
      const closeIndex = rest.indexOf('"', 1);

      if (closeIndex === -1) {
        // Still typing inside the quotes.
        value = rest.slice(1);
        afterValue = '';
      } else {
        value = rest.slice(1, closeIndex);
        afterValue = rest.slice(closeIndex + 1);
      }
    } else {
      const spaceIndex = rest.search(/\s/);
      value = spaceIndex === -1 ? rest : rest.slice(0, spaceIndex);
      afterValue = spaceIndex === -1 ? '' : rest.slice(spaceIndex);
    }

    const isValueComplete = /^\s/.test(afterValue);

    return {
      property: property.trim(),
      value: value.trim().toLowerCase(),
      isValueComplete,
      searchText: afterValue.trim(),
    };
  }

  /**
   * Returns the first of a note's values for the property that passes the filter, or
   * null when none does.
   * @param  {string[]} values the note's values for the property
   * @param  {PropertyFilterQuery} filter
   * @returns string | null
   */
  static findMatchingValue(values: string[], filter: PropertyFilterQuery): string | null {
    const { value, isValueComplete } = filter;

    const found = values.find((v) => {
      const lower = v.toLowerCase();

      if (!value.length) {
        return true;
      }

      return isValueComplete ? lower === value : lower.startsWith(value);
    });

    return found ?? null;
  }

  getSuggestions(inputInfo: InputInfo): PropertyListSuggestion[] {
    let suggestions: PropertyListSuggestion[] = [];

    if (inputInfo) {
      const { settings } = this;
      const filter = PropertyListHandler.parseFilter(
        inputInfo.parsedCommand(Mode.PropertyList)?.parsedInput,
        settings.propertyFilter.defaultProperty,
      );

      if (!filter.property.length) {
        return suggestions;
      }

      const searcher = Searcher.create(filter.searchText);
      const { metadataCache, vault } = this.app;

      walkVaultTree([vault.getRoot()], {
        shouldExcludeFolder: matcherFnForRegExList(settings.excludeFolders),
        onFile: (file) => {
          if (file.extension !== 'md') {
            return;
          }

          const isUserIgnored =
            settings.excludeObsidianIgnoredFiles &&
            metadataCache.isUserIgnored(file.path);
          if (isUserIgnored || ArchiveFilter.shouldHide(this.app, settings, file)) {
            return;
          }

          const frontmatter = metadataCache.getFileCache(file)?.frontmatter;
          const values = FrontMatterParser.getPropertyValues(
            frontmatter,
            filter.property,
          );
          const propertyValue = PropertyListHandler.findMatchingValue(values, filter);

          if (propertyValue === null) {
            return;
          }

          const sugg = this.createSuggestion(
            inputInfo,
            searcher,
            file,
            propertyValue,
            FrontMatterParser.getAliases(frontmatter),
          );

          if (sugg) {
            suggestions.push(sugg);
          }
        },
      });

      if (searcher.hasSearchTerm) {
        sortSearchResults(suggestions);
      } else {
        // Nothing to rank by, so the most recently edited notes come first.
        const mtime = (sugg: PropertyListSuggestion) => sugg.file.stat?.mtime ?? 0;
        suggestions.sort((a, b) => mtime(b) - mtime(a));
      }

      suggestions = Handler.applyResultLimit(suggestions, settings.limit);
    }

    return suggestions;
  }

  /**
   * Builds the suggestion for a note that passed the property filter, or returns null
   * if there is search text and neither the note's name nor any alias matches it.
   */
  createSuggestion(
    inputInfo: InputInfo,
    searcher: StringSearcher,
    file: TFile,
    propertyValue: string,
    aliases: string[],
  ): PropertyListSuggestion | null {
    let result: SearchResultWithFallback = {
      matchType: MatchType.None,
      match: null,
    };
    let alias: string = undefined;

    if (searcher.hasSearchTerm) {
      // Names only, as Typefold's search does by default: the note's name first,
      // then its aliases. Paths are not searched here.
      result = searcher.searchWithFallback(file.basename);

      if (!result.match) {
        for (const candidate of aliases) {
          const match = searcher.executeSearch(candidate);

          if (match && (!result.match || match.score > result.match.score)) {
            result = { matchType: MatchType.Primary, matchText: candidate, match };
            alias = candidate;
          }
        }
      } else {
        result.matchType = MatchType.Basename;
      }

      if (!result.match) {
        return null;
      }
    }

    const sugg: PropertyListSuggestion = {
      type: SuggestionType.PropertyList,
      file,
      item: file,
      propertyValue,
      ...result,
    };

    if (alias !== undefined) {
      sugg.alias = alias;
    }

    Handler.updateWorkspaceEnvListStatus(inputInfo.currentWorkspaceEnvList, sugg);

    return sugg;
  }

  renderSuggestion(sugg: PropertyListSuggestion, parentEl: HTMLElement): boolean {
    let handled = false;

    if (sugg) {
      const { file, matchType, match, alias, propertyValue } = sugg;

      this.renderAsFileInfoPanel(
        parentEl,
        ['qsp-suggestion-property'],
        alias ?? null,
        file,
        matchType,
        match,
        !alias,
      );

      const flairContainerEl = this.renderOptionalIndicators(parentEl, sugg);
      this.renderIndicator(
        flairContainerEl,
        ['qsp-property-value-indicator', 'nav-file-tag'],
        null,
        propertyValue,
      );

      if (alias) {
        this.renderIndicator(flairContainerEl, ['qsp-alias-indicator'], 'lucide-forward');
      }

      handled = true;
    }

    return handled;
  }

  onChooseSuggestion(
    sugg: PropertyListSuggestion,
    evt: MouseEvent | KeyboardEvent,
  ): boolean {
    let handled = false;

    if (sugg) {
      const { file } = sugg;

      this.navigateToLeafOrOpenFile(
        evt,
        file,
        `Unable to open file from PropertyListSuggestion ${file.path}`,
      );

      handled = true;
    }

    return handled;
  }
}
