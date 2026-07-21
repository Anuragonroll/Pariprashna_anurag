import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import {
  FiArrowLeft, FiUsers, FiShield, FiMessageSquare, FiSend,
  FiPlus, FiCheck, FiX, FiAward, FiLock, FiInfo
} from 'react-icons/fi';
import ShlokaAutocomplete from '../components/ShlokaAutocomplete';
import GuruAutocomplete from '../components/GuruAutocomplete';
import AnswerBodyWithShlokas from '../components/AnswerBodyWithShlokas';

const STATUS_MAP = {
  pending: { label: 'Pending Approval', color: 'bg-yellow-100 text-yellow-800', icon: '⏳' },
  open: { label: 'Open for Participation', color: 'bg-green-100 text-green-800', icon: '📢' },
  active: { label: 'Active', color: 'bg-blue-100 text-blue-800', icon: '⚔️' },
  judging: { label: 'Judging', color: 'bg-purple-100 text-purple-800', icon: '⚖️' },
  completed: { label: 'Completed', color: 'bg-gray-100 text-gray-800', icon: '🏆' }
};

// ─── Threaded Point Component ────────────────────────────────────────────────
const ThreadedPoint = ({ point, isNested, onReply, currentUserSide, canReply, debateStatus }) => {
  const [expanded, setExpanded] = useState(true);
  const [showReply, setShowReply] = useState(false);
  const [replyContent, setReplyContent] = useState('');
  const [replying, setReplying] = useState(false);

  const handleSubmitReply = async () => {
    if (!replyContent.trim()) return;
    setReplying(true);
    try {
      await onReply(point._id, replyContent.trim());
      setReplyContent('');
      setShowReply(false);
    } catch (err) {
      // Error handled by parent
    }
    setReplying(false);
  };

  const sideColor = point.side === 'government' ? 'border-l-4 border-blue-500' : 'border-l-4 border-red-500';
  const sideBadge = point.side === 'government'
    ? 'bg-blue-100 text-blue-700'
    : 'bg-red-100 text-red-700';

  const canUserReply = canReply && debateStatus !== 'completed' && debateStatus !== 'judging';

  return (
    <div className={`mb-3 ${isNested ? 'ml-6 pl-3 border-l-2 border-gray-200' : ''}`}>
      <div className={`bg-white rounded-lg border border-gray-200 p-4 ${sideColor} hover:shadow-sm transition-shadow`}>
        {/* Header */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${sideBadge}`}>
              {point.side === 'government' ? 'Government' : 'Opposition'}
            </span>
            <span className="text-xs text-gray-500">
              {point.authorId?.name || 'Unknown'}
            </span>
            <span className="text-xs text-gray-400">
              {new Date(point.createdAt).toLocaleDateString()}
            </span>
          </div>
          {point.replies?.length > 0 && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="text-xs text-gray-500 hover:text-orange-600"
            >
              {expanded ? 'Collapse replies' : `${point.replies.length} replies`}
            </button>
          )}
        </div>

        {/* Title (only for root points) */}
        {point.title && (
          <h4 className="font-semibold text-gray-800 mb-1">{point.title}</h4>
        )}

        {/* Content — with shloka reference rendering */}
        <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words">
          <AnswerBodyWithShlokas
            content={point.content}
            shlokaReferences={point.shlokaReferences}
          />
        </div>

        {/* Reply button */}
        {canUserReply && currentUserSide && point.side !== currentUserSide && (
          <div className="mt-2">
            <button
              onClick={() => setShowReply(!showReply)}
              className="text-xs text-orange-600 hover:text-orange-800 font-medium flex items-center gap-1"
            >
              <FiMessageSquare size={12} />
              {showReply ? 'Cancel' : 'Reply to this point'}
            </button>
          </div>
        )}

        {/* Reply form */}
        {showReply && (
          <div className="mt-2 bg-gray-50 rounded-lg p-3">
            <ShlokaAutocomplete
              value={replyContent}
              onChange={setReplyContent}
              placeholder="Write your counterpoint with shloka references (e.g. @BG 3.4)..."
              rows={3}
            />
            <div className="flex justify-end mt-2 gap-2">
              <button
                onClick={() => { setShowReply(false); setReplyContent(''); }}
                className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitReply}
                disabled={replying || !replyContent.trim()}
                className="text-xs bg-orange-600 text-white px-4 py-1.5 rounded-lg font-medium hover:bg-orange-700 disabled:opacity-50"
              >
                {replying ? 'Submitting...' : 'Submit Reply'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Nested replies */}
      {expanded && point.replies?.length > 0 && (
        <div className="mt-2">
          {point.replies.map(reply => (
            <ThreadedPoint
              key={reply._id}
              point={reply}
              isNested={true}
              onReply={onReply}
              currentUserSide={currentUserSide}
              canReply={canReply}
              debateStatus={debateStatus}
            />
          ))}
        </div>
      )}
    </div>
  );
};

// ─── Community Comment Component ─────────────────────────────────────────────
const CommunityComments = ({ debateId, comments, onAddComment, currentUser }) => {
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    setSubmitting(true);
    try {
      await onAddComment(newComment.trim());
      setNewComment('');
    } catch (err) {
      // handled by parent
    }
    setSubmitting(false);
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
        <FiMessageSquare className="text-orange-600" />
        Community Discussion
      </h3>

      {/* Comment form */}
      {currentUser && (
        <form onSubmit={handleSubmit} className="mb-4">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Share your thoughts on this debate..."
            rows={2}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none"
            maxLength={5000}
          />
          <div className="flex justify-end mt-2">
            <button
              type="submit"
              disabled={submitting || !newComment.trim()}
              className="inline-flex items-center gap-1 text-sm bg-orange-600 text-white px-4 py-1.5 rounded-lg font-medium hover:bg-orange-700 disabled:opacity-50 transition-colors"
            >
              <FiSend size={14} />
              {submitting ? 'Posting...' : 'Post Comment'}
            </button>
          </div>
        </form>
      )}
      {!currentUser && (
        <div className="mb-4 bg-gray-50 rounded-lg p-3 text-center text-sm text-gray-500">
          <Link to="/login" className="text-orange-600 hover:underline">Login</Link> to join the discussion
        </div>
      )}

      {/* Comments list */}
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {comments.length === 0 ? (
          <p className="text-center text-gray-400 text-sm py-4">No comments yet. Be the first to discuss!</p>
        ) : (
          comments.map(c => (
            <div key={c._id} className="border-b border-gray-100 pb-3 last:border-0">
              <div className="flex items-center gap-2 mb-1">
                <div className="w-6 h-6 bg-orange-200 rounded-full flex items-center justify-center text-xs font-semibold text-orange-700">
                  {c.userId?.name?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <span className="text-sm font-medium text-gray-700">{c.userId?.name || 'Unknown'}</span>
                <span className="text-xs text-gray-400">{new Date(c.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="text-sm text-gray-600 ml-8 whitespace-pre-wrap">{c.comment}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════════════════
//  MAIN DEBATE DETAIL PAGE
// ═══════════════════════════════════════════════════════════════════════════════
const DebateDetail = () => {
  const { id } = useParams();
  const { user, isGuru, isAdmin } = useAuth();

  const [debate, setDebate] = useState(null);
  const [governmentPoints, setGovernmentPoints] = useState([]);
  const [oppositionPoints, setOppositionPoints] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [joinSide, setJoinSide] = useState(null);
  const [joining, setJoining] = useState(false);
  const [showAddPoint, setShowAddPoint] = useState(false);
  const [newPoint, setNewPoint] = useState({ side: '', title: '', content: '' });
  const [addingPoint, setAddingPoint] = useState(false);
  const [showJudgeModal, setShowJudgeModal] = useState(false);
  const [judges, setJudges] = useState([]); // [{ _id, name, avatar, email }]
  const [assigningJudges, setAssigningJudges] = useState(false);
  const [showWinnerModal, setShowWinnerModal] = useState(false);
  const [winner, setWinner] = useState(null);
  const [finalRemarks, setFinalRemarks] = useState('');
  const [declaring, setDeclaring] = useState(false);

  // ── Fetch all debate data ──────────────────────────────────────────────────
  const fetchDebate = useCallback(async () => {
    try {
      const [debateRes, pointsRes, commentsRes] = await Promise.all([
        api.get(`/debates/${id}`),
        api.get(`/debates/${id}/points`),
        api.get(`/debates/${id}/comments`)
      ]);
      setDebate(debateRes.data);
      setGovernmentPoints(pointsRes.data.governmentPoints);
      setOppositionPoints(pointsRes.data.oppositionPoints);
      setComments(commentsRes.data.comments);
    } catch (error) {
      console.error('Error fetching debate:', error);
      toast.error('Failed to load debate');
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { fetchDebate(); }, [fetchDebate]);

  // ── Computed helpers ───────────────────────────────────────────────────────
  const currentUserSide = debate
    ? (Array.isArray(debate.governmentParticipants) ? debate.governmentParticipants : [])
        .some(p => String(p._id || p) === String(user?._id))
      ? 'government'
      : (Array.isArray(debate.oppositionParticipants) ? debate.oppositionParticipants : [])
          .some(p => String(p._id || p) === String(user?._id))
        ? 'opposition'
        : null
    : null;

  const isOnGov = currentUserSide === 'government';
  const isOnOpp = currentUserSide === 'opposition';
  const isParticipant = isOnGov || isOnOpp;
  const canJoin = debate?.status === 'open' && !isParticipant && isGuru();
  const isCreator = debate?.createdBy?._id === user?._id;

  // ── Join debate ────────────────────────────────────────────────────────────
  const handleJoin = async () => {
    if (!joinSide) return;
    setJoining(true);
    try {
      await api.post(`/debates/${id}/join`, { side: joinSide });
      toast.success(`Joined ${joinSide} side!`);
      await fetchDebate();
      setJoinSide(null);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to join');
    }
    setJoining(false);
  };

  // ── Add point ──────────────────────────────────────────────────────────────
  const handleAddPoint = async () => {
    if (!newPoint.content.trim()) return;
    setAddingPoint(true);
    try {
      await api.post(`/debates/${id}/points`, {
        side: newPoint.side || currentUserSide,
        title: newPoint.title.trim(),
        content: newPoint.content.trim()
      });
      toast.success('Point added!');
      setNewPoint({ side: currentUserSide, title: '', content: '' });
      setShowAddPoint(false);
      await fetchDebate();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to add point');
    }
    setAddingPoint(false);
  };

  // ── Reply to point ─────────────────────────────────────────────────────────
  const handleReply = async (pointId, content) => {
    try {
      await api.post(`/debates/${id}/points/${pointId}/reply`, { content, references: [] });
      toast.success('Reply submitted!');
      await fetchDebate();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to reply');
    }
  };

  // ── Assign judges (Admin) ──────────────────────────────────────────────────
  const handleAssignJudges = async () => {
    const judgeIds = judges.map(j => j._id);
    if (judgeIds.length === 0) return;
    setAssigningJudges(true);
    try {
      await api.post(`/debates/${id}/judges`, { judgeIds });
      toast.success('Judges assigned!');
      setShowJudgeModal(false);
      await fetchDebate();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to assign judges');
    }
    setAssigningJudges(false);
  };

  // ── Declare winner (Admin) ─────────────────────────────────────────────────
  const handleDeclareWinner = async () => {
    if (!winner) return;
    setDeclaring(true);
    try {
      await api.post(`/debates/${id}/winner`, { winner, finalRemarks: finalRemarks.trim() });
      toast.success(`Winner declared: ${winner} side!`);
      setShowWinnerModal(false);
      await fetchDebate();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to declare winner');
    }
    setDeclaring(false);
  };

  // ── Add comment ────────────────────────────────────────────────────────────
  const handleAddComment = async (comment) => {
    try {
      await api.post(`/debates/${id}/comments`, { comment });
      toast.success('Comment posted!');
      const res = await api.get(`/debates/${id}/comments`);
      setComments(res.data.comments);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to post comment');
      throw error;
    }
  };

  // ── Loading/Error ──────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="max-w-6xl mx-auto py-16 text-center">
        <div className="animate-pulse space-y-4 max-w-2xl mx-auto">
          <div className="h-8 bg-gray-200 rounded w-2/3 mx-auto"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2 mx-auto"></div>
          <div className="h-32 bg-gray-200 rounded-xl"></div>
        </div>
      </div>
    );
  }

  if (!debate) {
    return (
      <div className="max-w-4xl mx-auto text-center py-12">
        <h1 className="text-2xl font-bold mb-4">Debate not found</h1>
        <Link to="/debates" className="text-orange-600 hover:underline">Browse all debates →</Link>
      </div>
    );
  }

  const st = STATUS_MAP[debate.status] || {};
  const canAddPoint = (isOnGov || isOnOpp) && ['open', 'active'].includes(debate.status);

  return (
    <div className="max-w-7xl mx-auto">
      {/* Back link */}
      <Link to="/debates" className="inline-flex items-center text-sm text-gray-500 hover:text-orange-600 mb-4">
        <FiArrowLeft className="mr-1" /> All Debates
      </Link>

      {/* ── Header Card ──────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 mb-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-2xl font-bold text-gray-800">{debate.title}</h1>
              <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${st.color || 'bg-gray-100'}`}>
                <span>{st.icon}</span>
                <span>{st.label}</span>
              </span>
            </div>
            <blockquote className="border-l-4 border-orange-400 pl-4 italic text-gray-600 my-3">
              "{debate.motion}"
            </blockquote>
            {debate.description && (
              <p className="text-sm text-gray-600 mt-2">{debate.description}</p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-col gap-2">
            {/* Join buttons */}
            {canJoin && !joinSide && (
              <div className="flex gap-2">
                <button
                  onClick={() => setJoinSide('government')}
                  className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg font-medium hover:bg-blue-700 transition-colors"
                >
                  Join Government
                </button>
                <button
                  onClick={() => setJoinSide('opposition')}
                  className="px-4 py-2 bg-red-600 text-white text-sm rounded-lg font-medium hover:bg-red-700 transition-colors"
                >
                  Join Opposition
                </button>
              </div>
            )}
            {joinSide && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-center">
                <p className="text-sm text-blue-800 mb-2">Join <strong>{joinSide}</strong> side?</p>
                <div className="flex gap-2 justify-center">
                  <button onClick={handleJoin} disabled={joining} className="px-4 py-1.5 bg-blue-600 text-white text-xs rounded-lg hover:bg-blue-700 disabled:opacity-50">
                    {joining ? 'Joining...' : 'Confirm'}
                  </button>
                  <button onClick={() => setJoinSide(null)} className="px-4 py-1.5 bg-gray-200 text-gray-700 text-xs rounded-lg hover:bg-gray-300">
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {isParticipant && canAddPoint && (
              <button
                onClick={() => setShowAddPoint(!showAddPoint)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 text-white text-sm rounded-lg font-medium hover:bg-orange-700 transition-colors"
              >
                <FiPlus size={16} />
                {showAddPoint ? 'Cancel' : `Add ${currentUserSide === 'government' ? 'Government' : 'Opposition'} Point`}
              </button>
            )}
          </div>
        </div>

        {/* Participants */}
        <div className="flex flex-wrap gap-6 mt-4 pt-4 border-t border-gray-100">
          <div>
            <p className="text-xs text-gray-500 mb-1">
              <FiUsers className="inline mr-1" />
              Proposed by
            </p>
            <div className="flex items-center gap-1">
              <span className="text-sm font-medium">{debate.createdBy?.name || 'Unknown'}</span>
            </div>
          </div>
          <div>
            <p className="text-xs text-blue-600 mb-1">🏛️ Government</p>
            <div className="flex flex-wrap gap-1">
              {debate.governmentParticipants?.length > 0 ? (
                debate.governmentParticipants.map(p => (
                  <span key={p._id || p} className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                    {p.name || 'Unknown'}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-400">No participants yet</span>
              )}
            </div>
          </div>
          <div>
            <p className="text-xs text-red-600 mb-1">🗣️ Opposition</p>
            <div className="flex flex-wrap gap-1">
              {debate.oppositionParticipants?.length > 0 ? (
                debate.oppositionParticipants.map(p => (
                  <span key={p._id || p} className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                    {p.name || 'Unknown'}
                  </span>
                ))
              ) : (
                <span className="text-xs text-gray-400">No participants yet</span>
              )}
            </div>
          </div>
          {debate.judges?.length > 0 && (
            <div>
              <p className="text-xs text-purple-600 mb-1">
                <FiShield className="inline mr-1" />
                Judges
              </p>
              <div className="flex flex-wrap gap-1">
                {debate.judges.map(j => (
                  <span key={j._id || j} className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">
                    {j.name || 'Unknown'}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Winner badge */}
        {debate.status === 'completed' && debate.winner && (
          <div className={`mt-4 p-3 rounded-lg text-center font-semibold ${debate.winner === 'government' ? 'bg-blue-100 text-blue-800' : 'bg-red-100 text-red-800'}`}>
            🏆 Winner: {debate.winner === 'government' ? 'Government' : 'Opposition'} Side
          </div>
        )}
        {debate.finalRemarks && (
          <div className="mt-2 p-3 bg-gray-50 rounded-lg text-sm text-gray-600 italic">
            "{debate.finalRemarks}"
          </div>
        )}
      </div>

      {/* ── Add Point Form ───────────────────────────────────────────────────── */}
      {showAddPoint && (
        <div className="bg-white rounded-xl shadow-sm border border-orange-200 p-5 mb-6">
          <h3 className="font-semibold text-gray-800 mb-3">
            Add {currentUserSide === 'government' ? 'Government' : 'Opposition'} Point
          </h3>
          <div className="space-y-3">
            {/* Shloka autocomplete info */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-start gap-2">
              <FiInfo className="text-blue-600 mt-0.5 flex-shrink-0" size={16} />
              <p className="text-xs text-blue-800">
                Type <code className="bg-white px-1 rounded font-mono">@BG 3.4</code> to auto-attach Bhagavad Gita verse,
                or <code className="bg-white px-1 rounded font-mono">@SB 1.2.3</code> for Srimad Bhagavatam.
                Also supported: <code className="bg-white px-1 rounded font-mono">@CC adi 1.1</code>, <code className="bg-white px-1 rounded font-mono">@ISO 1</code>.
              </p>
            </div>
            <input
              type="text"
              value={newPoint.title}
              onChange={(e) => setNewPoint(prev => ({ ...prev, title: e.target.value }))}
              placeholder="Point title (optional)"
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              maxLength={300}
            />
            <ShlokaAutocomplete
              value={newPoint.content}
              onChange={(value) => setNewPoint(prev => ({ ...prev, content: value }))}
              placeholder="Write your argument with scriptural references (e.g. @BG 3.4)..."
              rows={5}
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowAddPoint(false)}
                className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2"
              >
                Cancel
              </button>
              <button
                onClick={handleAddPoint}
                disabled={addingPoint || !newPoint.content.trim()}
                className="inline-flex items-center gap-1 text-sm bg-orange-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-orange-700 disabled:opacity-50"
              >
                <FiSend size={14} />
                {addingPoint ? 'Submitting...' : 'Submit Point'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Admin Actions ────────────────────────────────────────────────────── */}
      {isAdmin() && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6">
          <h3 className="font-semibold text-gray-700 mb-3 text-sm">🛡️ Admin Actions</h3>
          <div className="flex flex-wrap gap-3">
            {debate.status === 'pending' && (
              <>
                <button
                  onClick={async () => {
                    try {
                      await api.put(`/debates/${id}/approve`, { approved: true });
                      toast.success('Debate approved!');
                      await fetchDebate();
                    } catch (err) {
                      toast.error('Failed to approve');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-green-600 text-white text-sm rounded-lg font-medium hover:bg-green-700"
                >
                  <FiCheck size={14} /> Approve
                </button>
                <button
                  onClick={async () => {
                    try {
                      const reason = prompt('Reason for rejection (optional):');
                      await api.put(`/debates/${id}/approve`, { approved: false, reason });
                      toast.success('Debate rejected');
                      await fetchDebate();
                    } catch (err) {
                      toast.error('Failed to reject');
                    }
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 bg-red-600 text-white text-sm rounded-lg font-medium hover:bg-red-700"
                >
                  <FiX size={14} /> Reject
                </button>
              </>
            )}
            {['active'].includes(debate.status) && (
              <button
                onClick={() => setShowJudgeModal(true)}
                className="inline-flex items-center gap-1 px-4 py-2 bg-purple-600 text-white text-sm rounded-lg font-medium hover:bg-purple-700"
              >
                <FiShield size={14} /> Assign Judges
              </button>
            )}
            {debate.status === 'judging' && (
              <button
                onClick={() => setShowWinnerModal(true)}
                className="inline-flex items-center gap-1 px-4 py-2 bg-amber-600 text-white text-sm rounded-lg font-medium hover:bg-amber-700"
              >
                <FiAward size={14} /> Declare Winner
              </button>
            )}
            {(debate.status === 'completed') && (
              <span className="inline-flex items-center gap-1 px-4 py-2 bg-gray-200 text-gray-600 text-sm rounded-lg">
                <FiLock size={14} /> Debate Locked
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Points (Two Columns) ─────────────────────────────────────────────── */}
      {debate.status !== 'pending' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Government Column */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-3 h-3 rounded-full bg-blue-500"></div>
              <h2 className="text-lg font-bold text-gray-800">Government</h2>
              <span className="text-xs text-gray-400">({governmentPoints.length} points)</span>
            </div>
            {governmentPoints.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-400 text-sm">
                {debate.status === 'open'
                  ? 'Waiting for Government to present arguments...'
                  : 'No points from Government yet'}
              </div>
            ) : (
              governmentPoints.map(point => (
                <ThreadedPoint
                  key={point._id}
                  point={point}
                  onReply={handleReply}
                  currentUserSide={currentUserSide}
                  canReply={isParticipant}
                  debateStatus={debate.status}
                />
              ))
            )}
          </div>

          {/* Opposition Column */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-3 h-3 rounded-full bg-red-500"></div>
              <h2 className="text-lg font-bold text-gray-800">Opposition</h2>
              <span className="text-xs text-gray-400">({oppositionPoints.length} points)</span>
            </div>
            {oppositionPoints.length === 0 ? (
              <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center text-gray-400 text-sm">
                {debate.status === 'open'
                  ? 'Waiting for Opposition to present arguments...'
                  : 'No points from Opposition yet'}
              </div>
            ) : (
              oppositionPoints.map(point => (
                <ThreadedPoint
                  key={point._id}
                  point={point}
                  onReply={handleReply}
                  currentUserSide={currentUserSide}
                  canReply={isParticipant}
                  debateStatus={debate.status}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* ── Community Comments ───────────────────────────────────────────────── */}
      <CommunityComments
        debateId={id}
        comments={comments}
        onAddComment={handleAddComment}
        currentUser={user}
      />

      {/* ── Judge Selection Modal ────────────────────────────────────────────── */}
      {showJudgeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
            <div className="flex items-center gap-2 mb-4">
              <FiShield className="text-purple-600" size={20} />
              <h3 className="text-lg font-semibold text-gray-800">Assign Judges</h3>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              Search and select Gurus to assign as impartial judges for this debate.
              Judges must not be current participants or the debate creator.
            </p>
            <div className="bg-purple-50 border border-purple-200 rounded-lg p-3 mb-4">
              <div className="flex items-start gap-2">
                <FiInfo size={16} className="text-purple-600 mt-0.5 flex-shrink-0" />
                <p className="text-xs text-purple-800">
                  Start typing a guru's name (e.g. <strong>"prab"</strong> for Prabhupada) and select from the dropdown.
                  The debate will move to the <strong>Judging</strong> phase after assigning.
                </p>
              </div>
            </div>
            <GuruAutocomplete
              value={judges}
              onChange={setJudges}
            />
            <div className="flex justify-end gap-2 mt-5 pt-3 border-t border-gray-100">
              <button
                onClick={() => { setShowJudgeModal(false); setJudges([]); }}
                className="text-sm text-gray-500 px-4 py-2 hover:text-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleAssignJudges}
                disabled={assigningJudges || judges.length === 0}
                className="inline-flex items-center gap-1.5 text-sm bg-purple-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-purple-700 disabled:opacity-50 transition-colors"
              >
                <FiShield size={14} />
                {assigningJudges ? 'Assigning...' : `Assign ${judges.length} Judge${judges.length !== 1 ? 's' : ''}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Winner Declaration Modal ─────────────────────────────────────────── */}
      {showWinnerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl p-6 max-w-md w-full">
            <h3 className="font-semibold text-gray-800 mb-3">Declare Winner</h3>
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Winning Side</label>
                <div className="flex gap-3">
                  <button
                    onClick={() => setWinner('government')}
                    className={`flex-1 px-4 py-3 rounded-lg text-sm font-medium border-2 transition-colors ${winner === 'government' ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:border-blue-300'}`}
                  >
                    🏛️ Government
                  </button>
                  <button
                    onClick={() => setWinner('opposition')}
                    className={`flex-1 px-4 py-3 rounded-lg text-sm font-medium border-2 transition-colors ${winner === 'opposition' ? 'border-red-500 bg-red-50 text-red-700' : 'border-gray-200 text-gray-600 hover:border-red-300'}`}
                  >
                    🗣️ Opposition
                  </button>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700 mb-1 block">Final Remarks (optional)</label>
                <textarea
                  value={finalRemarks}
                  onChange={(e) => setFinalRemarks(e.target.value)}
                  placeholder="Share concluding thoughts on this debate..."
                  rows={3}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
                  maxLength={3000}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowWinnerModal(false)} className="text-sm text-gray-500 px-4 py-2">Cancel</button>
              <button onClick={handleDeclareWinner} disabled={declaring || !winner} className="text-sm bg-amber-600 text-white px-5 py-2 rounded-lg font-medium hover:bg-amber-700 disabled:opacity-50">
                {declaring ? 'Declaring...' : '🏆 Declare Winner'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DebateDetail;
