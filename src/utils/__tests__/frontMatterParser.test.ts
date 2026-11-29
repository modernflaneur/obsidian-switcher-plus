import { FrontMatterCache } from 'obsidian';
import { FrontMatterParser } from 'src/utils';

describe('FrontMatterParser', () => {
  describe('getAliases', () => {
    it('should return empty array with falsy input', () => {
      const results = FrontMatterParser.getAliases(null);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should return empty array with missing key', () => {
      const fm: FrontMatterCache = {
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should parse alias key', () => {
      const fm: FrontMatterCache = {
        alias: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse aliases key', () => {
      const fm: FrontMatterCache = {
        aliases: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse string values', () => {
      const fm: FrontMatterCache = {
        aliases: 'one, two ,three',
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(3);
      expect(results).toEqual((fm.aliases as string).split(',').map((val) => val.trim()));
    });

    it('should parse array values', () => {
      const fm: FrontMatterCache = {
        aliases: ['one', 'two   ', 'three'],
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(3);
      expect(results).toEqual((fm.aliases as string[]).map((val) => val.trim()));
    });

    it('should ignore non-string/non-array values', () => {
      const fm: FrontMatterCache = {
        aliases: {},
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should ignore nested non-string values', () => {
      const fm: FrontMatterCache = {
        aliases: ['one', ['two'], 'three'],
        position: null,
      };

      const results = FrontMatterParser.getAliases(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(2);
      expect(results).toEqual(
        (fm.aliases as any[]).filter((val) => typeof val === 'string'),
      );
    });
  });

  describe('getTags', () => {
    it('should return empty array with falsy input', () => {
      const results = FrontMatterParser.getTags(null);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should return empty array with missing key', () => {
      const fm: FrontMatterCache = {
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should parse tag key', () => {
      const fm: FrontMatterCache = {
        tag: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse tags key', () => {
      const fm: FrontMatterCache = {
        tags: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse Tag key (case-insensitive)', () => {
      const fm: FrontMatterCache = {
        Tag: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse TAG key (case-insensitive)', () => {
      const fm: FrontMatterCache = {
        TAG: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse Tags key (case-insensitive)', () => {
      const fm: FrontMatterCache = {
        Tags: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse TAGS key (case-insensitive)', () => {
      const fm: FrontMatterCache = {
        TAGS: 'foo',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(1);
      expect(results[0]).toBe('foo');
    });

    it('should parse string values', () => {
      const fm: FrontMatterCache = {
        tags: 'one, two ,three',
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(3);
      expect(results).toEqual((fm.tags as string).split(',').map((val) => val.trim()));
    });

    it('should parse array values', () => {
      const fm: FrontMatterCache = {
        tags: ['one', 'two   ', 'three'],
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(3);
      expect(results).toEqual((fm.tags as string[]).map((val) => val.trim()));
    });

    it('should ignore non-string/non-array values', () => {
      const fm: FrontMatterCache = {
        tags: {},
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(0);
    });

    it('should ignore nested non-string values', () => {
      const fm: FrontMatterCache = {
        tags: ['one', ['two'], 'three'],
        position: null,
      };

      const results = FrontMatterParser.getTags(fm);

      expect(results).toBeInstanceOf(Array);
      expect(results).toHaveLength(2);
      expect(results).toEqual(
        (fm.tags as any[]).filter((val) => typeof val === 'string'),
      );
    });
  });

  describe('getPropertyValues', () => {
    it('should return an empty array without frontmatter or property', () => {
      expect(FrontMatterParser.getPropertyValues(null, 'type')).toEqual([]);
      expect(FrontMatterParser.getPropertyValues({ type: 'book' }, '')).toEqual([]);
      expect(FrontMatterParser.getPropertyValues({ type: 'book' }, null)).toEqual([]);
    });

    it('should return an empty array when the property is missing', () => {
      expect(FrontMatterParser.getPropertyValues({ status: 'done' }, 'type')).toEqual([]);
    });

    it('should match the property name without regard to case', () => {
      expect(FrontMatterParser.getPropertyValues({ Type: 'Book' }, ' type ')).toEqual([
        'Book',
      ]);
    });

    it('should not split a string on commas', () => {
      expect(
        FrontMatterParser.getPropertyValues({ author: 'Smith, Ada' }, 'author'),
      ).toEqual(['Smith, Ada']);
    });

    it('should read lists, numbers and booleans, and skip empty or other values', () => {
      const fm = { type: ['book', ' ', 3, true, null, { a: 1 }, ''] };

      expect(FrontMatterParser.getPropertyValues(fm, 'type')).toEqual([
        'book',
        '3',
        'true',
      ]);
    });

    it('should read wikilink values', () => {
      const fm = {
        up: ['[[Folder/Reading list#Top]]', '[[Ada|Ada Lovelace]]', '[[Plain]]'],
      };

      expect(FrontMatterParser.getPropertyValues(fm, 'up')).toEqual([
        'Reading list',
        'Ada Lovelace',
        'Plain',
      ]);
    });
  });

  describe('stripWikilink', () => {
    it('should leave text that is not a wikilink alone', () => {
      expect(FrontMatterParser.stripWikilink('book')).toBe('book');
      expect(FrontMatterParser.stripWikilink('[[unclosed')).toBe('[[unclosed');
    });

    it('should use the link target when the display text is blank', () => {
      expect(FrontMatterParser.stripWikilink('[[a/b/Target| ]]')).toBe('Target');
    });
  });
});
