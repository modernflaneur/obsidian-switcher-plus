import { App, TFile } from 'obsidian';
import { FrontMatterParser } from './frontMatterParser';

/** The settings the archive filter reads. */
export interface ArchiveSettings {
  archive: {
    /** Folders whose notes count as archived, e.g. ['x/Archive']. Empty means none. */
    folders: string[];
    /**
     * A property and value that mark a note as archived, written `property: value`,
     * e.g. `status: archived`. Empty means none.
     */
    propertyValue: string;
    /** When true, archived notes are always shown. */
    includeArchived: boolean;
  };
}

/**
 * Fork: archived notes, after Typefold's search panel, which leaves archived notes out
 * of its results and recent list and has an "Include archived" switch. A note is
 * archived when it sits in one of the archive folders, or its property has the archive
 * value. Archived notes are hidden unless the setting includes them, or the user
 * switches them on for the current session (Mod+Shift+A in the switcher). With no
 * archive folder or value set, nothing counts as archived.
 */
export class ArchiveFilter {
  /** The in-switcher switch. Reset every time the switcher opens. */
  static sessionIncludeArchived = false;

  static resetSession(): void {
    ArchiveFilter.sessionIncludeArchived = false;
  }

  static toggleSession(): boolean {
    ArchiveFilter.sessionIncludeArchived = !ArchiveFilter.sessionIncludeArchived;
    return ArchiveFilter.sessionIncludeArchived;
  }

  /** True when an archive folder or value is set. */
  static isConfigured(settings: ArchiveSettings): boolean {
    const { archive } = settings;
    return (
      !!archive &&
      (ArchiveFilter.normalizedFolders(archive.folders).length > 0 ||
        !!ArchiveFilter.parsePropertyValue(archive.propertyValue))
    );
  }

  /** True when archived notes should currently be hidden. */
  static isHiding(settings: ArchiveSettings): boolean {
    return (
      ArchiveFilter.isConfigured(settings) &&
      !settings.archive.includeArchived &&
      !ArchiveFilter.sessionIncludeArchived
    );
  }

  static normalizedFolders(folders: string[]): string[] {
    return (folders ?? [])
      .map((f) => (f ?? '').trim().replace(/^\/+|\/+$/g, ''))
      .filter((f) => f.length > 0);
  }

  /**
   * Splits `property: value` (or `property:value`). Returns null when either side is
   * missing.
   */
  static parsePropertyValue(text: string): { property: string; value: string } | null {
    const index = (text ?? '').indexOf(':');
    if (index === -1) {
      return null;
    }

    const property = text.slice(0, index).trim();
    const value = text
      .slice(index + 1)
      .trim()
      .toLowerCase();

    return property && value ? { property, value } : null;
  }

  /** True when the file counts as archived, whatever the switches say. */
  static isArchived(app: App, settings: ArchiveSettings, file: TFile): boolean {
    if (!file || !settings.archive) {
      return false;
    }

    const path = file.path ?? '';
    const inFolder = ArchiveFilter.normalizedFolders(settings.archive.folders).some(
      (folder) => path.startsWith(`${folder}/`),
    );

    if (inFolder) {
      return true;
    }

    const marker = ArchiveFilter.parsePropertyValue(settings.archive.propertyValue);
    if (marker && file.extension === 'md') {
      const frontmatter = app.metadataCache.getFileCache(file)?.frontmatter;
      return FrontMatterParser.getPropertyValues(frontmatter, marker.property).some(
        (v) => v.toLowerCase() === marker.value,
      );
    }

    return false;
  }

  /** True when the file should be left out of results now. */
  static shouldHide(app: App, settings: ArchiveSettings, file: TFile): boolean {
    return (
      ArchiveFilter.isHiding(settings) && ArchiveFilter.isArchived(app, settings, file)
    );
  }
}
