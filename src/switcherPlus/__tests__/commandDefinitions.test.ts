import { Chance } from 'chance';
import { SwitcherPlusSettings } from 'src/settings';
import { getCommandDefinitions } from '../commandDefinitions';
import { Mode } from 'src/types';

const chance = new Chance();

describe('getCommandDefinitions', () => {
  let config: SwitcherPlusSettings;

  beforeEach(() => {
    config = new SwitcherPlusSettings(null);
  });

  it('should map each trigger command to its settings key and settings row name', () => {
    const definitions = getCommandDefinitions(config);

    const triggers = definitions
      .filter(({ parserCommand }) => parserCommand.type !== 'none')
      .map(({ commandId, parserCommand }) => [
        commandId,
        parserCommand.settingsTriggerKey,
        parserCommand.settingsTriggerName,
      ]);

    expect(triggers).toEqual([
      ['switcher-plus:open-editors', 'editorListCommand', 'Editor list mode trigger'],
      ['switcher-plus:open-symbols', 'symbolListCommand', 'Symbol list mode trigger'],
      [
        'switcher-plus:open-symbols-active',
        'symbolListActiveEditorCommand',
        'Symbol list mode trigger - Active editor only',
      ],
      [
        'switcher-plus:open-workspaces',
        'workspaceListCommand',
        'Workspace list mode trigger',
      ],
      [
        'switcher-plus:open-headings',
        'headingsListCommand',
        'Headings list mode trigger',
      ],
      [
        'switcher-plus:open-starred',
        'bookmarksListCommand',
        'Bookmarks list mode trigger',
      ],
      ['switcher-plus:open-commands', 'commandListCommand', 'Command list mode trigger'],
      [
        'switcher-plus:open-related-items',
        'relatedItemsListCommand',
        'Related Items list mode trigger',
      ],
      [
        'switcher-plus:open-related-items-active',
        'relatedItemsListActiveEditorCommand',
        'Related Items list mode trigger - Active editor only',
      ],
      ['switcher-plus:open-vaults', 'vaultListCommand', 'Vault list mode trigger'],
      [
        'switcher-plus:open-property-filter',
        'propertyListCommand',
        'Property filter mode trigger',
      ],
    ]);
  });

  it('should read the trigger from its settings key each time it is asked', () => {
    const definitions = getCommandDefinitions(config).filter(
      ({ parserCommand }) => parserCommand.settingsTriggerKey,
    );
    const expected = definitions.map(() => chance.string({ length: 8 }));
    config.propertyFilter.isEnabled = true;

    definitions.forEach(({ parserCommand }, i) => {
      config[parserCommand.settingsTriggerKey] = expected[i];
    });

    expect(definitions.map(({ parserCommand }) => parserCommand.getCommandStr())).toEqual(
      expected,
    );
  });

  it('should give property filter mode no trigger while it is switched off', () => {
    const def = getCommandDefinitions(config).find(
      ({ commandId }) => commandId === 'switcher-plus:open-property-filter',
    );

    config.propertyListCommand = '=';
    config.propertyFilter.isEnabled = false;
    expect(def.parserCommand.getCommandStr()).toBe('');

    config.propertyFilter.isEnabled = true;
    expect(def.parserCommand.getCommandStr()).toBe('=');
  });

  it('should report property filter mode as off until it is switched on', () => {
    const defs = getCommandDefinitions(config);
    const property = defs.find(({ mode }) => mode === Mode.PropertyList);

    config.propertyFilter.isEnabled = false;
    expect(property.isEnabled()).toBe(false);
    config.propertyFilter.isEnabled = true;
    expect(property.isEnabled()).toBe(true);

    // Every upstream mode is always on.
    expect(
      defs.filter((d) => d !== property).every((d) => d.isEnabled === undefined),
    ).toBe(true);
  });

  it('should give Standard mode no trigger', () => {
    const standard = getCommandDefinitions(config).find(
      ({ commandId }) => commandId === 'switcher-plus:open',
    );

    expect(standard.parserCommand).not.toHaveProperty('settingsTriggerKey');
    expect(standard.parserCommand).not.toHaveProperty('settingsTriggerName');
    expect(standard.parserCommand.getCommandStr()).toBe('');
  });
});
