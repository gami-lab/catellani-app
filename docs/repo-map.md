# Repo Map

## Root

```text
repo-root/
  docs/
  public/
  supabase/
  src/
  index.html
  local-config.example.js
  package.json
```

## Root Files

- `index.html`
  - HTML shell
  - loads the Gamilab SDK from CDN
  - loads `local-config.js`
  - defines the two-screen DOM structure
- `package.json`
  - Vite-only dev/build/preview scripts
- `local-config.example.js`
  - example runtime config hook for local overrides
- `Catellani Programme semaines.xlsx`
  - spreadsheet reference used to shape realistic mock missions

## `docs/`

Current implementation and planning documentation.

## `public/`

- `local-config.js`
  - runtime config file served by Vite
  - contains Supabase project values and can be extended with portal overrides

## `supabase/`

- `README.md`
  - Supabase setup overview for the app
- `sql/001_catellani_app_schema.sql`
  - core tables, indexes, triggers, and RLS setup
- `sql/002_catellani_app_rpc.sql`
  - app-facing RPC functions for load, event upsert/delete, and step completion

## `src/js/`

```text
src/js/
  main.js
  app/
  bootstrap/
  features/
  shared/
  ui/render/
```

### `src/js/main.js`

The thinnest possible entry point. Calls `startApp()`.

### `src/js/app/`

- `config.js`
  - storage keys
  - default portal
  - runtime override merge
- `dom.js`
  - one place for DOM selectors
- `state.js`
  - creates the initial in-memory state

### `src/js/bootstrap/`

- `startApp.js`
  - composition root
  - recording lifecycle
  - event bindings
  - mission locking
  - init sequence

### `src/js/features/gami/`

- `createGamiController.js`
  - waits for SDK availability
  - attaches SDK listeners
  - updates transcript / extraction status

### `src/js/features/mission/`

- `demoData.js`
  - mission fixtures
- `missionSelectors.js`
  - derived mission/step lookups
- `missionEventModel.js`
  - extraction normalization and mission-event creation
- `missionEventQueue.js`
  - state updates, pending/confirmed event handling, step completion

### `src/js/features/navigation/`

- `createNavigation.js`
  - swipe navigation between the two screens

### `src/js/shared/`

- `storage.js`
  - local storage persistence for confirmed mission events
- `utils.js`
  - formatting and safety helpers

### `src/js/ui/render/`

- `createRenderer.js`
  - root rendering orchestration
- `templates.js`
  - HTML string templates for cards, roadmap, and timeline items

## `src/styles/`

```text
src/styles/
  main.css
  tokens.css
  base.css
  layout.css
  components.css
  animations.css
```

Responsibilities:

- `main.css`
  - imports all style layers
- `tokens.css`
  - design tokens
- `base.css`
  - resets and default element styling
- `layout.css`
  - shell and screen layout
- `components.css`
  - detailed visual components
- `animations.css`
  - motion states such as transcript flashing
