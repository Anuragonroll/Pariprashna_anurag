import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { FiCheck, FiX, FiAward, FiClock, FiInfo, FiEdit, FiStar } from 'react-icons/fi';
import toast from 'react-hot-toast';

const GuruPortal = () => {
  const { user, isGuru } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending');

  useEffect(() => {
    if (!isGuru()) {
      toast.error('Access denied. Guru privileges required.');
      return;
    }
    fetchDashboard();
    fetchProfile();
  }, [isGuru]);

  const fetchDashboard = async () => {
    try {
      const res = await api.get('/guru/dashboard');
      setDashboard(res.data);
    } catch (error) {
      toast.error('Error loading dashboard');
    }
  };

  const fetchProfile = async () => {
    try {
      const res = await api.get('/guru/profile');
      setProfile(res.data);
    } catch (error) {
      // profile may not exist yet
    }
    setLoading(false);
  };

  const handleVerify = async (answerId, note) => {
    try {
      await api.post(`/guru/verify/${answerId}`, { note });
      toast.success('Answer verified!');
      fetchDashboard();
      fetchProfile();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error verifying answer');
    }
  };

  const handleUnverify = async (answerId) => {
    try {
      await api.post(`/guru/unverify/${answerId}`);
      toast.success('Verification removed');
      fetchDashboard();
      fetchProfile();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Error removing verification');
    }
  };

  if (!isGuru()) {
    return (
      <div className="max-w-4xl mx-auto text-center py-12">
        <h1 className="text-3xl font-bold mb-4">Guru Portal</h1>
        <p className="text-gray-600 mb-6">You need guru privileges to access this page.</p>
        <Link to="/login" className="bg-orange-600 text-white px-6 py-3 rounded-lg">
          Login as Guru
        </Link>
      </div>
    );
  }

  if (loading) return <div className="text-center py-8">Loading...</div>;

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <h1 className="text-3xl font-bold">Guru Portal</h1>
        <div className="flex items-center space-x-2">
          <FiAward className="text-yellow-500" size={24} />
          <span className="font-semibold">{user.role?.charAt(0).toUpperCase() + user.role?.slice(1)}</span>
        </div>
      </div>

      <div className="bg-gradient-to-br from-orange-50 to-yellow-50 border border-orange-200 rounded-lg p-4 mb-6">
        <div className="flex items-start gap-3">
          <FiInfo className="text-orange-700 mt-0.5" size={20} />
          <div className="text-sm text-orange-900 flex-1">
            <div className="font-semibold mb-1">Your moderator powers</div>
            <ul className="list-disc list-inside space-y-1 text-xs">
              <li>Verify answers as a guru from the &quot;Pending Verification&quot; tab below.</li>
              <li>On any question, you can <strong>add or remove tags</strong> and <strong>delete the question</strong> if it breaks etiquette.</li>
              <li>On any comment, hover to <strong>badge it</strong> as Insightful / Helpful / Scriptural / Clarification / Verified.</li>
              <li>When you post an answer, type <code className="bg-white px-1 rounded">@BG 7.8</code>, <code className="bg-white px-1 rounded">@SB 1.2.3</code>, or <code className="bg-white px-1 rounded">@CC adi 1.1</code> to auto-attach the shloka from vedabase.io.</li>
            </ul>
          </div>
        </div>
      </div>

      {profile && (
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex items-start gap-4">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-orange-200 to-yellow-200 flex items-center justify-center text-orange-700 font-bold text-3xl flex-shrink-0 overflow-hidden">
              {profile.photo ? (
                <img src={profile.photo} alt={profile.displayName} className="w-full h-full object-cover" />
              ) : (
                profile.displayName?.charAt(0).toUpperCase()
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-2xl font-bold">
                  {profile.honorific ? `${profile.honorific} ` : ''}{profile.displayName}
                </h2>
                {profile.tier === 'acharya' && <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-0.5 rounded">Acharya</span>}
                {profile.tier === 'guru' && <span className="bg-purple-100 text-purple-800 text-xs px-2 py-0.5 rounded">Guru</span>}
                {profile.isFeatured && <span className="bg-orange-100 text-orange-800 text-xs px-2 py-0.5 rounded flex items-center"><FiStar size={10} className="mr-1" /> Featured</span>}
              </div>
              {profile.sampradaya && <div className="text-sm text-gray-600 mt-1">{profile.sampradaya}</div>}
              {profile.shortBio && <p className="text-sm text-gray-700 mt-2 italic">"{profile.shortBio}"</p>}
              {profile.expertise?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {profile.expertise.map((e, i) => (
                    <span key={i} className="text-xs bg-orange-50 text-orange-800 px-2 py-0.5 rounded">{e}</span>
                  ))}
                </div>
              )}
            </div>
            <Link
              to={`/profile/${user._id || user.id}`}
              className="text-gray-500 hover:text-orange-600 flex items-center text-sm flex-shrink-0"
              title="View public profile"
            >
              <FiEdit className="mr-1" /> View profile
            </Link>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t">
            <div className="text-center">
              <div className="text-2xl font-bold text-orange-700">{profile.stats?.answersPosted || 0}</div>
              <div className="text-xs text-gray-500">Answers Posted</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-green-700">{profile.stats?.answersVerified || 0}</div>
              <div className="text-xs text-gray-500">Verified</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-purple-700">{profile.stats?.commentsBadged || 0}</div>
              <div className="text-xs text-gray-500">Comments Badged</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-red-700">{profile.stats?.questionsModerated || 0}</div>
              <div className="text-xs text-gray-500">Moderated</div>
            </div>
          </div>
          <div className="text-xs text-gray-500 mt-3">
            ✏️ To update your public profile, contact an admin — they can edit any field including bio, lineage, sampradaya, expertise, photo, and social links.
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        <div className="bg-white rounded-lg shadow-md p-6 text-center">
          <FiClock className="text-4xl text-orange-500 mx-auto mb-2" />
          <div className="text-3xl font-bold">{dashboard?.stats?.pendingCount || 0}</div>
          <div className="text-gray-600">Pending Verifications</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-6 text-center">
          <FiCheck className="text-4xl text-green-500 mx-auto mb-2" />
          <div className="text-3xl font-bold">{dashboard?.stats?.verifiedCount || 0}</div>
          <div className="text-gray-600">Verified by You</div>
        </div>
        <div className="bg-white rounded-lg shadow-md p-6 text-center">
          <FiAward className="text-4xl text-yellow-500 mx-auto mb-2" />
          <div className="text-3xl font-bold">{dashboard?.stats?.totalAnswers || 0}</div>
          <div className="text-gray-600">Total Answers</div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-md">
        <div className="border-b">
          <div className="flex">
            <button
              onClick={() => setActiveTab('pending')}
              className={`px-6 py-4 font-semibold ${activeTab === 'pending' ? 'border-b-2 border-orange-600 text-orange-600' : 'text-gray-500'}`}
            >
              Pending Verification ({dashboard?.stats?.pendingCount || 0})
            </button>
            <button
              onClick={() => setActiveTab('verified')}
              className={`px-6 py-4 font-semibold ${activeTab === 'verified' ? 'border-b-2 border-orange-600 text-orange-600' : 'text-gray-500'}`}
            >
              Verified by You
            </button>
          </div>
        </div>

        <div className="p-6">
          {activeTab === 'pending' ? (
            <div className="space-y-4">
              {dashboard?.pendingVerifications?.length === 0 ? (
                <p className="text-center text-gray-500 py-8">No pending verifications</p>
              ) : (
                dashboard?.pendingVerifications?.map(answer => (
                  <div key={answer._id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between">
                      <div>
                        <Link to={`/questions/${answer.question?._id}`} className="font-semibold text-lg hover:text-orange-600">
                          {answer.question?.title}
                        </Link>
                        <p className="text-sm text-gray-500 mt-1">
                          Answer by {answer.author?.name} • {new Date(answer.createdAt).toLocaleDateString()}
                        </p>
                        <div className="mt-2 text-sm text-gray-700 line-clamp-3">
                          {answer.body?.substring(0, 200)}...
                        </div>
                      </div>
                      <div className="flex space-x-2">
                        <button
                          onClick={() => {
                            const note = prompt('Add verification note (optional):');
                            handleVerify(answer._id, note);
                          }}
                          className="bg-green-600 text-white px-4 py-2 rounded-lg flex items-center hover:bg-green-700"
                        >
                          <FiCheck className="mr-1" /> Verify
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {dashboard?.verifiedByMe?.length === 0 ? (
                <p className="text-center text-gray-500 py-8">You haven't verified any answers yet</p>
              ) : (
                dashboard?.verifiedByMe?.map(answer => (
                  <div key={answer._id} className="border rounded-lg p-4 bg-green-50">
                    <div className="flex items-start justify-between">
                      <div>
                        <Link to={`/questions/${answer.question?._id}`} className="font-semibold text-lg hover:text-orange-600">
                          {answer.question?.title}
                        </Link>
                        <p className="text-sm text-gray-500 mt-1">
                          Answer by {answer.author?.name} • Verified {new Date(answer.verifiedAt).toLocaleDateString()}
                        </p>
                        {answer.verificationNote && (
                          <p className="text-sm text-green-700 mt-2 italic">
                            "{answer.verificationNote}"
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => handleUnverify(answer._id)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <FiX size={20} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default GuruPortal;
