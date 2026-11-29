import { Mode } from 'src/types';
import { SuggestionIconResolver, SuggestionIcons } from 'src/utils';
import { SwitcherPlusModal } from 'src/switcherPlus/switcherPlus';
import type SwitcherPlusPlugin from 'src/main';
import { ActionRegistry, SwitcherPlusAction, SwitcherPlusModeName } from './actions';

export * from './actions';
export type { SuggestionIconResolver, SuggestionIconSpec } from 'src/utils';

/**
 * Fork: the public API of Quick Switcher++ (Brainforest), for other plugins.
 *
 * Reach it through the plugin instance:
 *
 * ```ts
 * const api = app.plugins.plugins['switcher-plus-brainforest']?.api as
 *   | SwitcherPlusApi
 *   | undefined;
 * ```
 *
 * Everything a plugin registers should be removed again in its own onunload, by
 * calling the function the register call returned (for example with
 * `this.register(dispose)`).
 */
export interface SwitcherPlusApi {
  /** Bumped when the shape of this API changes in a way callers must notice. */
  readonly version: 1;

  /**
   * Adds an extra row to the results, see {@link SwitcherPlusAction}.
   * @returns a function that removes the action again
   */
  registerAction(action: SwitcherPlusAction): () => void;

  /** Removes the action with this id, if there is one. */
  unregisterAction(id: string): void;

  /**
   * Supplies icons for result rows (and the preview pane): given a note, return a
   * Lucide icon name, `{ icon, color }`, or null to pass. Resolvers are asked before
   * the icon property setting, and work whether or not that setting is on.
   * @returns a function that removes the resolver again
   */
  registerIconResolver(resolver: SuggestionIconResolver): () => void;

  /**
   * Opens the switcher, optionally in a mode and with text already typed. For
   * example `open({ text: '=book ' })` opens property filter mode on books (when that
   * mode is switched on). With a mode and text, the text follows the mode's trigger:
   * `open({ mode: 'PropertyList', text: 'book' })` types `=book`.
   * @returns false when the switcher can't be opened, or the mode is switched off
   */
  open(options?: { mode?: SwitcherPlusModeName; text?: string }): boolean;
}

/**
 * Builds the API object exposed as `plugin.api`.
 */
export function createSwitcherPlusApi(plugin: SwitcherPlusPlugin): SwitcherPlusApi {
  return {
    version: 1,

    registerAction: (action) => ActionRegistry.register(action),

    unregisterAction: (id) => ActionRegistry.unregister(id),

    registerIconResolver: (resolver) => SuggestionIcons.addResolver(resolver),

    open: (options = {}) => {
      const mode = options.mode ? Mode[options.mode] : Mode.Standard;

      if (typeof mode !== 'number') {
        return false;
      }

      // A mode that is switched off in settings can't be opened, as from the palette.
      const def = plugin.commandDefinitions?.find((d) => d.mode === mode);
      if (def?.isEnabled && !def.isEnabled()) {
        return false;
      }

      const isOpened = SwitcherPlusModal.createAndOpen(plugin.app, plugin, mode);
      const inputEl = plugin.activeModal?.inputEl;

      if (isOpened && inputEl && options.text !== undefined) {
        // The text follows the mode's trigger, so `open({ mode: 'PropertyList',
        // text: 'book' })` searches that mode instead of replacing the trigger.
        const trigger =
          mode === Mode.Standard ? '' : (def?.parserCommand.getCommandStr() ?? '');
        inputEl.value = options.text.startsWith(trigger)
          ? options.text
          : trigger + options.text;
        inputEl.dispatchEvent(new Event('input'));
      }

      return isOpened;
    },
  };
}
