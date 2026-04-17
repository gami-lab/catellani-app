# Catellani App

Two-screen mobile-first mission execution app for Catellani drivers with Gamilab voice extraction.

## Run

```sh
npm install
npm run dev
```

Then open `http://localhost:5173/`.

## What It Does

- shows a daily mission carousel
- forces the driver to lock a mission before recording
- records voice updates through the Gamilab browser SDK
- turns extracted speech into either:
  - a normal note
  - a current-step validation
- lets the driver review, edit, confirm, or dismiss pending items
- loads missions and confirmed events from Supabase when runtime config is present
- keeps confirmed mission events cached in browser local storage
- shows a roadmap and update timeline on the second screen

## Documentation

Current documentation lives in [docs/README.md](docs/README.md).

The `docs/` folder contains the source-of-truth documentation for:

- product scope
- runtime architecture
- repo map
- Gamilab integration
- frontend data/state model
- Supabase backend plan
- dispatcher interface plan
