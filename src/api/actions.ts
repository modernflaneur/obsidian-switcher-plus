import { logError } from 'src/utils';
import type { Mode } from 'src/types';

/**
 * The name of a switcher mode, as a stable string: 'Standard', 'PropertyList',
 * 'HeadingsList', 'EditorList', and so on (the keys of the Mode enum).
 */
export type SwitcherPlusModeName = keyof typeof Mode;

/**
 * What the switcher shows when an action is asked for its row.
 */
export interface SwitcherPlusActionContext {
  /** The mode the switcher is in. */
  mode: SwitcherPlusModeName;
  /** Everything typed in the input, as it is. */
  inputText: string;
  /**
   * The search text alone, trimmed: without the mode trigger and, in property filter
   * mode, without the property filter. For "=book Dune" this is "Dune".
   */
  query: string;
  /** In property filter mode, the filter typed before the search text. */
  propertyFilter?: {
    property: string;
    /** Lower case, as matched. Empty when no value has been typed yet. */
    value: string;
    /** False while the value is still being typed (no space after it yet). */
    isValueComplete: boolean;
  };
  /** How many other results the list has. */
  resultCount: number;
  /**
   * True when a result is a note whose name (or a matched alias) equals the query,
   * ignoring case. Useful for offering "New …" only when the note doesn't exist yet.
   */
  hasExactMatch: boolean;
}

/**
 * An extra row another plugin adds to the switcher's results. Register it with
 * `app.plugins.plugins['switcher-plus-brainforest'].api.registerAction(action)`.
 *
 * Example, a "New as…" row that hands the typed name to the caller's own type picker:
 *
 * ```ts
 * const api = app.plugins.plugins['switcher-plus-brainforest']?.api;
 * const dispose = api?.registerAction({
 *   id: 'brainforest:new-as',
 *   icon: 'file-plus',
 *   modes: ['Standard', 'PropertyList'],
 *   getLabel: (ctx) => (ctx.query && !ctx.hasExactMatch ? `New “${ctx.query}” as…` : null),
 *   position: (ctx) => (ctx.query ? 'end' : 'start'),
 *   onChoose: (ctx) => openTypePicker(ctx.query, ctx.propertyFilter?.value),
 * });
 * this.register(() => dispose?.());
 * ```
 */
export interface SwitcherPlusAction {
  /** Unique id. Registering a second action with the same id replaces the first. */
  id: string;
  /**
   * The modes the row appears in. Defaults to ['Standard'].
   */
  modes?: SwitcherPlusModeName[];
  /**
   * The row's text for the current input. Return null, undefined or '' to leave the
   * row out this time. Called on every keystroke, so keep it cheap.
   */
  getLabel(ctx: SwitcherPlusActionContext): string | null | undefined;
  /** Icon id for the row (Lucide name, as for Obsidian's setIcon). */
  icon?: string;
  /** Where the row goes: before or after the results. Defaults to 'end'. */
  position?: 'start' | 'end' | ((ctx: SwitcherPlusActionContext) => 'start' | 'end');
  /**
   * Runs when the row is chosen (Enter or click). The switcher has already closed. A
   * returned promise is awaited and a rejection logged.
   */
  onChoose(
    ctx: SwitcherPlusActionContext,
    evt: MouseEvent | KeyboardEvent,
  ): void | Promise<void>;
}

/** A row produced by an action for one input. */
export interface ActionRow {
  action: SwitcherPlusAction;
  label: string;
  position: 'start' | 'end';
}

/**
 * Fork: keeps the actions other plugins registered and works out their rows.
 */
export class ActionRegistry {
  private static actions = new Map<string, SwitcherPlusAction>();

  /**
   * @returns a function that removes the action again
   */
  static register(action: SwitcherPlusAction): () => void {
    if (!action?.id || typeof action.getLabel !== 'function') {
      throw new Error('Switcher++: an action needs an id and a getLabel function');
    }

    if (typeof action.onChoose !== 'function') {
      throw new Error('Switcher++: an action needs an onChoose function');
    }

    ActionRegistry.actions.set(action.id, action);

    return () => {
      if (ActionRegistry.actions.get(action.id) === action) {
        ActionRegistry.actions.delete(action.id);
      }
    };
  }

  static unregister(id: string): void {
    ActionRegistry.actions.delete(id);
  }

  static clear(): void {
    ActionRegistry.actions.clear();
  }

  static get size(): number {
    return ActionRegistry.actions.size;
  }

  /**
   * The rows the registered actions want for this input, in registration order. An
   * action that throws is logged and left out.
   */
  static getRows(ctx: SwitcherPlusActionContext): ActionRow[] {
    const rows: ActionRow[] = [];

    for (const action of ActionRegistry.actions.values()) {
      const modes = action.modes ?? ['Standard'];
      if (!modes.includes(ctx.mode)) {
        continue;
      }

      try {
        const label = action.getLabel(ctx);

        if (label) {
          const position =
            typeof action.position === 'function'
              ? action.position(ctx)
              : (action.position ?? 'end');

          rows.push({ action, label, position: position === 'start' ? 'start' : 'end' });
        }
      } catch (error) {
        logError(`Switcher++: action "${action.id}" failed to give its row`, error);
      }
    }

    return rows;
  }

  /**
   * Runs an action's onChoose, logging a throw or a rejected promise.
   */
  static run(
    action: SwitcherPlusAction,
    ctx: SwitcherPlusActionContext,
    evt: MouseEvent | KeyboardEvent,
  ): void {
    const fail = (error: unknown) =>
      logError(`Switcher++: action "${action.id}" failed`, error);

    try {
      const result = action.onChoose(ctx, evt);

      if (result instanceof Promise) {
        result.catch(fail);
      }
    } catch (error) {
      fail(error);
    }
  }
}
