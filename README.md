# Control OS

Control OS is a fast, modern TV operating system designed for media, gaming, smart controls, and a clean remote-first experience.

## Status

Control OS v0.1 is available as a browser-based TV interface development preview. It includes the home screen, remote navigation, app launcher, search, input selection, and settings.

## Run the preview

From the repository root, start a static server:

```sh
python3 -m http.server 8000 --directory ui
```

In GitHub Codespaces, open forwarded port **8000** from the **Ports** panel. Locally, open `http://localhost:8000/`. The preview runs without a build step or package installation.

Use **↑ ↓ ← →** to move, **Enter** to select, and **Escape** or **Backspace** to go back. In the search field, Backspace edits a query and goes back when the field is empty. Use the on-screen keyboard button to enter a search with directional controls.

The preview uses sample titles, guest and app placeholders, and simulated source selection. Sleep and power actions affect the preview session only.

## Goals

- Fast, responsive TV interface
- Remote-first navigation
- Media playback
- Gaming support
- Smart device controls
- Simple settings and updates
- Clean, distraction-free home experience

## Initial Project Structure

- `ui/` — TV interface and navigation
- `services/` — background services and app-facing functionality
- `system/` — core Control OS system components
- `configs/` — system and build configuration
- `assets/` — branding and interface assets
- `scripts/` — development and build scripts
- `docs/` — architecture and project documentation

## First interface milestone

- Featured titles, recent activity, and an app launcher
- Remote navigation across Home, Apps, Live & Media, Inputs, Gaming, and Settings
- Search, source selection, quick controls, and preview standby and restart
