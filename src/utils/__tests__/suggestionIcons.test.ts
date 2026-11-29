import { App, CachedMetadata, getIcon, MetadataCache, setIcon, TFile } from 'obsidian';
import { mock, MockProxy } from 'jest-mock-extended';
import { PropertyIconSettings, SuggestionIcons } from 'src/utils';
import * as Utils from 'src/utils/utils';

describe('SuggestionIcons', () => {
  let mockApp: MockProxy<App>;
  let mockMetadataCache: MockProxy<MetadataCache>;
  let settings: PropertyIconSettings;
  let file: TFile;

  beforeEach(() => {
    mockMetadataCache = mock<MetadataCache>();
    mockApp = mock<App>({ metadataCache: mockMetadataCache });
    settings = { propertyIcon: { isEnabled: true, property: 'icon' } };
    file = new TFile();
    file.extension = 'md';
  });

  afterEach(() => {
    SuggestionIcons.clearResolvers();
  });

  describe('getIconForFile', () => {
    it('should return null without a file', () => {
      expect(SuggestionIcons.getIconForFile(mockApp, settings, null)).toBeNull();
    });

    it('should read the icon property when the setting is on', () => {
      mockMetadataCache.getFileCache.mockReturnValue({
        frontmatter: { Icon: 'book-open' },
      } as unknown as CachedMetadata);

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toEqual({
        icon: 'book-open',
      });
    });

    it('should ignore the property when the setting is off', () => {
      settings.propertyIcon.isEnabled = false;
      mockMetadataCache.getFileCache.mockReturnValue({
        frontmatter: { icon: 'book-open' },
      } as unknown as CachedMetadata);

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toBeNull();
      expect(mockMetadataCache.getFileCache).not.toHaveBeenCalled();
    });

    it('should ignore files that are not notes, and notes without the property', () => {
      mockMetadataCache.getFileCache.mockReturnValue(null);
      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toBeNull();

      file.extension = 'canvas';
      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toBeNull();
    });

    it('should ask registered resolvers first, in order, and accept strings or specs', () => {
      const first = jest.fn().mockReturnValue(null);
      const second = jest.fn().mockReturnValue({ icon: 'user', color: 'red' });
      SuggestionIcons.addResolver(first);
      SuggestionIcons.addResolver(second);

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toEqual({
        icon: 'user',
        color: 'red',
      });
      expect(first).toHaveBeenCalledWith(file);

      SuggestionIcons.clearResolvers();
      SuggestionIcons.addResolver(() => 'rocket');
      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toEqual({
        icon: 'rocket',
      });
    });

    it('should fall back to the property when resolvers give nothing', () => {
      SuggestionIcons.addResolver(() => ({ icon: '' }));
      mockMetadataCache.getFileCache.mockReturnValue({
        frontmatter: { icon: '📚' },
      } as unknown as CachedMetadata);

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toEqual({
        icon: '📚',
      });
    });

    it('should log and skip a resolver that throws', () => {
      const logErrorSpy = jest.spyOn(Utils, 'logError').mockReturnValueOnce();
      SuggestionIcons.addResolver(() => {
        throw new Error('boom');
      });
      SuggestionIcons.addResolver(() => 'star');

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toEqual({
        icon: 'star',
      });
      expect(logErrorSpy).toHaveBeenCalled();
      logErrorSpy.mockRestore();
    });

    it('should stop asking a resolver once it is removed', () => {
      const resolver = jest.fn().mockReturnValue('star');
      const remove = SuggestionIcons.addResolver(resolver);
      settings.propertyIcon.isEnabled = false;

      remove();

      expect(SuggestionIcons.getIconForFile(mockApp, settings, file)).toBeNull();
      expect(resolver).not.toHaveBeenCalled();
    });
  });

  describe('isEmojiLike', () => {
    test.each([
      ['📚', true],
      ['👩‍💻', true],
      ['★', true],
      ['book', false],
      ['a', false],
      ['1', false],
      ['📚📚📚📚📚', false],
    ])('%p should be %p', (text, expected) => {
      expect(SuggestionIcons.isEmojiLike(text)).toBe(expected);
    });
  });

  describe('renderIcon', () => {
    const mockGetIcon = jest.mocked(getIcon);
    const mockSetIcon = jest.mocked(setIcon);
    let parentEl: MockProxy<HTMLElement>;
    let iconEl: MockProxy<HTMLDivElement>;
    let flairEl: MockProxy<HTMLSpanElement>;

    beforeEach(() => {
      flairEl = mock<HTMLSpanElement>();
      iconEl = mock<HTMLDivElement>({
        style: mock<CSSStyleDeclaration>(),
      });
      iconEl.createSpan.mockReturnValue(flairEl);
      parentEl = mock<HTMLElement>();
      parentEl.createDiv.mockReturnValue(iconEl);
      mockSetIcon.mockClear();
    });

    afterEach(() => {
      mockGetIcon.mockReset();
      mockGetIcon.mockReturnValue(null);
    });

    it('should draw an icon id with setIcon and put it first', () => {
      mockGetIcon.mockReturnValue(mock<SVGSVGElement>());

      const result = SuggestionIcons.renderIcon(parentEl, { icon: 'book-open' });

      expect(result).toBe(iconEl);
      expect(parentEl.createDiv).toHaveBeenCalledWith({
        cls: ['suggestion-icon', 'qsp-file-icon'],
      });
      expect(mockSetIcon).toHaveBeenCalledWith(flairEl, 'book-open');
      expect(parentEl.prepend).toHaveBeenCalledWith(iconEl);
      expect(iconEl.style.setProperty).not.toHaveBeenCalled();
    });

    it('should show an emoji as text, in the given colour', () => {
      const result = SuggestionIcons.renderIcon(parentEl, { icon: '📚', color: 'red' });

      expect(result).toBe(iconEl);
      expect(flairEl.setText).toHaveBeenCalledWith('📚');
      expect(mockSetIcon).not.toHaveBeenCalled();
      expect(iconEl.style.setProperty).toHaveBeenCalledWith(
        '--qsp-file-icon-color',
        'red',
      );
    });

    it('should draw nothing for an unknown icon name', () => {
      expect(SuggestionIcons.renderIcon(parentEl, { icon: 'no-such-icon' })).toBeNull();
      expect(parentEl.createDiv).not.toHaveBeenCalled();
    });

    it('should draw nothing without a parent element', () => {
      expect(SuggestionIcons.renderIcon(null, { icon: '📚' })).toBeNull();
    });
  });
});
