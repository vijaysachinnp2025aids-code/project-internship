const express = require('express');
const { z } = require('zod');
const auth = require('../middleware/auth');
const Folder = require('../models/Folder');

const router = express.Router();
router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const folders = await Folder.find({ userId: req.user.sub }).sort({ name: 1 });
    res.json({ success: true, data: folders, message: 'Folders loaded' });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(40), parentId: z.string().nullable().optional() }).parse(req.body);
    const folder = await Folder.create({ ...input, userId: req.user.sub });
    res.status(201).json({ success: true, data: folder, message: 'Folder created' });
  } catch (err) { next(Object.assign(new Error(err.message), { status: err.code === 11000 ? 409 : 400 })); }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const input = z.object({ name: z.string().trim().min(1).max(40).optional(), parentId: z.string().nullable().optional() }).parse(req.body);
    const folder = await Folder.findOneAndUpdate({ _id: req.params.id, userId: req.user.sub }, input, { new: true, runValidators: true });
    if (!folder) return res.status(404).json({ success: false, message: 'Folder not found', errors: [] });
    res.json({ success: true, data: folder, message: 'Folder updated' });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const folder = await Folder.findOneAndDelete({ _id: req.params.id, userId: req.user.sub });
    if (!folder) return res.status(404).json({ success: false, message: 'Folder not found', errors: [] });
    res.json({ success: true, data: null, message: 'Folder deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
