import { App } from 'obsidian';
import { mock } from 'jest-mock-extended';
import { SwitcherPlusSettings } from 'src/settings';
import { Mode } from 'src/types';
import { getCommandDefinitions } from '../commandDefinitions';
import { HandlerRegistry } from '../handlerRegistry';
import { InputInfo } from '../inputInfo';
import { InputParser } from '../inputParser';

describe('property filter mode parsing', () => {
  const parse = (config: SwitcherPlusSettings, text: string): InputInfo => {
    const definitions = getCommandDefinitions(config);
    HandlerRegistry.reset();
    HandlerRegistry.initialize(mock<App>(), config, definitions);

    const parser = new InputParser(HandlerRegistry.getInstance(), config, definitions);
    const info = new InputInfo(text);
    parser.parseInputForMode(info, null, null);

    return info;
  };

  afterAll(() => {
    HandlerRegistry.reset();
  });

  it('should leave "=" to Standard mode while property filter mode is off', () => {
    const config = new SwitcherPlusSettings(null);

    expect(parse(config, '=book ada').mode).toBe(Mode.Standard);
  });

  it('should enter property filter mode on the trigger once it is switched on', () => {
    const config = new SwitcherPlusSettings(null);
    config.propertyFilter.isEnabled = true;

    const info = parse(config, '=book ada');

    expect(info.mode).toBe(Mode.PropertyList);
    expect(info.parsedCommand().parsedInput).toBe('book ada');
  });

  it('should honour the escape character', () => {
    const config = new SwitcherPlusSettings(null);
    config.propertyFilter.isEnabled = true;

    const info = parse(config, '!=book');

    expect(info.mode).toBe(Mode.Standard);
    expect(info.cleanInput).toBe('=book');
  });
});
