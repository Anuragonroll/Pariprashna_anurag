const express = require('express');
const router = express.Router();
const Debate = require('../models/Debate');
const DebatePoint = require('../models/DebatePoint');
const DebateComment = require('../models/DebateComment');
const Notification = require('../models/Notification');
const { auth, guruAuth, adminAuth } = require('../middleware/auth');
const { resolveShlokaReferences } = require('../utils/shlokaRef');

// ─── Helper: Send notification ───────────────────────────────────────────────
async function notify(userId, type, message, debateId) {
  try {
    const notification = new Notification({ userId, type, message, debateId });
    await notification.save();
  } catch (err) {
    console.error('Failed to send notification:', err.message);
  }
}

// ─── Helper: Get all guru users for notification ─────────────────────────────
async function notifyAllGurus(type, message, debateId) {
  try {
    const User = require('../models/User');
    const gurus = await User.find({ role: { $in: ['guru', 'acharya'] } });
    const notifications = gurus.map(guru => ({
      userId: guru._id,
      type,
      message,
      debateId
    }));
    await Notification.insertMany(notifications);
  } catch (err) {
    console.error('Failed to notify gurus:', err.message);
  }
}

// ─── Helper: Check if user is on a debate side ───────────────────────────────
function isOnSide(debate, userId) {
  const uid = userId.toString();
  const gov = Array.isArray(debate.governmentParticipants) ? debate.governmentParticipants : [];
  const opp = Array.isArray(debate.oppositionParticipants) ? debate.oppositionParticipants : [];
  return {
    isGovernment: gov.some(p => (p && p.toString ? p.toString() : p) === uid),
    isOpposition: opp.some(p => (p && p.toString ? p.toString() : p) === uid)
  };
}

function isParticipant(debate, userId) {
  const { isGovernment, isOpposition } = isOnSide(debate, userId);
  return isGovernment || isOpposition;
}

function isJudge(debate, userId) {
  return debate.judges.some(j => j.toString() === userId.toString());
}

