# Calendar System

A comprehensive calendar management system for the Open Coding Society platform, providing event scheduling, issue tracking, CS Pathway task management, and threaded discussions.

## Overview

The Calendar System is a full-featured dashboard that integrates:
- **FullCalendar** for visual event management
- **Event Management** with priority levels, groups, and breaks
- **Issue Tracking** with kanban boards and list views
- **CS Pathway Tasks** synced from user gameplay progress
- **Threaded Discussions** for issue comments and replies

## Architecture

### Source Structure

```
_projects/systems/calendar/
├── README.md                   # This file
├── Makefile                    # Build and deploy configuration (auto-generated)
├── index.md                    # Main calendar page
├── js/                         # JavaScript modules
│   ├── CalendarData.js        # School calendar data + date utilities
│   ├── EventBuilder.js        # Event construction helpers
│   ├── CalendarApi.js         # Backend API communication
│   ├── CalendarUI.js          # DOM rendering + modals
│   ├── calendar.js            # Main orchestrator
│   └── CalendarTests.js       # Test suite
├── sass/                      # Stylesheets
│   └── main.scss             # Calendar styles (theme-aware)
└── docs/                      # Documentation
    └── ARCHITECTURE.md       # Detailed module documentation
```

### Distribution

When built via `make build`, files are copied to:
- **JavaScript**: `assets/js/projects/calendar/` (first)
- **SASS**: `_sass/projects/calendar/` (second)
- **CSS**: `assets/css/projects/calendar/` (third)
- **Page**: `navigation/projects/calendar/index.md`

Registered projects are published before Jekyll starts, so the page can be detected by the home card.

**Note**: All distribution files are in `.gitignore` and regenerated during builds.

### Load Order

The calendar JavaScript modules are loaded via `_includes/calendar.html` in this order:

1. `CalendarData.js` — School calendar data + date utilities
2. `EventBuilder.js` — Event construction helpers
3. `CalendarApi.js` — Backend communication + error types
4. `CalendarUI.js` — DOM rendering + modals
5. `calendar.js` — Main orchestrator

### Interface Layer

**`_includes/calendar.html` is NOT part of this project:**
- It's the **interface layer** between sprint pages and the calendar system
- Source lives in [courses/_includes/calendar.html](../courses/_includes/calendar.html);
  the courses manifest publishes it to `_includes/calendar.html`
- Used by `_layouts/sprint.html` to provide "Sync to Calendar" UI
- Loads deployed calendar JS modules from `assets/js/projects/calendar/`
- **Belongs to the courses/sprint system** - it's a consumer of this calendar API

**Architecture Flow:**
```
Sprint Pages (_layouts/sprint.html)
  ↓
Interface Layer (_includes/calendar.html)
  ↓
Calendar System (this project)
  ├─ JS Modules (assets/js/projects/calendar/)
  ├─ Styles (_sass/projects/calendar/)
  └─ Backend API (Spring Boot)
```

