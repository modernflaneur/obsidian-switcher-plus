import {
  PropertyFilterSettingsTabSection,
  SwitcherPlusSettings,
  SwitcherPlusSettingTab,
} from 'src/settings';
import { mock } from 'jest-mock-extended';
import type SwitcherPlusPlugin from 'src/main';
import { getCommandDefinitions } from 'src/switcherPlus/commandDefinitions';
import { App, SettingDefinitionControl, SettingDefinitionPage } from 'obsidian';
import { findSettingByKey, flattenSettingDefinitions } from '@fixtures';

describe('propertyFilterSettingsTabSection', () => {
  let config: SwitcherPlusSettings;
  let sut: PropertyFilterSettingsTabSection;

  beforeEach(() => {
    config = new SwitcherPlusSettings(null);
    const mockPluginSettingTab = mock<SwitcherPlusSettingTab>({
      plugin: mock<SwitcherPlusPlugin>({
        commandDefinitions: getCommandDefinitions(config),
      }),
    });

    sut = new PropertyFilterSettingsTabSection(mock<App>(), mockPluginSettingTab, config);
  });

  it('should return a single page for the section', () => {
    const [page] = sut.getSettingDefinitions();

    expect(page).toEqual(
      expect.objectContaining({ type: 'page', name: 'Property Filter Mode' }),
    );
  });

  it('should show Off as the display value until the mode is switched on', () => {
    const [page] = sut.getSettingDefinitions() as SettingDefinitionPage[];
    const displayValue = page.displayValue as () => string;

    expect(displayValue()).toBe('Off');

    config.propertyFilter.isEnabled = true;
    expect(displayValue()).toBe(config.propertyListCommand);
  });

  it('should flag the page when the trigger conflicts', () => {
    const [page] = sut.getSettingDefinitions() as SettingDefinitionPage[];
    const status = page.status as () => string;

    expect(status()).toBeNull();

    config.propertyFilter.isEnabled = true;
    config.propertyListCommand = config.editorListCommand;
    expect(status()).toBe('warning');
  });

  it('should hide the trigger and property rows while the mode is off', () => {
    const definitions = sut.getSettingDefinitions();
    const trigger = findSettingByKey(definitions, 'propertyListCommand');
    const property = findSettingByKey(definitions, 'propertyFilter.defaultProperty');

    expect(trigger).toEqual(
      expect.objectContaining({ name: 'Property filter mode trigger' }),
    );
    expect((trigger.visible as () => boolean)()).toBe(false);
    expect((property.visible as () => boolean)()).toBe(false);

    config.propertyFilter.isEnabled = true;
    expect((trigger.visible as () => boolean)()).toBe(true);
    expect((property.visible as () => boolean)()).toBe(true);
  });

  it('should define exactly the expected settings', () => {
    const keys = flattenSettingDefinitions(sut.getSettingDefinitions()).map(
      (item) => (item as SettingDefinitionControl).control?.key,
    );

    expect(keys.filter(Boolean)).toEqual([
      'propertyFilter.isEnabled',
      'propertyListCommand',
      'propertyFilter.defaultProperty',
    ]);
  });
});
