const { Server } = require('socket.io');
const sanitizeHtml = require('sanitize-html');
const { z } = require('zod');
const verifyAccessToken = require('./utils/accessToken');
const getJwtSecrets = require('./config/jwt');
const Folder = require('./models/Folder');

const joinSchema = z.object({ noteId: z.string().regex(/^[a-f\d]{24}$/i) });
const updateSchema = z.object({
  noteId: z.string().regex(/^[a-f\d]{24}$/i),
  expectedVersion: z.number().int().nonnegative(),
  title: z.string().trim().min(1).max(200).optional(),
  content: z.string().max(100_000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  color: z.enum(['cream', 'blue', 'yellow', 'green', 'pink']).optional(),
  isPinned: z.boolean().optional(),
  isArchived: z.boolean().optional(),
  folderId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  reminderAt: z.string().datetime().nullable().optional(),
}).strict().refine(input =>
  ['title', 'content', 'tags', 'color', 'isPinned', 'isArchived', 'folderId', 'reminderAt'].some(key => Object.hasOwn(input, key)),
);

function acknowledge(callback, response) {
  if (typeof callback === 'function') callback(response);
}

function publicNote(note) {
  return typeof note.toObject === 'function' ? note.toObject() : note;
}

function createNoteSocketServer(httpServer, {
  NoteModel = require('./models/Note'),
  FolderModel = Folder,
  accessSecret = getJwtSecrets().access,
} = {}) {
  const io = new Server(httpServer, {
    cors: {
      origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(','),
      credentials: true,
    },
    maxHttpBufferSize: 110_000,
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token, accessSecret);
      if (typeof payload.sub !== 'string' || !payload.sub) return next(new Error('Invalid access token'));
      socket.data.userId = payload.sub;
      socket.data.tokenExpiresAt = payload.exp ? payload.exp * 1000 : Infinity;
      next();
    } catch {
      next(new Error('Invalid or expired access token'));
    }
  });

  io.on('connection', (socket) => {
    const expiresIn = socket.data.tokenExpiresAt - Date.now();
    const expiryTimer = Number.isFinite(expiresIn)
      ? setTimeout(() => socket.disconnect(true), Math.max(0, expiresIn))
      : null;
    expiryTimer?.unref();
    socket.once('disconnect', () => clearTimeout(expiryTimer));

    socket.on('note:join', async (input, callback) => {
      const parsed = joinSchema.safeParse(input);
      if (!parsed.success) {
        return acknowledge(callback, { success: false, message: 'Invalid note id' });
      }

      try {
        const { noteId } = parsed.data;
        const note = await NoteModel.findOne({ _id: noteId, userId: socket.data.userId, isDeleted: false });
        if (!note) return acknowledge(callback, { success: false, message: 'Note not found' });
        await socket.join(`note:${noteId}`);
        acknowledge(callback, { success: true, data: { note: publicNote(note) }, message: 'Joined note' });
      } catch (error) {
        console.error('Socket note join failed', error);
        acknowledge(callback, { success: false, message: 'Could not open this note' });
      }
    });

    socket.on('note:update', async (input, callback) => {
      const parsed = updateSchema.safeParse(input);
      if (!parsed.success) {
        return acknowledge(callback, { success: false, message: 'Invalid note update' });
      }
      if (socket.data.tokenExpiresAt <= Date.now()) {
        return acknowledge(callback, { success: false, message: 'Access token expired' });
      }

      const { noteId, expectedVersion, content, folderId, reminderAt, ...fields } = parsed.data;
      if (!socket.rooms.has(`note:${noteId}`)) {
        return acknowledge(callback, { success: false, message: 'Join this note before editing' });
      }

      try {
        const changes = { ...fields };
        if (folderId !== undefined) {
          if (folderId && !await FolderModel.findOne({ _id: folderId, userId: socket.data.userId })) {
            return acknowledge(callback, { success: false, message: 'Folder not found' });
          }
          changes.folderId = folderId;
        }
        if (reminderAt !== undefined) changes.reminderAt = reminderAt ? new Date(reminderAt) : null;
        if (content !== undefined) {
          changes.content = sanitizeHtml(content, {
            allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a'],
            allowedAttributes: { a: ['href', 'target', 'rel'] },
            allowedSchemes: ['http', 'https', 'mailto'],
            transformTags: {
              a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }),
            },
          });
        }

        const note = await NoteModel.findOneAndUpdate(
          { _id: noteId, userId: socket.data.userId, isDeleted: false, __v: expectedVersion },
          { $set: changes, $inc: { __v: 1 } },
          { new: true, runValidators: true },
        );

        if (!note) {
          const current = await NoteModel.findOne({ _id: noteId, userId: socket.data.userId, isDeleted: false });
          if (!current) return acknowledge(callback, { success: false, message: 'Note not found' });
          return acknowledge(callback, {
            success: false,
            code: 'VERSION_CONFLICT',
            message: 'This note changed in another session. Your draft was not saved.',
            data: { note: publicNote(current) },
          });
        }

        const response = { success: true, data: { note: publicNote(note) }, message: 'Note saved' };
        socket.to(`note:${noteId}`).emit('note:updated', response);
        acknowledge(callback, response);
      } catch (error) {
        console.error('Socket note update failed', error);
        acknowledge(callback, { success: false, message: 'Could not save this note' });
      }
    });
  });

  return io;
}

module.exports = { createNoteSocketServer };