For detailed module documentation, see [ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Features

The page (`index.md`, run by [CalendarViews.js](js/CalendarViews.js)) only shows events; nothing on it changes them.

### Main calendar and Personal calendar
- **Main calendar**, for everyone, signed in or not: the main events from `GET /api/calendar/public/events`, plus the school holidays from `_data/school_calendar.yml`.
  - Main events are the entries an Admin made main (Spring's `is_main`), and breaks, with only their public fields.
  - Signed in, it also shows the older shared entries without an owner (from `GET /api/calendar/events`), which signed-in accounts always saw. The old page let anyone signed in save those, so they never go public; saving one on the admin page makes it a main event.
- **Personal calendar**, once signed in: the account's own items from `GET /api/calendar/personal/events` (CS Pathway game tasks, appointments, Messages scheduling), plus the issues it wrote (`author`) that have a due date.
- **Two buttons:** signed out, only "Main calendar" shows. Signed in, it's "Main calendar" and "Personal calendar". Spring decides who sees what: the page never receives anyone else's personal items.
- **Who changes what:**
  - Admins add, edit and delete main events on the admin page (`/admin`, Calendar tab).
  - Personal items come from the tools that make them, and only their owner can change them (Spring checks).
- On a phone the calendar shows FullCalendar's list view.

### Filter
- One **Filter** button (an `ocs__popover`) opens a panel over the calendar:
  - a search box;
  - **What to show** (Source, Type);
  - **Course or group**;
  - **Dates** (From, To).
- Changes apply at once. The button shows how many filters are on, **Clear filters** resets them, and Esc or Done closes the panel.
- Options that can't match in the current view are disabled; for example, Issues and CS Pathway on the main calendar.
- A group also matches events of its course (the event's period).
- On a phone the panel is a sheet along the bottom of the screen.
- It works with the keyboard: Enter opens it, Tab moves through it, and Esc closes it and returns focus to the button.

### Event window
- Clicking an event opens a `<dialog>` with its date, course or group, and description.
- The description's `Linked doc:` line ([CalendarDocLinks.js](js/CalendarDocLinks.js)) is shown as a link, and its `Alert:` line ([CalendarAlerts.js](js/CalendarAlerts.js)) is taken out.
- The rest goes through `slackToHtml` and [CalendarSafeHtml.js](js/CalendarSafeHtml.js) (DOMPurify; escaped if DOMPurify didn't load). Titles stay FullCalendar's own text.

### Removed from this page
The CS Pathway, Issues and Threads tabs, the add, edit and break buttons, and the old filter rows. Their Spring APIs are unchanged; CS Pathway tasks and owned issues now show on the Personal calendar. Doc pages' "Add to Calendar" button went with the add window.

### Tests
`node --test _projects/systems/calendar/tests/` checks:
- the views and every filter option (`views.test.mjs`);
- the event window's safe text, alert line and Slack formatting.

## Theme System

The calendar uses CSS custom properties from `user-preferences.js` for theme consistency:

- `--pref-bg-color`, `--pref-text-color`
- `--pref-font-family`, `--pref-font-size`
- `--pref-accent-color`, `--pref-selection-color`
- `--panel`, `--panel-mid`, `--bg-0` through `--bg-3`
- `--text`, `--text-strong`, `--text-muted`
- `--accent`, `--ui-border`

Priority colors also use CSS custom properties:
- `--priority-p0` (Critical - Red)
- `--priority-p1` (High - Orange)
- `--priority-p2` (Medium - Yellow)
- `--priority-p3` (Low - Green)

## Development

### Building

```bash
# First-time setup: generate Makefiles for all registered projects
make generate-makefiles

# Build calendar project (from workspace root)
make -C _projects/systems/calendar build

# Or build all registered projects
make build-registered-projects

# Watch for changes (auto-rebuild)
make -C _projects/systems/calendar watch

# Clean distribution files (removes page and assets)
make -C _projects/systems/calendar clean
```

**Note**: 
- Direct project builds (`make -C _projects/systems/calendar build`) require the Makefile to exist
- `make dev` automatically generates Makefiles for all dev projects, so manual generation is only needed for standalone builds
- Project pages deploy to `_posts/projects/` directory (not version controlled)
- Jekyll watches `_posts/` and automatically triggers incremental rebuilds when pages change
- The page is copied LAST in the build chain to ensure all JS/CSS assets are ready first

### Dev Mode Control

Add `:dev` suffix in `_projects/.makeprojects` to control dev mode behavior:

**With `:dev`** (`systems/calendar:dev`):
- Auto-builds during `make dev`
- Auto-rebuilds on file changes
- Calendar available at `/calendar`

**Without `:dev`** (`systems/calendar`):
- Only builds during `make build` or explicit project build
- Calendar page NOT present during `make dev`
- Use for production-only features or when developing other systems

### Testing

The `CalendarTests.js` file contains comprehensive test suites for all calendar modules. Run tests by loading the test page or including the test script.

### Adding Features

## Page Deployment

The calendar page is deployed to `/calendar` via:
1. **Source**: `_projects/systems/calendar/index.md`
2. **Build**: The project publisher copies it to `navigation/projects/calendar/index.md`.
3. **Jekyll**: Builds the page with the `opencsplus` layout.

The old `/student/calendar` and `/student/calendar/v2` addresses redirect to
`/calendar`, preserving query parameters and fragments when JavaScript is enabled.
The home page's Calendar card appears only when the project is published.

The page requires:
- `permalink: /calendar` for the URL path
- `tailwind: true` for utility classes
- `active_tab: calendar` for sidebar highlighting
- Scripts loaded via `_includes/calendar.html`

## Backend Integration

The calendar communicates with the Spring Boot backend at:
- **Events**: `/api/calendar/events`
- **Issues**: `/api/Comment/issue`
- **Threads**: `/api/Comment/reply`
- **Groups**: `/api/Group`

All API calls use the `fetchOptions` configuration from `/assets/js/api/config.js` for authentication and CORS handling.

## Page Integration

The calendar is used on:
- `/calendar` (main calendar page)
- Embedded in other dashboards via `_includes/calendar.html`

The page uses the `opencsplus` layout and requires:
- `tailwind: true` for utility classes
- `active_tab: calendar` for sidebar highlighting

## Contributing

When modifying the calendar system:
1. Edit source files in `_projects/systems/calendar/`
2. Run `make build` to distribute changes
3. Test thoroughly across all tabs (Calendar, CS Pathway, Issues, Threads)
4. Ensure theme compatibility (test dark/light/sepia modes)
5. Update this README if adding new features

## Related Files

- **Layo Source**: `_projects/systems/calendar/calendar.md`
- **Page Build**: `navigation/calendar.md` (generated).html`
- **Include**: `_includes/calendar.html`
- **Page**: `navigation/calendar.md`
- **SASS Import**: `_sass/open-coding/_main.scss`
- **School Calendar Data**: `_data/school_calendar.yml`
