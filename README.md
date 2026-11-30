# Route Backend Mastery — Interactive Course Platform

A zero-dependency local Node.js Learning Management System (LMS) built to organize a 49-day (7-week) Backend Engineering study schedule across Weeks 4–20 (272 video lessons, 7 progressive projects, assignments, and micro-tasks).

## Features

- **49-Day Structured Roadmap**: Day-by-day study schedule grouping lessons into focused daily sessions (~3.5–4 hours/day) across 7 standalone backend projects.
- **HTTP Range Video Player**: Native HTML5 video streaming (`206 Partial Content`) served directly from local course directories with playback speed controls (`1x`, `1.25x`, `1.5x`, `2x`).
- **Automatic Playback Resume**: Saves the exact playback timestamp (`videoPositions`) to `localStorage` and `progress.json` every few seconds, on pause/seek, and when closing the player or browser tab, automatically resuming where you left off.
- **One-Click VS Code Launcher**: Opens each lesson's target project or exercise folder directly in Visual Studio Code (`POST /api/open-vscode` with `vscode://` fallback).
- **Progress, Notes & Session Timer**: Tracks completed lessons, project readiness gates, per-lesson markdown notes/code snippets, and daily study time with dark/light theme toggle and RTL Arabic UI.

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended; uses built-in `node:http`, `node:fs`, `node:path`, `node:child_process`)
- Expected parent workspace layout (`../` relative to `course-platform/`): local course video directories (`week4`–`week20`), `Assignments/`, and project folders (`01-filevault-api` through `07-shopnest-nest`).

### Run Locally

```bash
cd course-platform
npm start
```

Or on Windows, double-click `start-platform.bat`.

Then open [http://127.0.0.1:4500](http://127.0.0.1:4500).
