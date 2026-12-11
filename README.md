# NoteFlow

NoteFlow is a MERN smart-notes workspace for organizing notes, folders, tags, reminders, sharing, exports, and live note updates across the owner's signed-in sessions.

## Run locally

```bash
cd frontend
npm install
npm run dev
```

```bash
cd backend
npm install
npm start
```

Environment settings live in the project-root `.env` (ignored by Git). Set `MONGO_URI` to your MongoDB connection string to enable accounts, persistent data, and real-time collaboration. Allow your development IP in MongoDB Atlas Network Access. Generate distinct `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` values of at least 32 characters; the backend refuses to start without them. Without MongoDB, the unauthenticated frontend demo remains available.

Socket.IO authenticates with the short-lived access token, checks note ownership before joining a room, sanitizes saved rich text, and rejects stale revisions instead of overwriting newer edits. Public share links remain read-only. This syncs whole-note revisions; it is not character-by-character co-editing.

## Commands

```bash
# frontend
npm run dev
npm run build
npm test
npm run lint

# backend
npm test
npm start
```
