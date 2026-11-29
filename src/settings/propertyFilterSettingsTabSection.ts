import { SettingsTabSection } from './settingsTabSection';
import { SettingDefinitionPage } from 'obsidian';
import { SettingsControlKey } from './switcherPlusSettings';

/**
 * Fork: settings for property filter mode.
 */
export class PropertyFilterSettingsTabSection extends SettingsTabSection {
  getSettingDefinitions(): SettingDefinitionPage<SettingsControlKey>[] {
    const { config } = this;
    const isEnabled = () => config.propertyFilter.isEnabled;

    return [
      {
        type: 'page',
        name: 'Property Filter Mode',
        desc: 'Narrow results to notes whose property has a value.',
        status: this.triggerStatus('propertyListCommand'),
        displayValue: () => (isEnabled() ? config.propertyListCommand : 'Off'),
        items: [
          {
            name: 'Enable property filter mode',
            desc: 'After the trigger, type a value and then your search. With the default property "type", "=book ada" finds notes with type: book whose name or alias matches "ada". Name another property with "=status:done ada", and put a value with spaces in quotes: "=\\"therapy log\\" ada".',
            control: { type: 'toggle', key: 'propertyFilter.isEnabled' },
          },
          this.triggerGroup({
            desc: 'Character that will trigger property filter mode in the switcher',
            visible: isEnabled,
            control: {
              type: 'text',
              key: 'propertyListCommand',
              placeholder: config.propertyListPlaceholderText,
            },
          }),
          {
            name: 'Default property',
            desc: 'The frontmatter property filtered on when the trigger is followed only by a value.',
            visible: isEnabled,
            control: {
              type: 'text',
              key: 'propertyFilter.defaultProperty',
              placeholder: 'type',
            },
          },
        ],
      },
    ];
  }
}
