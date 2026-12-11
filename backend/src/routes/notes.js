const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const auth = require('../middleware/auth');
const Note = require('../models/Note');
const router = express.Router();

router.get('/shared/:token', async (req, res, next) => {
  try {
    const note = await Note.findOne({ shareToken: req.params.token, isDeleted: false });
    if (!note) return res.status(404).json({ success: false, message: 'Shared note not found', errors: [] });
    res.json({ success: true, data: note, message: 'Shared note loaded' });
  } catch (err) { next(err); }
});

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const query = { userId: req.user.sub };
    if (req.query.archived !== undefined) query.isArchived = req.query.archived === 'true';
    if (req.query.folder) query.folderId = req.query.folder;
    if (req.query.tag) query.tags = req.query.tag;
    if (req.query.pinned !== undefined) query.isPinned = req.query.pinned === 'true';
    if (req.query.trashed === 'true') query.isDeleted = true;
    else if (req.query.trashed !== 'true') query.isDeleted = false;
    if (req.query.q) query.$text = { $search: req.query.q };

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    const sort = req.query.sort === 'title' ? { title: 1 }
      : req.query.sort === 'created' ? { createdAt: -1 }
      : { updatedAt: -1 };

    const [items, total] = await Promise.all([
      Note.find(query).sort(sort).skip((page - 1) * limit).limit(limit),
      Note.countDocuments(query),
    ]);
    res.json({ success: true, data: { items, total, page, pages: Math.ceil(total / limit) }, message: 'Notes loaded' });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const input = z.object({
      title: z.string().optional(),
      content: z.any().optional(),
      folderId: z.string().nullable().optional(),
      tags: z.array(z.string()).optional(),
      color: z.string().optional(),
    }).parse(req.body);
    const note = await Note.create({ ...input, userId: req.user.sub });
    res.status(201).json({ success: true, data: note, message: 'Note created' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const note = await Note.findOne({ _id: req.params.id, userId: req.user.sub });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: note, message: 'Note loaded' });
  } catch (err) { next(err); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const input = z.object({
      title: z.string().optional(), content: z.any().optional(), folderId: z.string().nullable().optional(),
      tags: z.array(z.string()).optional(), color: z.string().optional(), isPinned: z.boolean().optional(),
      isArchived: z.boolean().optional(), reminderAt: z.string().nullable().optional(),
    }).parse(req.body);
    if (input.reminderAt) input.reminderAt = new Date(input.reminderAt);
    const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, input, { new: true, runValidators: true });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: note, message: 'Note updated' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: 400 })); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, { isDeleted: true, deletedAt: new Date() }, { new: true });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: note, message: 'Note moved to trash' });
  } catch (err) { next(err); }
});

router.post('/:id/restore', async (req, res, next) => {
  try {
    const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, { isDeleted: false, deletedAt: null }, { new: true });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: note, message: 'Note restored' });
  } catch (err) { next(err); }
});

router.delete('/:id/permanent', async (req, res, next) => {
  try {
    const note = await Note.findOneAndDelete({ _id: req.params.id, userId: req.user.sub });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: null, message: 'Note permanently deleted' });
  } catch (err) { next(err); }
});

router.post('/:id/share', async (req, res, next) => {
  try {
    const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, { shareToken: crypto.randomBytes(32).toString('hex') }, { new: true });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: { token: note.shareToken }, message: 'Share link created' });
  } catch (err) { next(err); }
});

router.delete('/:id/share', async (req, res, next) => {
  try {
    const note = await Note.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, { $unset: { shareToken: 1 } }, { new: true });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    res.json({ success: true, data: null, message: 'Share link revoked' });
  } catch (err) { next(err); }
});

router.post('/:id/summarize', async (req, res, next) => {
  try {
    const note = await Note.findOne({ _id: req.params.id, userId: req.user.sub });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    const words = typeof note.content === 'string' ? note.content.replace(/<[^>]*>/g, ' ').split(/\s+/).filter(Boolean) : [];
    const summary = words.length
      ? `• ${words.slice(0, 12).join(' ')}\n• Review the key decision\n• Capture the next action`
      : '• Add note content before summarizing';
    note.summary = summary;
    await note.save();
    res.json({ success: true, data: { summary }, message: 'Summary generated' });
  } catch (err) { next(err); }
});

router.get('/:id/export', async (req, res, next) => {
  try {
    const note = await Note.findOne({ _id: req.params.id, userId: req.user.sub });
    if (!note) return res.status(404).json({ success: false, message: 'Note not found', errors: [] });
    if (req.query.format === 'md') {
      res.setHeader('Content-Type', 'text/markdown');
      return res.send(`# ${note.title}\n\n${typeof note.content === 'string' ? note.content.replace(/<[^>]*>/g, '') : ''}`);
    }
    res.json({ success: true, data: note, message: 'PDF export is available in the client print view' });
  } catch (err) { next(err); }
});

module.exports = router;
