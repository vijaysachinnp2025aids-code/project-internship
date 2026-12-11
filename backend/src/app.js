const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { rateLimit } = require('express-rate-limit');
const authRoutes = require('./routes/auth');
const errorHandler = require('./middleware/error');

const app = express();
app.use(helmet());
app.use(cors({ origin: (process.env.CLIENT_URL || 'http://localhost:5173').split(','), credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api/v1/auth', rateLimit({ windowMs: 15 * 60 * 1000, limit: 100 }));

app.get('/api/health', (req, res) => res.json({ success: true, data: { status: 'ok' }, message: 'NoteFlow API is healthy' }));
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/users', require('./routes/users'));
app.use('/api/v1/notes', require('./routes/notes'));
app.use('/api/v1/folders', require('./routes/folders'));
app.use('/api/v1/tags', require('./routes/tags'));
app.get('/api/v1/stats', require('./middleware/auth'), async (req, res, next) => {
  try {
    const Note = require('./models/Note');
    const total = await Note.countDocuments({ userId: req.user.sub, isDeleted: false });
    const since = new Date();
    since.setDate(since.getDate() - 7);
    const thisWeek = await Note.countDocuments({ userId: req.user.sub, isDeleted: false, createdAt: { $gte: since } });
    res.json({ success: true, data: { total, thisWeek }, message: 'Stats loaded' });
  } catch (err) { next(err); }
});

app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found', errors: [] }));
app.use(errorHandler);

module.exports = app;