// ═══════════════════════════════════════════════════════════════════════════════
//  LIST DEBATES
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/', async (req, res) => {
  try {
    const { status, page = 1, limit = 20, sort = 'newest' } = req.query;

    const query = {};
    // Only show approved or completed debates to public
    // Pending debates only visible to creator (handled in frontend)

    if (status) {
      query.status = status;
    } else {
      // By default, show all public-facing statuses
      query.status = { $in: ['open', 'active', 'judging', 'completed'] };
    }

    let sortOption = { createdAt: -1 };
    if (sort === 'oldest') sortOption = { createdAt: 1 };
    if (sort === 'status') sortOption = { status: 1, createdAt: -1 };

    const debates = await Debate.find(query)
      .populate('createdBy', 'name avatar')
      .populate('governmentParticipants', 'name avatar')
      .populate('oppositionParticipants', 'name avatar')
      .populate('judges', 'name avatar')
      .sort(sortOption)
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Debate.countDocuments(query);

    res.json({
      debates,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    console.error('Error listing debates:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  CREATE DEBATE (Guru only)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/', guruAuth, async (req, res) => {
  try {
    const { title, motion, description, notes } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Title is required' });
    }
    if (!motion || !motion.trim()) {
      return res.status(400).json({ message: 'Motion is required' });
    }

    const debate = new Debate({
      title: title.trim(),
      motion: motion.trim(),
      description: description?.trim() || '',
      notes: notes?.trim() || '',
      createdBy: req.user._id
    });

    await debate.save();

    // Notify admin about new debate proposal
    const User = require('../models/User');
    const admins = await User.find({ role: 'admin' });
    for (const admin of admins) {
      await notify(
        admin._id,
        'new_debate',
        `New Śāstrārtha proposal: "${debate.title}"`,
        debate._id
      );
    }

    res.status(201).json(debate);
  } catch (error) {
    console.error('Error creating debate:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  GET SINGLE DEBATE
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/:id', async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.id)
      .populate('createdBy', 'name avatar')
      .populate('governmentParticipants', 'name avatar')
      .populate('oppositionParticipants', 'name avatar')
      .populate('judges', 'name avatar');

    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }

    // Count points for each side
    const governmentPointsCount = await DebatePoint.countDocuments({
      debateId: debate._id,
      side: 'government',
      parentPointId: null
    });
    const oppositionPointsCount = await DebatePoint.countDocuments({
      debateId: debate._id,
      side: 'opposition',
      parentPointId: null
    });

    res.json({
      ...debate.toObject(),
      governmentPointsCount,
      oppositionPointsCount
    });
  } catch (error) {
    console.error('Error fetching debate:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  APPROVE / REJECT DEBATE (Admin only)
// ═══════════════════════════════════════════════════════════════════════════════
router.put('/:id/approve', adminAuth, async (req, res) => {
  try {
    const { approved } = req.body;

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (debate.status !== 'pending') {
      return res.status(400).json({ message: 'Debate is not in pending status' });
    }

    if (approved) {
      debate.status = 'open';
      await debate.save();

      // Notify all gurus about the new debate
      await notifyAllGurus(
        'debate_approved',
        `New Śāstrārtha published: "${debate.title}" — Join Government or Opposition!`,
        debate._id
      );

      // Also notify the creator
      await notify(
        debate.createdBy,
        'debate_approved',
        `Your Śāstrārtha proposal "${debate.title}" has been approved!`,
        debate._id
      );

      res.json({ message: 'Debate approved', debate });
    } else {
      // Reject
      debate.status = 'rejected';
      debate.notes = req.body.reason || 'Rejected by admin';
      await debate.save();

      await notify(
        debate.createdBy,
        'debate_rejected',
        `Your Śāstrārtha proposal "${debate.title}" was not approved.`,
        debate._id
      );

      res.json({ message: 'Debate rejected', debate });
    }
  } catch (error) {
    console.error('Error approving debate:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  JOIN DEBATE (Guru only)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/join', guruAuth, async (req, res) => {
  try {
    const { side } = req.body;
    if (!side || !['government', 'opposition'].includes(side)) {
      return res.status(400).json({ message: 'Side must be "government" or "opposition"' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (debate.status !== 'open') {
      return res.status(400).json({ message: 'Debate is not open for participation' });
    }

    const userId = req.user._id;
    const { isGovernment, isOpposition } = isOnSide(debate, userId);

    if (isGovernment || isOpposition) {
      return res.status(400).json({ message: 'You have already joined this debate' });
    }

    // Ensure participant arrays exist
    if (!Array.isArray(debate.governmentParticipants)) debate.governmentParticipants = [];
    if (!Array.isArray(debate.oppositionParticipants)) debate.oppositionParticipants = [];

    if (side === 'government') {
      debate.governmentParticipants.push(userId);
    } else {
      debate.oppositionParticipants.push(userId);
    }

    // If at least one person on each side, move to active
    if (debate.governmentParticipants.length > 0 && debate.oppositionParticipants.length > 0) {
      debate.status = 'active';
    }

    await debate.save();

    // Notify the other side
    const notifyType = side === 'government' ? 'joined_government' : 'joined_opposition';
    const notifyMsg = `${req.user.name} joined the ${side} side in "${debate.title}"`;

    // Notify all participants on the opposite side and the creator
    const govParticipants = Array.isArray(debate.governmentParticipants) ? debate.governmentParticipants : [];
    const oppParticipants = Array.isArray(debate.oppositionParticipants) ? debate.oppositionParticipants : [];
    const creatorId = debate.createdBy ? debate.createdBy : null;

    const allParticipants = [
      ...govParticipants,
      ...oppParticipants,
    ];
    if (creatorId) allParticipants.push(creatorId);

    const uniqueParticipants = [...new Set(allParticipants.map(p => (p && p.toString ? p.toString() : String(p))))]
      .filter(pid => pid && pid !== userId.toString());

    for (const pid of uniqueParticipants) {
      await notify(pid, notifyType, notifyMsg, debate._id);
    }

    res.json({ message: `Joined ${side} side`, debate });
  } catch (error) {
    console.error('Error joining debate:', error);
    console.error('Stack:', error.stack);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  ADD POINT (Guru on correct side)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/points', guruAuth, async (req, res) => {
  try {
    const { side, title, content, references } = req.body;

    if (!side || !['government', 'opposition'].includes(side)) {
      return res.status(400).json({ message: 'Side must be "government" or "opposition"' });
    }
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Content is required' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (!['open', 'active'].includes(debate.status)) {
      return res.status(400).json({ message: 'Debate is not accepting arguments' });
    }

    const userId = req.user._id;
    const { isGovernment, isOpposition } = isOnSide(debate, userId);

    if (side === 'government' && !isGovernment) {
      return res.status(403).json({ message: 'You are not on the Government side' });
    }
    if (side === 'opposition' && !isOpposition) {
      return res.status(403).json({ message: 'You are not on the Opposition side' });
    }

    // Resolve shloka references from content (e.g. @BG 3.4)
    let shlokaReferences = [];
    try {
      shlokaReferences = await resolveShlokaReferences(content.trim());
    } catch (e) {
      console.error('Shloka resolution failed for debate point:', e.message);
    }

    const point = new DebatePoint({
      debateId: debate._id,
      parentPointId: null, // This is a root point
      side,
      authorId: userId,
      title: title?.trim() || '',
      content: content.trim(),
      references: references || [],
      shlokaReferences
    });

    await point.save();

    // Notify the opposite side
    const targetParticipants = side === 'government'
      ? debate.oppositionParticipants
      : debate.governmentParticipants;

    for (const pid of targetParticipants) {
      await notify(
        pid,
        'new_counterpoint',
        `New point from ${side} in "${debate.title}": ${title || content.slice(0, 100)}`,
        debate._id
      );
    }

    // Also notify creator if not participating
    const allParticipantIds = [...debate.governmentParticipants, ...debate.oppositionParticipants]
      .map(p => p.toString());
    const creatorId = debate.createdBy.toString();
    if (!allParticipantIds.includes(creatorId)) {
      await notify(
        debate.createdBy,
        'new_counterpoint',
        `New point in "${debate.title}": ${title || content.slice(0, 100)}`,
        debate._id
      );
    }

    res.status(201).json(point);
  } catch (error) {
    console.error('Error adding point:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  REPLY TO POINT (Opposite side Guru)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/points/:pointId/reply', guruAuth, async (req, res) => {
  try {
    const { content, references } = req.body;
    if (!content || !content.trim()) {
      return res.status(400).json({ message: 'Content is required' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (!['open', 'active'].includes(debate.status)) {
      return res.status(400).json({ message: 'Debate is not accepting arguments' });
    }

    const parentPoint = await DebatePoint.findById(req.params.pointId);
    if (!parentPoint) {
      return res.status(404).json({ message: 'Point not found' });
    }
    if (parentPoint.debateId.toString() !== debate._id.toString()) {
      return res.status(400).json({ message: 'Point does not belong to this debate' });
    }

    const userId = req.user._id;
    const { isGovernment, isOpposition } = isOnSide(debate, userId);

    // Must be on the opposite side of the parent point
    const oppositeSide = parentPoint.side === 'government' ? 'opposition' : 'government';
    const userSide = isGovernment ? 'government' : isOpposition ? 'opposition' : null;

    if (!userSide) {
      return res.status(403).json({ message: 'You are not a participant in this debate' });
    }
    if (userSide === parentPoint.side) {
      return res.status(403).json({ message: 'You can only reply to points from the opposite side' });
    }

    // Resolve shloka references from reply content
    let shlokaReferences = [];
    try {
      shlokaReferences = await resolveShlokaReferences(content.trim());
    } catch (e) {
      console.error('Shloka resolution failed for debate reply:', e.message);
    }

    const reply = new DebatePoint({
      debateId: debate._id,
      parentPointId: parentPoint._id,
      side: oppositeSide,
      authorId: userId,
      title: '',
      content: content.trim(),
      references: references || [],
      shlokaReferences
    });

    await reply.save();

    // Notify the author of the parent point
    await notify(
      parentPoint.authorId,
      'new_reply',
      `${req.user.name} replied to your point in "${debate.title}"`,
      debate._id
    );

    // Also notify all participants on the same side as the parent point author
    const parentSideParticipants = parentPoint.side === 'government'
      ? debate.governmentParticipants
      : debate.oppositionParticipants;

    for (const pid of parentSideParticipants) {
      if (pid.toString() !== parentPoint.authorId.toString()) {
        await notify(
          pid,
          'new_reply',
          `New reply in "${debate.title}" from ${oppositeSide}`,
          debate._id
        );
      }
    }

    res.status(201).json(reply);
  } catch (error) {
    console.error('Error replying to point:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  GET POINTS FOR DEBATE (Threaded)
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/:id/points', async (req, res) => {
  try {
    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }

    const allPoints = await DebatePoint.find({ debateId: debate._id })
      .populate('authorId', 'name avatar')
      .sort({ createdAt: 1 });

    // Build threaded tree
    const pointMap = {};
    const rootPoints = [];

    allPoints.forEach(point => {
      pointMap[point._id.toString()] = {
        ...point.toObject(),
        replies: []
      };
    });

    allPoints.forEach(point => {
      const p = pointMap[point._id.toString()];
      if (point.parentPointId) {
        const parent = pointMap[point.parentPointId.toString()];
        if (parent) {
          parent.replies.push(p);
        }
      } else {
        rootPoints.push(p);
      }
    });

    // Separate by side
    const governmentPoints = rootPoints.filter(p => p.side === 'government');
    const oppositionPoints = rootPoints.filter(p => p.side === 'opposition');

    res.json({
      governmentPoints,
      oppositionPoints,
      allThreaded: rootPoints
    });
  } catch (error) {
    console.error('Error fetching points:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  ASSIGN JUDGES (Admin only)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/judges', adminAuth, async (req, res) => {
  try {
    const { judgeIds } = req.body;
    if (!judgeIds || !Array.isArray(judgeIds) || judgeIds.length === 0) {
      return res.status(400).json({ message: 'judgeIds array is required' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (!['active', 'judging'].includes(debate.status)) {
      return res.status(400).json({ message: 'Debate must be active or in judging phase' });
    }

    const User = require('../models/User');
    const mongoose = require('mongoose');

    // Verify each judge is a Guru and not participating
    const validJudges = [];
    for (const jId of judgeIds) {
      // Support both ObjectId and email lookup
      let user;
      if (mongoose.Types.ObjectId.isValid(jId)) {
        user = await User.findById(jId);
      } else {
        // Try looking up by email (lowercase)
        user = await User.findOne({ email: jId.toLowerCase() });
      }
      if (!user) {
        return res.status(400).json({ message: `User not found with that ID or email` });
      }
      if (!['guru', 'acharya'].includes(user.role)) {
        return res.status(400).json({ message: `${user.name} is not a Guru` });
      }
      if (isParticipant(debate, user._id)) {
        return res.status(400).json({ message: `${user.name} is participating in this debate and cannot be a judge` });
      }
      if (debate.createdBy.toString() === user._id.toString()) {
        return res.status(400).json({ message: `${user.name} created this debate and cannot be a judge` });
      }
      validJudges.push(user._id);
    }

    debate.judges = validJudges;
    debate.status = 'judging';
    await debate.save();

    // Notify judges
    for (const jId of validJudges) {
      await notify(
        jId,
        'debate_judging',
        `You have been assigned as a judge for "${debate.title}"`,
        debate._id
      );
    }

    // Notify participants
    const allParticipants = [
      ...debate.governmentParticipants,
      ...debate.oppositionParticipants
    ];
    for (const pid of allParticipants) {
      await notify(
        pid,
        'debate_judging',
        `"${debate.title}" has moved to the Judging phase`,
        debate._id
      );
    }

    res.json({ message: 'Judges assigned', debate });
  } catch (error) {
    console.error('Error assigning judges:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  DECLARE WINNER (Admin only)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/winner', adminAuth, async (req, res) => {
  try {
    const { winner, finalRemarks } = req.body;
    if (!winner || !['government', 'opposition'].includes(winner)) {
      return res.status(400).json({ message: 'Winner must be "government" or "opposition"' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }
    if (debate.status !== 'judging') {
      return res.status(400).json({ message: 'Debate must be in judging phase' });
    }

    debate.winner = winner;
    debate.finalRemarks = finalRemarks?.trim() || '';
    debate.status = 'completed';
    debate.completedAt = new Date();
    debate.lockedAt = new Date();
    await debate.save();

    // Notify all participants
    const allParticipants = [
      ...debate.governmentParticipants,
      ...debate.oppositionParticipants,
      debate.createdBy,
      ...debate.judges
    ];
    const uniqueParticipants = [...new Set(allParticipants.map(p => p.toString()))];

    for (const pid of uniqueParticipants) {
      await notify(
        pid,
        'winner_announced',
        `Winner declared in "${debate.title}": ${winner} side wins!`,
        debate._id
      );
    }

    res.json({ message: `Winner declared: ${winner}`, debate });
  } catch (error) {
    console.error('Error declaring winner:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  ADD COMMUNITY COMMENT (Any logged-in user)
// ═══════════════════════════════════════════════════════════════════════════════
router.post('/:id/comments', auth, async (req, res) => {
  try {
    const { comment } = req.body;
    if (!comment || !comment.trim()) {
      return res.status(400).json({ message: 'Comment is required' });
    }

    const debate = await Debate.findById(req.params.id);
    if (!debate) {
      return res.status(404).json({ message: 'Debate not found' });
    }

    const debateComment = new DebateComment({
      debateId: debate._id,
      userId: req.user._id,
      comment: comment.trim()
    });

    await debateComment.save();

    res.status(201).json(debateComment);
  } catch (error) {
    console.error('Error adding comment:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  GET COMMUNITY COMMENTS
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/:id/comments', async (req, res) => {
  try {
    const { page = 1, limit = 50 } = req.query;

    const comments = await DebateComment.find({ debateId: req.params.id })
      .populate('userId', 'name avatar')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await DebateComment.countDocuments({ debateId: req.params.id });

    res.json({
      comments,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      total
    });
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  GET PENDING DEBATES (for admin + creator)
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/pending/all', auth, async (req, res) => {
  try {
    const query = { status: { $in: ['pending', 'rejected'] } };

    // Admin can see all pending/rejected; others can only see their own
    if (req.user.role !== 'admin') {
      query.createdBy = req.user._id;
    }

    const debates = await Debate.find(query)
      .populate('createdBy', 'name avatar')
      .sort({ createdAt: -1 });

    res.json({ debates });
  } catch (error) {
    console.error('Error fetching pending debates:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
//  GET MY DEBATES (for current user)
// ═══════════════════════════════════════════════════════════════════════════════
router.get('/my/participations', auth, async (req, res) => {
  try {
    const userId = req.user._id;

    const debates = await Debate.find({
      $or: [
        { createdBy: userId },
        { governmentParticipants: userId },
        { oppositionParticipants: userId }
      ]
    })
      .populate('createdBy', 'name avatar')
      .populate('governmentParticipants', 'name avatar')
      .populate('oppositionParticipants', 'name avatar')
      .sort({ updatedAt: -1 });

    res.json({ debates });
  } catch (error) {
    console.error('Error fetching my debates:', error);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
