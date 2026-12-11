const express = require('express');
const auth = require('../middleware/auth');
const Note = require('../models/Note');
const router = express.Router();

router.use(auth);

router.get('/', async (req, res, next) => {
  try {
    const tags = await Note.aggregate([
      { $match: { userId: req.user.sub, isDeleted: false } },
      { $unwind: '$tags' },
      { $group: { _id: '$tags', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
    ]);
    res.json({ success: true, data: tags.map(({ _id, count }) => ({ name: _id, count })), message: 'Tags loaded' });
  } catch (err) { next(err); }
});

module.exports = router;
