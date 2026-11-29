# Quick Switcher++ (Brainforest): fork notes

This is a fork of [Quick Switcher++](https://github.com/darlal/obsidian-switcher-plus) by darlal, licensed GPL-3.0 (see `LICENSE`, unchanged). It adds four general features, and four parts of Typefold's search panel brought over whole, that any user can switch on. Every one of them is off by default, so with no settings changed the fork behaves as upstream.

- **Upstream commit started from:** `5ed446e` (refactor: Vault setting should show trigger conflicts), version 6.3.1.
- **Branch:** `brainforest`. `master` stays a clean mirror of upstream.

## Fork identity

| Change | Where | Reason |
| --- | --- | --- |
| Plugin id `switcher-plus-brainforest`, name `Quick Switcher++ (Brainforest)` | `manifest.json` | So Obsidian's updater never replaces the fork with upstream, and both can be installed side by side. |
| On first load with no saved settings, copy `<configDir>/plugins/darlal-switcher-plus/data.json` through the vault adapter | `SwitcherPlusSettings.copySettingsFromOriginalPlugin` in `src/settings/switcherPlusSettings.ts`, called from `updateDataAndLoadSettings` | A user moving from upstream keeps their settings. It uses `vault.configDir`, not a hard-coded `.obsidian`, and does nothing if the fork already has settings or upstream has none. It looks at the fork's own settings again just before writing, so settings that Sync delivers while the original's file is being read are never overwritten. Upstream's settings hold no sign-in token or API key, so nothing secret is copied. |

Switch upstream off before switching the fork on: both register the same commands and both take over the mobile and new-tab launcher buttons.

## 1. Property filter mode

**What it does.** A new mode, like the other trigger modes. After the trigger (default `=`), the first word is a property value and the rest is the search:

| Typed | Finds |
| --- | --- |
| `=` | every note that has the default property (`type`) at all |
| `=bo` | notes whose `type` starts with "bo" (the value is still being typed) |
| `=book ` | notes with `type: book`, most recently edited first |
| `=book dune` | those whose name or alias matches "dune" |
| `=status:done x` | another property, named inline |
| `="therapy log" x` or `=type:"therapy log" x` | a value with spaces |

Matching ignores case. List values match on any item, and a link value such as `[[Folder/Book|Shown]]` matches on its display text (or the note's name). Search covers names and aliases only, not paths, as Typefold's search panel does by default. Excluded folders and Obsidian's excluded files are respected. Each row shows the matching value as a small tag. Enter opens, and the usual keys (⌘Enter new tab, ⌘\ split, ⌘O window, ⌘I insert link) work as in the other file modes.

**How it is switched on.** Settings → Custom mode behaviors → Property Filter Mode → *Enable property filter mode*. While off, the trigger is not registered at all (`getCommandStr` returns `''`), so `=` stays plain text and causes no trigger-conflict warnings. Command: *Open in Property Filter Mode*, offered in the palette (and the ribbon, and `api.open`) only while the mode is on, so a disabled mode can't put `=` into the input. A note whose property is empty (`type: []`) has no value to match or show, so even a bare `=` does not list it.

**Files.** `src/Handlers/propertyListHandler.ts` (new handler: `parseFilter`, `findMatchingValue`, suggestions, render, choose), `src/utils/frontMatterParser.ts` (`getPropertyValues`, `stripWikilink`), `src/settings/propertyFilterSettingsTabSection.ts`, plus wiring in `src/types/sharedTypes.ts` (`Mode.PropertyList = 512`, `SuggestionType.PropertyList`, `PropertyListSuggestion`), `src/switcherPlus/commandDefinitions.ts`, `src/switcherPlus/switcherPlusKeymap.ts` (file-mode keys, trigger instruction), `src/utils/utils.ts` (link insertion, destination file).

**Reason.** Replaces Typefold's "In <type>" filter in Brainforest's planned search panel, in the plugin's own mode/prefix design, and works for any property, not only `type`.

## 2. Icon from a property

**What it does.** Result rows can show an icon before the title, read from a frontmatter property. The value can be a Lucide icon name (`book-open`, drawn with Obsidian's `setIcon`) or an emoji. Unknown names draw nothing. Other plugins can also supply icons (with a colour) through the API, see below; registered resolvers are asked first.

**How it is switched on.** Settings → *Icons from a property* → *Show an icon from a property*; *Icon property* defaults to `icon`.

**Files.** `src/utils/suggestionIcons.ts` (new: resolvers, lookup, render), `Handler.renderFileIcon` in `src/Handlers/handler.ts` (called from `renderAsFileInfoPanel`, so every file-based row gets it, and from the Headings rows). Symbols mode rows show no icon: they all belong to one note., `styles.css`.

**Reason.** Lets results show what a note is at a glance (Typefold's type icon in results, and the "recent" item). The resolver hook means Brainforest can show its types' icons and colours without writing an `icon` property into every note.

Note: Standard mode rows only get icons while *Override Standard mode rendering* is on (the upstream default), because otherwise Obsidian's own switcher draws them.

## 3. Preview pane

**What it does.** A pane beside the results shows the highlighted note: its icon (from feature 2), name, folder, when it was last edited ("Edited 3 days ago", in the user's language), and the start of its text rendered as Markdown (frontmatter left out, cut near 3,000 characters at a line end). Images show as the image. Other files show the header only. It follows the highlight whether it moves by keyboard, mouse or because the list changed. Never shown on phones.

**How it is switched on.** Settings → *Show a preview of the highlighted note*.

**Files.** `src/switcherPlus/previewPane.ts` (new), `src/switcherPlus/switcherPlus.ts` (create, attach on open, detach on close, follow the chooser), `styles.css` (two-column grid on `.prompt.qsp-has-preview`).

**Reason.** Typefold's preview card beside its search results.

## 4. Public API for other plugins

`plugin.api`, typed as `SwitcherPlusApi` in `src/api/index.ts`, with the action types in `src/api/actions.ts`. Both files carry the full typed documentation.

```ts
interface SwitcherPlusApi {
  readonly version: 1;
  registerAction(action: SwitcherPlusAction): () => void;   // returns a disposer
  unregisterAction(id: string): void;
  registerIconResolver(
    resolver: (file: TFile) => string | { icon: string; color?: string } | null | undefined,
  ): () => void;                                            // returns a disposer
  open(options?: { mode?: SwitcherPlusModeName; text?: string }): boolean;
}

interface SwitcherPlusAction {
  id: string;                                   // same id again replaces
  modes?: SwitcherPlusModeName[];               // default ['Standard']; e.g. 'PropertyList'
  getLabel(ctx: SwitcherPlusActionContext): string | null | undefined; // falsy = no row
  icon?: string;                                // Lucide name
  position?: 'start' | 'end' | ((ctx) => 'start' | 'end');            // default 'end'
  onChoose(ctx: SwitcherPlusActionContext, evt: MouseEvent | KeyboardEvent): void | Promise<void>;
}

interface SwitcherPlusActionContext {
  mode: SwitcherPlusModeName;        // 'Standard', 'PropertyList', 'HeadingsList', …
  inputText: string;                 // as typed
  query: string;                     // search text only, trimmed
  propertyFilter?: { property: string; value: string; isValueComplete: boolean };
  resultCount: number;               // other rows
  hasExactMatch: boolean;            // a result's name or matched alias equals the query
}
```

Rows are ordinary suggestions of a new type (`SuggestionType.Action`) inserted before or after the results, in Standard mode (`SwitcherPlusModal.getSuggestions`) and in the custom modes (`ModeHandler.getSuggestions`). They are drawn and run by `StandardExHandler` in any mode. Errors thrown by an action, or a rejected promise from `onChoose`, are logged and never break the switcher. With no action registered nothing changes.

**Files.** `src/api/` (new), `src/main.ts` (`api` property), `src/switcherPlus/modeHandler.ts` (`insertActionSuggestions`, `buildActionContext`), `src/Handlers/standardExHandler.ts` (`renderActionSuggestion`, choose), `src/types/sharedTypes.ts` (`ActionSuggestion`).

**Reason.** Brainforest's "New as…" row (make a note of a chosen type from the typed text) needs a row in the switcher; a general hook lets any plugin add rows instead of a Brainforest-only patch.

## 5. Recent notes grouped by day

**What it does.** With nothing typed in Standard mode, the list shows the most recently edited notes, canvases and Bases, newest first, under the headings Today, Yesterday, Previous 7 days, Previous 30 days, then month and year (counted in calendar days, in the user's language). It keeps to *Excluded folders*, Obsidian's excluded files, archived notes (feature 8) and the existing limit *Max recent files to show* (0 shows none, as in the ungrouped list). As soon as anything is typed, search works as before.

**How it is switched on.** Settings → *Group recent notes by day*. Off: the usual recently opened list.

**Files.** `src/switcherPlus/recentGroups.ts` (new), `ModeHandler.getRecentGroupedSuggestions`, `SwitcherPlusModal.getSuggestions`, `StandardExHandler.renderGroupLabel`, `FileSuggestion.groupLabel`, `styles.css`.

**Reason.** Typefold's `recent` list.

## 6. Cover picture in the preview

**What it does.** The preview pane (feature 3) shows a cover picture above the header, from the first of the named properties that has a value. Accepts `[[pic.png]]`, `![[pic.png|300]]`, `![](pic.png)`, a plain path, or a web address.

**How it is switched on.** It shows only while the preview pane is on. *Preview cover properties* defaults to `cover, banner`; empty means no cover.

**Files.** `PreviewPane.getCoverSource` and `linkTarget` in `src/switcherPlus/previewPane.ts`, `styles.css`.

**Reason.** Typefold's preview card cover.

## 7. Copy a link with Mod+L

**What it does.** ⌘L (Ctrl+L on Windows and Linux) copies a link to the highlighted result, in the vault's link format (wiki or Markdown, as Obsidian is set), and shows "Copied …". The switcher stays open. Headings and symbols copy a link to the heading.

**How it is switched on.** Settings → *Copy a link with Mod+L*. The key is in `copyLink.keys`.

**Files.** `registerCopyLinkBinding` and `copyLinkToSelectedItem` in `src/switcherPlus/switcherPlusKeymap.ts`.

**Reason.** Typefold's `search` panel copy link key.

## 8. Archived notes

**What it does.** A note is archived when it sits in one of the archive folders, or its property has the archive value (for example `status: archived`, ignoring case). Archived notes are left out of Standard mode results, the grouped recent list, property filter mode and Headings mode (which lists notes from the whole vault). Modes that list what the user picked (open editors, bookmarks, related items, one note's symbols) keep everything. ⌘⇧A (Ctrl+Shift+A) in the switcher shows them for this opening and searches again; each new opening hides them again.

**How it is switched on.** Settings → *Archive folders* (a list, e.g. `x/Archive`) and *Archive property value*. Both empty (the default) means nothing is archived and ⌘⇧A is not bound. *Include archived notes* always shows them, and then ⌘⇧A says so instead of switching. Touch-only phones have no key for the in-switcher switch, so there *Include archived notes* in settings is the only way to see them.

**Files.** `src/utils/archiveFilter.ts` (new), `ModeHandler.filterArchivedSuggestions` and `onOpen`, `SwitcherPlusModal.getSuggestions`, `PropertyListHandler`, `registerArchiveToggleBinding` in `src/switcherPlus/switcherPlusKeymap.ts`, `src/settings/generalSettingsTabSection.ts`.

**Reason.** Typefold's `filter` "Include archived" switch.

## Settings added

| Key | Default | Meaning |
| --- | --- | --- |
| `propertyListCommand` | `'='` | Trigger for property filter mode (only active while the mode is on). |
| `propertyFilter.isEnabled` | `false` | Property filter mode on or off. |
| `propertyFilter.defaultProperty` | `'type'` | Property filtered on when only a value is typed. |
| `propertyIcon.isEnabled` | `false` | Icons from a property on or off. |
| `propertyIcon.property` | `'icon'` | Property holding the icon. |
| `previewPane.isEnabled` | `false` | Preview pane on or off. |
| `previewPane.coverProperties` | `'cover, banner'` | Properties read for the preview cover, first with a value wins. |
| `recentGroups.isEnabled` | `false` | Recent notes grouped by day on or off. |
| `copyLink.isEnabled` | `false` | Mod+L copy link on or off. |
| `copyLink.keys` | `Mod` + `l` | The copy link key. |
| `archive.folders` | `[]` | Folders whose notes are archived. |
| `archive.propertyValue` | `''` | `property: value` that marks a note archived. |
| `archive.includeArchived` | `false` | Always show archived notes. |

The preview pane wraps the chooser's methods only while it is on and not on a phone; with it off the chooser is untouched.

The settings version stays `2.0.0`: the new keys are merged over the defaults on load like upstream's own additions, so no data migration is needed.

## What Brainforest needs to call

Register once the layout is ready (either plugin may load first), and remove on unload:

```ts
this.app.workspace.onLayoutReady(() => {
  const api = (this.app as any).plugins.getPlugin('switcher-plus-brainforest')?.api;
  if (api?.version !== 1) return;          // fork missing or a newer, different API

  // "New “Ada” as…": last row, or first when nothing is typed.
  this.register(
    api.registerAction({
      id: 'brainforest:new-as',
      icon: 'file-plus',
      modes: ['Standard', 'PropertyList'],
      getLabel: (ctx) => (ctx.hasExactMatch ? null : ctx.query ? `New “${ctx.query}” as…` : 'New…'),
      position: (ctx) => (ctx.query ? 'end' : 'start'),
      // The switcher has closed; open Brainforest's own type picker, pre-selecting
      // the filtered type in property filter mode.
      onChoose: (ctx) => openNewAsPicker(ctx.query, ctx.propertyFilter?.value),
    }),
  );

  // Each note's type icon and colour from Brainforest's list of types.
  this.register(api.registerIconResolver((file) => typeIconFor(file)));
});
```

- Start page search field: `api.open()`.
- Search within one type: `api.open({ mode: 'PropertyList', text: 'book ' })` (the mode's trigger is put in front of the text), or `api.open({ text: '=book ' })`. Both need property filter mode switched on in the fork's settings; `open` returns `false` for a mode that is switched off.
- If the fork is reloaded while Brainforest runs, its registries start empty; Brainforest re-registers on its next load. Listening for the plugin being re-enabled is left to Brainforest.

## Tests and checks

New tests: `src/Handlers/__tests__/propertyListHandler.test.ts`, `src/switcherPlus/__tests__/propertyFilterMode.test.ts`, `src/settings/__tests__/propertyFilterSettingsTabSection.test.ts`, `src/utils/__tests__/suggestionIcons.test.ts`, `src/switcherPlus/__tests__/previewPane.test.ts`, `src/api/__tests__/actions.test.ts`, `src/api/__tests__/api.test.ts`, `src/switcherPlus/__tests__/modeHandlerActions.test.ts`, `src/switcherPlus/__tests__/recentGroups.test.ts`, `src/utils/__tests__/archiveFilter.test.ts`, plus additions to the existing settings, keymap, handler, utils, command definition and modal tests. Upstream's 99 % coverage threshold still holds.

Run: `npm run lint`, `npm test`, `npx tsc --noEmit`, `npm run check:dts`, `npm run build`.

## Not verified, and left out

- None of this has been run inside Obsidian yet: layout of the preview pane (CSS grid on Obsidian's `.prompt`), the cover picture, the group headings, icon alignment, the clipboard write, and the order of close and choose for action rows are untested on screen.
- Left out from Typefold's panel: a "Title only" switch (property mode always searches names and aliases).
