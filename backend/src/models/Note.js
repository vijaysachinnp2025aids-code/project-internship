const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  folderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Folder', default: null },
  title: { type: String, default: 'Untitled note', trim: true },
  content: { type: mongoose.Schema.Types.Mixed, default: '' },
  tags: [{ type: String, trim: true }],
  color: { type: String, default: 'cream' },
  isPinned: { type: Boolean, default: false },
  isArchived: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  deletedAt: Date,
  reminderAt: Date,
  shareToken: { type: String, sparse: true, unique: true },
  summary: String,
}, { timestamps: true });

noteSchema.index({ title: 'text', 'content': 'text' });
noteSchema.index({ userId: 1, isDeleted: 1, updatedAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
