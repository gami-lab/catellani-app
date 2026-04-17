# Frontend Architecture

## Runtime Composition

The app is composed in `src/js/bootstrap/startApp.js`.

The entry point is intentionally thin:

- `src/js/main.js`
  - imports `startApp()`
  - runs it once

`startApp()` wires together:

- runtime config
- DOM bindings
- app state
- Gamilab SDK controller
- mission event queue
- swipe navigation
- renderer

## Startup Sequence

On boot:

1. DOM is queried through `queryDom()`
2. app state is created through `createAppState()`
3. renderer is created
4. mission event queue is created
5. navigation helpers are created
6. button and gesture handlers are bound
7. the first render runs
8. the app tries to boot the Gamilab SDK

Key file:

- `src/js/bootstrap/startApp.js`

## Module Responsibilities

### `src/js/app/`

- `config.js`
  - static runtime constants
  - portal defaults
  - storage keys
  - swipe threshold
- `state.js`
  - in-memory state factory
- `dom.js`
  - DOM lookup registry

### `src/js/features/gami/`

- `createGamiController.js`
  - waits for the external SDK
  - attaches event listeners
  - syncs transcript / extraction state into app state

### `src/js/features/supabase/`

- `createSupabaseSync.js`
  - creates the Supabase client when runtime config is present
  - loads missions and confirmed events through RPC
  - syncs confirmed events and step completion back to Supabase

### `src/js/features/mission/`

- `demoData.js`
  - current seeded mission dataset
- `missionSelectors.js`
  - reads active mission, selected step, mission title, next step, etc.
- `missionEventModel.js`
  - normalizes portal output
  - builds mission events from transcript + extraction
  - contains the completion heuristic
- `missionEventQueue.js`
  - applies pending/confirmed event behavior
  - performs manual completion
  - advances step selection
  - persists confirmed events

### `src/js/features/navigation/`

- `createNavigation.js`
  - handles pointer/touch swipes
  - switches between recorder and tasks screens
  - respects navigation lock zones such as the mission carousel

### `src/js/ui/render/`

- `createRenderer.js`
  - renders mission header, roadmap, timeline, transcript, pending cards, tabs, and active screen
- `templates.js`
  - pure string template builders for cards and roadmap items

### `src/js/shared/`

- `storage.js`
  - confirmed-event persistence through local storage
- `utils.js`
  - formatting, status pills, safe SDK reads, and string normalization

## Rendering Model

Rendering is explicit and state-driven, but not reactive in a framework sense.

The renderer exposes targeted methods such as:

- `render()`
- `renderRecordingState()`
- `renderTranscript()`
- `renderPendingMissionEvents()`
- `renderConfirmedMissionEvents()`
- `syncMissionCarousel()`

This is a manual but predictable rendering model suited to a focused app with a small runtime surface.

## Event Flow

```mermaid
flowchart TD
  mic["Record button"] --> sdk["Gamilab SDK"]
  sdk --> state["App state"]
  state --> candidate["missionEventModel"]
  candidate --> pending["pendingMissionEvents"]
  pending --> confirm["Confirm / dismiss / edit"]
  confirm --> queue["missionEventQueue"]
  queue --> mission["Mission / step state"]
  queue --> storage["localStorage"]
  mission --> render["Renderer"]
  storage --> render
```

## Mission Locking

Mission locking is an important UX rule implemented in `startApp.js` and rendered in `createRenderer.js`.

Behavior:

- scrolling the carousel previews missions while unlocked
- tapping a mission card locks it
- once locked, recording is enabled
- the lock can be released through the small bottom control

This keeps the voice flow scoped and reduces ambiguity.

## Notes On `missionEventQueue.js`

`missionEventQueue.js` is responsible for pending-event review, step targeting, manual completion, and confirmed-event persistence.

Through voice, only:

- note events
- completion events

reach the app.

## Styling Layers

Styles are split into layered CSS files:

- `src/styles/main.css`
  - imports the other style files
- `tokens.css`
  - CSS custom properties
- `base.css`
  - reset and global primitives
- `layout.css`
  - app shell, viewport, screen layout, task board, center stage
- `components.css`
  - mission cards, roadmap, buttons, transcript, pending cards, timeline cards
- `animations.css`
  - visual motion and flashing states

The layout is mobile-first. Wider breakpoints enhance spacing rather than redefine the app.

## Public Runtime Config

The app loads `public/local-config.js` before the module entry.

Current use:

- runtime override hook through `window.GAMILAB_DEBUG_CONFIG`
- Supabase publishable config values are present there as environment-specific runtime values

Current runtime behavior:

- the app consumes Supabase at runtime when project config is present
- the same global override object can also override the portal config
