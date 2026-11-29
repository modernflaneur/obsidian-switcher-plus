import { App, MetadataCache, TFile } from 'obsidian';
import { mock, MockProxy } from 'jest-mock-extended';
import { ArchiveFilter, ArchiveSettings } from 'src/utils';

function makeFile(path: string, extension = 'md'): TFile {
  const file = new TFile();
  file.path = path;
  file.extension = extension;
  return file;
}

describe('ArchiveFilter', () => {
  let mockApp: MockProxy<App>;
  let mockMetadataCache: MockProxy<MetadataCache>;
  let settings: ArchiveSettings;

  beforeEach(() => {
    mockMetadataCache = mock<MetadataCache>();
    mockApp = mock<App>({ metadataCache: mockMetadataCache });
    settings = { archive: { folders: [], propertyValue: '', includeArchived: false } };
    ArchiveFilter.resetSession();
  });

  it('should count nothing as archived until a folder or value is set', () => {
    expect(ArchiveFilter.isConfigured(settings)).toBe(false);
    expect(ArchiveFilter.isConfigured({ archive: undefined })).toBe(false);
    expect(ArchiveFilter.isHiding(settings)).toBe(false);
    expect(ArchiveFilter.shouldHide(mockApp, settings, makeFile('x/Archive/a.md'))).toBe(
      false,
    );
  });

  it('should treat notes in an archive folder as archived', () => {
    settings.archive.folders = [' /x/Archive/ ', '', null];

    expect(ArchiveFilter.isConfigured(settings)).toBe(true);
    expect(ArchiveFilter.isArchived(mockApp, settings, makeFile('x/Archive/a.md'))).toBe(
      true,
    );
    expect(ArchiveFilter.isArchived(mockApp, settings, makeFile('x/Archived.md'))).toBe(
      false,
    );
    expect(ArchiveFilter.isArchived(mockApp, settings, null)).toBe(false);
    expect(ArchiveFilter.isArchived(mockApp, { archive: undefined }, makeFile('a'))).toBe(
      false,
    );
  });

  it('should treat notes with the archive property value as archived', () => {
    settings.archive.propertyValue = 'Status: Archived';
    mockMetadataCache.getFileCache.mockReturnValue({
      frontmatter: { status: ['active', 'archived'] },
    });

    expect(ArchiveFilter.isArchived(mockApp, settings, makeFile('a.md'))).toBe(true);
    expect(
      ArchiveFilter.isArchived(mockApp, settings, makeFile('a.canvas', 'canvas')),
    ).toBe(false);

    mockMetadataCache.getFileCache.mockReturnValue(null);
    expect(ArchiveFilter.isArchived(mockApp, settings, makeFile('b.md'))).toBe(false);
  });

  test.each([
    ['status: archived', { property: 'status', value: 'archived' }],
    ['status:Done', { property: 'status', value: 'done' }],
    ['status:', null],
    [': archived', null],
    ['archived', null],
    [null, null],
  ])('parsePropertyValue(%p)', (text, expected) => {
    expect(ArchiveFilter.parsePropertyValue(text)).toEqual(expected);
  });

  it('should stop hiding when the setting or the session switch includes archived notes', () => {
    settings.archive.folders = ['x/Archive'];
    const file = makeFile('x/Archive/a.md');

    expect(ArchiveFilter.shouldHide(mockApp, settings, file)).toBe(true);

    expect(ArchiveFilter.toggleSession()).toBe(true);
    expect(ArchiveFilter.shouldHide(mockApp, settings, file)).toBe(false);

    ArchiveFilter.resetSession();
    settings.archive.includeArchived = true;
    expect(ArchiveFilter.shouldHide(mockApp, settings, file)).toBe(false);
  });
});
