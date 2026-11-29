import {
  App,
  Chooser,
  Component,
  MarkdownRenderer,
  MetadataCache,
  Platform,
  TFile,
  TFolder,
  Vault,
} from 'obsidian';
import { mock, MockProxy } from 'jest-mock-extended';
import { PreviewPane, PreviewPaneSettings } from 'src/switcherPlus';
import { AnySuggestion, SuggestionType } from 'src/types';
import { makeFileSuggestion } from '@fixtures';
import * as Utils from 'src/utils';
import * as UtilsModule from 'src/utils/utils';

type MockEl = MockProxy<HTMLElement> & { created: MockEl[] };

// An element whose create* calls return further mock elements, kept in `created`.
function makeEl(): MockEl {
  const el = mock<HTMLElement>() as MockEl;
  el.created = [];
  const create = () => {
    const child = makeEl();
    el.created.push(child);
    return child;
  };

  (el.createDiv as jest.Mock).mockImplementation(create);
  (el.createSpan as jest.Mock).mockImplementation(create);
  (el.createEl as jest.Mock).mockImplementation(create);
  return el;
}

function makeFile(name: string, extension: string, folder = 'Books', mtime = 0): TFile {
  const file = new TFile();
  file.basename = name;
  file.extension = extension;
  file.name = `${name}.${extension}`;
  file.path = `${folder}/${file.name}`;
  file.parent = { path: folder } as TFolder;
  file.stat = { mtime, ctime: 0, size: 0 };
  return file;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('PreviewPane', () => {
  let mockApp: MockProxy<App>;
  let mockVault: MockProxy<Vault>;
  let mockMetadataCache: MockProxy<MetadataCache>;
  let settings: PreviewPaneSettings;
  let sut: PreviewPane;
  const mockRender = jest.mocked(MarkdownRenderer.render);

  beforeEach(() => {
    mockVault = mock<Vault>();
    mockMetadataCache = mock<MetadataCache>();
    mockApp = mock<App>({ vault: mockVault, metadataCache: mockMetadataCache });
    settings = {
      previewPane: { isEnabled: true, coverProperties: 'cover, banner' },
      propertyIcon: { isEnabled: false, property: 'icon' },
    };
    sut = new PreviewPane(mockApp, settings);
    Platform.isPhone = false;
    mockRender.mockReset();
    mockRender.mockResolvedValue();
    // jest 29's restoreAllMocks also strips module mock implementations, so the
    // Component mock is set up again for each test.
    jest.mocked(Component).mockImplementation(() => mock<Component>());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('isEnabled', () => {
    it('should follow the setting', () => {
      expect(sut.isEnabled).toBe(true);

      settings.previewPane.isEnabled = false;
      expect(sut.isEnabled).toBe(false);
    });

    it('should be off on phones', () => {
      Platform.isPhone = true;
      expect(sut.isEnabled).toBe(false);
    });
  });

  describe('attach and detach', () => {
    it('should add nothing when the pane is off', () => {
      settings.previewPane.isEnabled = false;
      const modalEl = makeEl();

      sut.attach(modalEl);

      expect(sut.isAttached).toBe(false);
      expect(modalEl.createDiv).not.toHaveBeenCalled();
    });

    it('should add nothing without a modal element', () => {
      sut.attach(null);
      expect(sut.isAttached).toBe(false);
    });

    it('should add the pane with its empty state, and remove it again', () => {
      const modalEl = makeEl();

      sut.attach(modalEl);

      expect(sut.isAttached).toBe(true);
      expect(modalEl.createDiv).toHaveBeenCalledWith({ cls: ['qsp-preview'] });
      expect(modalEl.addClass).toHaveBeenCalledWith('qsp-has-preview');

      const paneEl = sut.containerEl as MockEl;
      expect(paneEl.createDiv).toHaveBeenCalledWith({
        cls: ['qsp-preview-empty'],
        text: 'No preview',
      });

      sut.detach();

      expect(sut.isAttached).toBe(false);
      expect(paneEl.remove).toHaveBeenCalled();
      expect(modalEl.removeClass).toHaveBeenCalledWith('qsp-has-preview');
    });
  });

  describe('bindChooser', () => {
    let chooser: Chooser<AnySuggestion>;
    let setSelectedItem: jest.Mock;
    let setSuggestions: jest.Mock;
    let showSpy: jest.SpyInstance;
    const suggs = [makeFileSuggestion(new TFile()), makeFileSuggestion(new TFile())];

    beforeEach(() => {
      setSelectedItem = jest.fn();
      setSuggestions = jest.fn();
      chooser = {
        selectedItem: 1,
        values: suggs,
        suggestions: [],
        setSelectedItem,
        setSuggestions,
        useSelectedItem: jest.fn(),
      };
      showSpy = jest.spyOn(sut, 'showSuggestion').mockReturnValue();
    });

    it('should do nothing without a chooser', () => {
      expect(() => sut.bindChooser(null)).not.toThrow();
    });

    it('should leave the chooser alone while the pane is off or on a phone', () => {
      const originalSelect = setSelectedItem;
      const originalSet = setSuggestions;

      Platform.isPhone = true;
      sut.bindChooser(chooser);
      Platform.isPhone = false;

      settings.previewPane.isEnabled = false;
      sut.bindChooser(chooser);
      settings.previewPane.isEnabled = true;

      expect(chooser.setSelectedItem).toBe(originalSelect);
      expect(chooser.setSuggestions).toBe(originalSet);
    });

    it('should follow the highlighted item once attached', () => {
      sut.bindChooser(chooser);
      const evt = mock<KeyboardEvent>();

      chooser.setSelectedItem(1, evt);
      expect(setSelectedItem).toHaveBeenCalledWith(1, evt);
      expect(showSpy).not.toHaveBeenCalled();

      sut.attach(makeEl());
      chooser.setSelectedItem(1, evt);
      expect(showSpy).toHaveBeenCalledWith(suggs[1]);

      chooser.setSuggestions(suggs);
      expect(setSuggestions).toHaveBeenCalledWith(suggs);
      expect(showSpy).toHaveBeenCalledTimes(2);

      chooser.values = undefined;
      chooser.setSuggestions(null);
      expect(showSpy).toHaveBeenLastCalledWith(null);
    });
  });

  describe('showSuggestion', () => {
    let renderFileSpy: jest.SpyInstance;

    beforeEach(() => {
      sut.attach(makeEl());
      renderFileSpy = jest.spyOn(sut, 'renderFile').mockResolvedValue();
    });

    it('should render each new file once', () => {
      const file = makeFile('Dune', 'md');

      sut.showSuggestion(makeFileSuggestion(file));
      sut.showSuggestion(makeFileSuggestion(file));

      expect(renderFileSpy).toHaveBeenCalledTimes(1);
      expect(renderFileSpy).toHaveBeenCalledWith(file);
    });

    it('should show the empty state for suggestions without a file', () => {
      const emptySpy = jest.spyOn(sut, 'renderEmpty');
      sut.showSuggestion(makeFileSuggestion(makeFile('Dune', 'md')));

      sut.showSuggestion({ type: SuggestionType.CommandList } as AnySuggestion);
      sut.showSuggestion(null);

      expect(emptySpy).toHaveBeenCalledTimes(1);
    });

    it('should log a render failure', async () => {
      const logErrorSpy = jest.spyOn(UtilsModule, 'logError').mockReturnValue();
      renderFileSpy.mockRejectedValueOnce(new Error('boom'));

      sut.showSuggestion(makeFileSuggestion(makeFile('Dune', 'md')));
      await flush();

      expect(logErrorSpy).toHaveBeenCalled();
    });
  });

  describe('renderFile', () => {
    let paneEl: MockEl;

    beforeEach(() => {
      sut.attach(makeEl());
      paneEl = sut.containerEl as MockEl;
      paneEl.createDiv.mockClear();
      paneEl.created.length = 0;
    });

    it('should do nothing when not attached', async () => {
      sut.detach();
      await sut.renderFile(makeFile('Dune', 'md'));
      expect(mockVault.cachedRead).not.toHaveBeenCalled();
    });

    it('should render the header, meta line and the text without frontmatter', async () => {
      const file = makeFile('Dune', 'md', 'Books', Date.now() - 2 * 86400 * 1000);
      const iconSpec = { icon: 'book' };
      jest.spyOn(Utils.SuggestionIcons, 'getIconForFile').mockReturnValue(iconSpec);
      const renderIconSpy = jest
        .spyOn(Utils.SuggestionIcons, 'renderIcon')
        .mockReturnValue(null);
      mockVault.cachedRead.mockResolvedValue('---\ntype: book\n---\n\nA desert planet.');
      mockMetadataCache.getFileCache.mockReturnValue({
        frontmatterPosition: { end: { offset: 20 } },
      } as unknown);

      await sut.renderFile(file);

      const [headerEl, metaEl, bodyEl] = paneEl.created;
      expect(paneEl.empty).toHaveBeenCalled();
      expect(renderIconSpy).toHaveBeenCalledWith(headerEl, iconSpec);
      expect(headerEl.createDiv).toHaveBeenCalledWith({
        cls: ['qsp-preview-title'],
        text: 'Dune',
      });
      expect(paneEl.createDiv).toHaveBeenCalledWith({
        cls: ['qsp-preview-meta'],
        text: `Books · Edited ${PreviewPane.formatRelativeTime(file.stat.mtime, Date.now())}`,
      });
      expect(metaEl).toBeDefined();
      const component = jest.mocked(Component).mock.results.at(-1).value as Component;
      const [app, markdown, el, sourcePath, owner] = mockRender.mock.calls[0];
      expect(app).toBe(mockApp);
      expect(markdown).toBe('A desert planet.');
      expect(el).toBe(bodyEl);
      expect(sourcePath).toBe(file.path);
      expect(owner).toBe(component);
      expect(component.load).toHaveBeenCalled();
    });

    it('should leave out a root folder, a missing date and a missing icon', async () => {
      const file = makeFile('Inbox', 'md', '/');
      file.stat = undefined;
      mockVault.cachedRead.mockResolvedValue('Hello');
      mockMetadataCache.getFileCache.mockReturnValue(null);

      await sut.renderFile(file);

      expect(paneEl.createDiv).toHaveBeenCalledWith({
        cls: ['qsp-preview-meta'],
        text: '',
      });
      expect(mockRender.mock.calls[0][1]).toBe('Hello');
    });

    it('should show an image file as an image', async () => {
      const file = makeFile('Cover', 'png');
      file.parent = null;
      mockVault.getResourcePath.mockReturnValue('app://cover.png');

      await sut.renderFile(file);

      const bodyEl = paneEl.created[2];
      expect(bodyEl.createEl).toHaveBeenCalledWith('img', {
        cls: ['qsp-preview-image'],
        attr: { src: 'app://cover.png', alt: 'Cover.png' },
      });
      expect(mockVault.cachedRead).not.toHaveBeenCalled();
    });

    it('should show only the header for other files', async () => {
      await sut.renderFile(makeFile('Board', 'canvas'));

      expect(mockVault.cachedRead).not.toHaveBeenCalled();
      expect(mockRender).not.toHaveBeenCalled();
    });

    it('should drop a render that a newer one has replaced', async () => {
      let resolveRead: (text: string) => void;
      mockVault.cachedRead.mockReturnValue(
        new Promise((resolve) => {
          resolveRead = resolve;
        }),
      );

      const pending = sut.renderFile(makeFile('Dune', 'md'));
      sut.renderEmpty();
      resolveRead('text');
      await pending;

      expect(mockRender).not.toHaveBeenCalled();
    });

    it('should unload the previous render when the pane changes', async () => {
      mockVault.cachedRead.mockResolvedValue('text');
      await sut.renderFile(makeFile('Dune', 'md'));
      const component = jest.mocked(Component).mock.results.at(-1).value as Component;

      sut.renderEmpty();

      expect(component.load).toHaveBeenCalled();
      expect(component.unload).toHaveBeenCalled();
    });
  });

  test('renderEmpty should do nothing when not attached', () => {
    expect(() => sut.renderEmpty()).not.toThrow();
  });

  describe('excerpt', () => {
    it('should keep short text, without leading blank lines', () => {
      expect(PreviewPane.excerpt('\n\n  Hello')).toBe('Hello');
    });

    it('should cut long text at a line end', () => {
      const line = 'x'.repeat(99) + '\n';
      const text = line.repeat(50);

      const result = PreviewPane.excerpt(text);

      expect(result.endsWith('\n\n…')).toBe(true);
      expect(result.length).toBeLessThanOrEqual(PreviewPane.MAX_PREVIEW_CHARS + 3);
      expect(result.startsWith(line)).toBe(true);
    });

    it('should cut long text without line ends at the limit', () => {
      const result = PreviewPane.excerpt('y'.repeat(5000));

      expect(result).toBe(`${'y'.repeat(PreviewPane.MAX_PREVIEW_CHARS)}\n\n…`);
    });
  });

  describe('formatRelativeTime', () => {
    const format = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    const now = Date.UTC(2026, 10, 29, 12);

    test.each([
      [0, 0, 'second'],
      [-30 * 1000, 0, 'second'],
      [-5 * 60 * 1000, -5, 'minute'],
      [-3 * 3600 * 1000, -3, 'hour'],
      [-86400 * 1000, -1, 'day'],
      [-14 * 86400 * 1000, -2, 'week'],
      [-60 * 86400 * 1000, -2, 'month'],
      [-400 * 86400 * 1000, -1, 'year'],
    ] as Array<[number, number, Intl.RelativeTimeFormatUnit]>)(
      '%p ms should read as %p %s',
      (offset, value, unit) => {
        expect(PreviewPane.formatRelativeTime(now + offset, now)).toBe(
          format.format(value, unit),
        );
      },
    );
  });

  describe('cover picture', () => {
    const coverFile = new TFile();

    beforeEach(() => {
      mockVault.getResourcePath.mockReturnValue('app://cover.png');
    });

    const withFrontmatter = (frontmatter: Record<string, unknown>) =>
      mockMetadataCache.getFileCache.mockReturnValue({
        frontmatter,
      });

    it('should resolve a wikilink cover to a vault file', () => {
      withFrontmatter({ Cover: '![[cover.png|300]]' });
      mockMetadataCache.getFirstLinkpathDest.mockReturnValue(coverFile);
      const file = makeFile('Dune', 'md');

      expect(sut.getCoverSource(file)).toBe('app://cover.png');
      expect(mockMetadataCache.getFirstLinkpathDest).toHaveBeenCalledWith(
        'cover.png',
        file.path,
      );
    });

    it('should fall back to the next property and accept web addresses', () => {
      withFrontmatter({ cover: '', banner: ['https://example.com/b.jpg'] });

      expect(sut.getCoverSource(makeFile('Dune', 'md'))).toBe(
        'https://example.com/b.jpg',
      );
    });

    it('should give nothing for missing files, other file types or no properties', () => {
      withFrontmatter({ cover: 'missing.png', banner: 3 });
      mockMetadataCache.getFirstLinkpathDest.mockReturnValue(null);

      expect(sut.getCoverSource(makeFile('Dune', 'md'))).toBeNull();
      expect(sut.getCoverSource(makeFile('Board', 'canvas'))).toBeNull();

      settings.previewPane.coverProperties = ' , ';
      expect(sut.getCoverSource(makeFile('Dune', 'md'))).toBeNull();

      settings.previewPane.coverProperties = undefined;
      expect(sut.getCoverSource(makeFile('Dune', 'md'))).toBeNull();
    });

    it('should show the cover above the header', async () => {
      sut.attach(makeEl());
      const paneEl = sut.containerEl as MockEl;
      paneEl.created.length = 0;
      jest.spyOn(sut, 'getCoverSource').mockReturnValue('app://cover.png');
      mockVault.cachedRead.mockResolvedValue('');

      await sut.renderFile(makeFile('Dune', 'md'));

      expect(paneEl.createEl).toHaveBeenCalledWith('img', {
        cls: ['qsp-preview-cover'],
        attr: { src: 'app://cover.png', alt: '' },
      });
      expect(paneEl.createEl.mock.invocationCallOrder[0]).toBeLessThan(
        paneEl.createDiv.mock.invocationCallOrder.at(-3),
      );
    });

    test.each([
      ['![[pic.png|300]]', 'pic.png'],
      ['[[folder/pic.png#x]]', 'folder/pic.png'],
      ['![alt](pic.png)', 'pic.png'],
      ['"pic.png"', 'pic.png'],
      [' pic.png ', 'pic.png'],
    ])('linkTarget(%p) should be %p', (value, expected) => {
      expect(PreviewPane.linkTarget(value)).toBe(expected);
    });
  });
});
