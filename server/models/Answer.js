const mongoose = require('mongoose');

const answerSchema = new mongoose.Schema({
  body: {
    type: String,
    required: true
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  question: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Question',
    required: true
  },
  upvotes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  downvotes: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  isAccepted: {
    type: Boolean,
    default: false
  },
  isVerifiedByGuru: {
    type: Boolean,
    default: false
  },
  verifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  verifiedAt: Date,
  verificationNote: String,
  isAIGenerated: {
    type: Boolean,
    default: false
  },
  aiModel: String,
  isVerifiedByAdmin: {
    type: Boolean,
    default: false
  },
  adminVerifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  adminVerifiedAt: Date,
  adminNote: String,
  shlokaReferences: [{
    raw: { type: String },
    book: { type: String },
    chapter: { type: Number },
    verse: { type: Number },
    canto: { type: Number },
    part: { type: Number },
    mantra: { type: Number },
    sanskrit: { type: String, default: '' },
    iast: { type: String, default: '' },
    translation: { type: String, default: '' },
    purport: { type: String, default: '' },
    url: { type: String, default: '' },
    label: { type: String, default: '' }
  }],
  comments: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Comment'
  }],
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

answerSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

answerSchema.virtual('voteScore').get(function() {
  return (this.upvotes?.length || 0) - (this.downvotes?.length || 0);
});

answerSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret) => {
    // Dynamically inject audioUrl into shloka references
    if (ret.shlokaReferences && Array.isArray(ret.shlokaReferences)) {
      ret.shlokaReferences = ret.shlokaReferences.map(ref => ({
        ...ref,
        audioUrl: ref.book === 'bg' && ref.chapter != null && ref.verse != null
          ? `https://cdn.jsdelivr.net/gh/nikhilsi/gitavani@main/android/GitaVani/app/src/main/assets/audio/BG${ref.chapter}.${ref.verse}.mp3`
          : null
      }));
    }
    return ret;
  }
});

module.exports = mongoose.model('Answer', answerSchema);
