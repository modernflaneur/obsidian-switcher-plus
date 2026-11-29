import { ActionRegistry, SwitcherPlusAction, SwitcherPlusActionContext } from 'src/api';
import * as UtilsModule from 'src/utils/utils';

const makeCtx = (overrides?: Partial<SwitcherPlusActionContext>) => ({
  mode: 'Standard' as const,
  inputText: 'Ada',
  query: 'Ada',
  resultCount: 0,
  hasExactMatch: false,
  ...overrides,
});

const makeAction = (overrides?: Partial<SwitcherPlusAction>): SwitcherPlusAction => ({
  id: 'test:new',
  getLabel: (ctx) => `New “${ctx.query}”`,
  onChoose: jest.fn(),
  ...overrides,
});

describe('ActionRegistry', () => {
  let logErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    logErrorSpy = jest.spyOn(UtilsModule, 'logError').mockReturnValue();
  });

  afterEach(() => {
    ActionRegistry.clear();
    logErrorSpy.mockRestore();
  });

  describe('register', () => {
    it('should reject an action without an id, getLabel or onChoose', () => {
      expect(() => ActionRegistry.register(null)).toThrow();
      expect(() => ActionRegistry.register(makeAction({ id: '' }))).toThrow();
      expect(() => ActionRegistry.register(makeAction({ getLabel: null }))).toThrow();
      expect(() => ActionRegistry.register(makeAction({ onChoose: null }))).toThrow();
      expect(ActionRegistry.size).toBe(0);
    });

    it('should replace an action with the same id', () => {
      ActionRegistry.register(makeAction());
      ActionRegistry.register(makeAction({ getLabel: () => 'Second' }));

      expect(ActionRegistry.size).toBe(1);
      expect(ActionRegistry.getRows(makeCtx())[0].label).toBe('Second');
    });

    it('should remove the action through the returned function', () => {
      const dispose = ActionRegistry.register(makeAction());

      dispose();

      expect(ActionRegistry.size).toBe(0);
    });

    it('should not remove a newer action with the same id through an old disposer', () => {
      const dispose = ActionRegistry.register(makeAction());
      ActionRegistry.register(makeAction());

      dispose();

      expect(ActionRegistry.size).toBe(1);
    });

    it('should remove an action by id', () => {
      ActionRegistry.register(makeAction());

      ActionRegistry.unregister('test:new');

      expect(ActionRegistry.size).toBe(0);
    });
  });

  describe('getRows', () => {
    it('should show actions in Standard mode by default only', () => {
      ActionRegistry.register(makeAction());

      expect(ActionRegistry.getRows(makeCtx())).toEqual([
        expect.objectContaining({ label: 'New “Ada”', position: 'end' }),
      ]);
      expect(ActionRegistry.getRows(makeCtx({ mode: 'PropertyList' }))).toEqual([]);
    });

    it('should show actions in the modes they list', () => {
      ActionRegistry.register(makeAction({ modes: ['PropertyList'] }));

      expect(ActionRegistry.getRows(makeCtx())).toEqual([]);
      expect(ActionRegistry.getRows(makeCtx({ mode: 'PropertyList' }))).toHaveLength(1);
    });

    it('should leave out a row whose label is empty', () => {
      ActionRegistry.register(makeAction({ getLabel: () => null }));
      ActionRegistry.register(makeAction({ id: 'b', getLabel: () => '' }));

      expect(ActionRegistry.getRows(makeCtx())).toEqual([]);
    });

    it('should place rows by a fixed or computed position', () => {
      ActionRegistry.register(makeAction({ id: 'a', position: 'start' }));
      ActionRegistry.register(
        makeAction({ id: 'b', position: (ctx) => (ctx.query ? 'end' : 'start') }),
      );
      ActionRegistry.register(
        makeAction({ id: 'c', position: () => 'middle' as 'start' }),
      );

      expect(ActionRegistry.getRows(makeCtx()).map((r) => r.position)).toEqual([
        'start',
        'end',
        'end',
      ]);
      expect(
        ActionRegistry.getRows(makeCtx({ query: '' })).map((r) => r.position),
      ).toEqual(['start', 'start', 'end']);
    });

    it('should log and leave out an action that throws', () => {
      ActionRegistry.register(
        makeAction({
          getLabel: () => {
            throw new Error('boom');
          },
        }),
      );

      expect(ActionRegistry.getRows(makeCtx())).toEqual([]);
      expect(logErrorSpy).toHaveBeenCalled();
    });
  });

  describe('run', () => {
    it('should call onChoose with the context and event', () => {
      const action = makeAction();
      const ctx = makeCtx();
      const evt = {} as KeyboardEvent;

      ActionRegistry.run(action, ctx, evt);

      expect(action.onChoose).toHaveBeenCalledWith(ctx, evt);
      expect(logErrorSpy).not.toHaveBeenCalled();
    });

    it('should log an onChoose that throws', () => {
      const action = makeAction({
        onChoose: () => {
          throw new Error('boom');
        },
      });

      ActionRegistry.run(action, makeCtx(), null);

      expect(logErrorSpy).toHaveBeenCalled();
    });

    it('should log an onChoose whose promise rejects', async () => {
      const action = makeAction({ onChoose: () => Promise.reject(new Error('boom')) });

      ActionRegistry.run(action, makeCtx(), null);
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(logErrorSpy).toHaveBeenCalled();
    });
  });
});
