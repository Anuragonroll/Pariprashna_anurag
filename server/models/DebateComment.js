const mongoose = require('mongoose');

const debateCommentSchema = new mongoose.Schema({
  debateId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Debate',
    required: true,
    index: true
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  comment: {
    type: String,
    required: true,
    maxlength: 5000,
    trim: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

debateCommentSchema.index({ debateId: 1, createdAt: -1 });

module.exports = mongoose.model('DebateComment', debateCommentSchema);
