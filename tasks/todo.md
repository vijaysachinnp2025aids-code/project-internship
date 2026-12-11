# NoteFlow Build Tasks

- [x] Add owner-authenticated real-time note sync using Socket.IO and Promise acknowledgements.

- [x] Task 1: Create monorepo foundation
  - Acceptance: Vite client and Express server start, health endpoint returns 200.
  - Verify: install dependencies and run both builds.
- [x] Task 2: Add authentication
  - Acceptance: register/login/logout/refresh/profile flows work and are user-scoped.
  - Verify: auth integration tests pass.
- [x] Task 3: Add notes and organization APIs
  - Acceptance: notes, folders, tags, search, filters, trash, restore, and ownership checks work.
  - Verify: API integration tests pass.
- [x] Task 4: Build responsive dashboard
  - Acceptance: grid/list, search, filters, sidebar, stats, and note cards work.
  - Verify: focused UI test and browser screenshot pass.
- [x] Task 5: Build note editor
  - Acceptance: rich-text controls, folder/tag fields, 1-second autosave, and note actions work.
  - Verify: editor component test and browser flow pass.
- [x] Task 6: Add smart features
  - Acceptance: summary, sharing, export, reminders, and theme persist or fail gracefully.
  - Verify: feature tests and browser smoke pass.
- [x] Task 7: Finalize quality
  - Acceptance: tests, lint, accessibility, docs, Docker, and CI configuration exist.
  - Verify: full test/build commands pass.
