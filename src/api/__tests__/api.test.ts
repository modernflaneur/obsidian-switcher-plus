import { mock, MockProxy } from 'jest-mock-extended';
import { App } from 'obsidian';
import type SwitcherPlusPlugin from 'src/main';
import { ActionRegistry, createSwitcherPlusApi, SwitcherPlusApi } from 'src/api';
import { SwitcherPlusModal } from 'src/switcherPlus/switcherPlus';
import { Mode, SwitcherPlus } from 'src/types';
import { SuggestionIcons } from 'src/utils';

describe('createSwitcherPlusApi', () => {
  let mockPlugin: MockProxy<SwitcherPlusPlugin>;
  let sut: SwitcherPlusApi;
  let createAndOpenSpy: jest.SpyInstance;

  beforeEach(() => {
    mockPlugin = mock<SwitcherPlusPlugin>({ app: mock<App>(), activeModal: null });
    sut = createSwitcherPlusApi(mockPlugin);
    createAndOpenSpy = jest
      .spyOn(SwitcherPlusModal, 'createAndOpen')
      .mockReturnValue(true);
  });

  afterEach(() => {
    createAndOpenSpy.mockRestore();
    ActionRegistry.clear();
    SuggestionIcons.clearResolvers();
  });

  it('should report its version', () => {
    expect(sut.version).toBe(1);
  });

  it('should register and remove actions', () => {
    const dispose = sut.registerAction({
      id: 'test:a',
      getLabel: () => 'A',
      onChoose: jest.fn(),
    });
    expect(ActionRegistry.size).toBe(1);

    dispose();
    expect(ActionRegistry.size).toBe(0);

    sut.registerAction({ id: 'test:b', getLabel: () => 'B', onChoose: jest.fn() });
    sut.unregisterAction('test:b');
    expect(ActionRegistry.size).toBe(0);
  });

  it('should register icon resolvers', () => {
    const addResolverSpy = jest.spyOn(SuggestionIcons, 'addResolver');
    const resolver = () => 'book';

    const dispose = sut.registerIconResolver(resolver);

    expect(addResolverSpy).toHaveBeenCalledWith(resolver);
    expect(typeof dispose).toBe('function');
    addResolverSpy.mockRestore();
  });

  describe('open', () => {
    it('should open in Standard mode by default', () => {
      expect(sut.open()).toBe(true);
      expect(createAndOpenSpy).toHaveBeenCalledWith(
        mockPlugin.app,
        mockPlugin,
        Mode.Standard,
      );
    });

    it('should open in a named mode', () => {
      sut.open({ mode: 'HeadingsList' });
      expect(createAndOpenSpy).toHaveBeenCalledWith(
        mockPlugin.app,
        mockPlugin,
        Mode.HeadingsList,
      );
    });

    it('should refuse an unknown mode', () => {
      expect(sut.open({ mode: 'Nope' as 'Standard' })).toBe(false);
      expect(createAndOpenSpy).not.toHaveBeenCalled();
    });

    it('should type the given text into the switcher', () => {
      const inputEl = mock<HTMLInputElement>();
      mockPlugin.activeModal = mock<SwitcherPlus>({ inputEl });

      sut.open({ text: '=book ' });

      expect(inputEl.value).toBe('=book ');
      expect(inputEl.dispatchEvent).toHaveBeenCalledTimes(1);
      expect(inputEl.dispatchEvent.mock.calls[0][0].type).toBe('input');
    });

    it('should not type text when the switcher did not open', () => {
      const inputEl = mock<HTMLInputElement>();
      mockPlugin.activeModal = mock<SwitcherPlus>({ inputEl });
      createAndOpenSpy.mockReturnValue(false);

      expect(sut.open({ text: 'x' })).toBe(false);
      expect(inputEl.dispatchEvent).not.toHaveBeenCalled();
    });
  });
});
