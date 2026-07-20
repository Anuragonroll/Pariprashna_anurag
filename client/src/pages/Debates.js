import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { FiPlus, FiFilter, FiChevronRight, FiUsers, FiShield, FiBookOpen } from 'react-icons/fi';

const STATUS_MAP = {
  pending: { label: 'Pending Approval', color: 'bg-yellow-100 text-yellow-800', icon: '⏳' },
  open: { label: 'Open for Participation', color: 'bg-green-100 text-green-800', icon: '📢' },
  active: { label: 'Active', color: 'bg-blue-100 text-blue-800', icon: '⚔️' },
  judging: { label: 'Judging', color: 'bg-purple-100 text-purple-800', icon: '⚖️' },
  completed: { label: 'Completed', color: 'bg-gray-100 text-gray-800', icon: '🏆' },
  rejected: { label: 'Rejected', color: 'bg-red-100 text-red-800', icon: '❌' }
};

const Debates = () => {
  const { isGuru } = useAuth();
  const [debates, setDebates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState('newest');

  useEffect(() => {
    fetchDebates();
  }, [statusFilter, sort]);

  const fetchDebates = async () => {
    setLoading(true);
    try {
      const params = { sort };
      if (statusFilter) params.status = statusFilter;
      const res = await api.get('/debates', { params });
      setDebates(res.data.debates);
    } catch (error) {
      console.error('Error fetching debates:', error);
    }
    setLoading(false);
  };

  const statusBadge = (status) => {
    const s = STATUS_MAP[status] || { label: status, color: 'bg-gray-100 text-gray-800', icon: '❓' };
    return (
      <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full ${s.color}`}>
        <span>{s.icon}</span>
        <span>{s.label}</span>
      </span>
    );
  };

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Śāstrārtha</h1>
          <p className="text-gray-500 mt-1">Structured scriptural debates between Gurus</p>
        </div>
        <div className="flex items-center gap-3 mt-4 md:mt-0">
          {isGuru() && (
            <Link
              to="/debates/create"
              className="inline-flex items-center gap-2 bg-orange-600 text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-orange-700 transition-colors shadow-sm"
            >
              <FiPlus size={18} />
              Propose Debate
            </Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4 mb-6 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2 text-gray-500">
          <FiFilter size={16} />
          <span className="text-sm font-medium">Filter:</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setStatusFilter('')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              !statusFilter ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            All
          </button>
          {Object.entries(STATUS_MAP).map(([key, val]) => (
            <button
              key={key}
              onClick={() => setStatusFilter(key)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                statusFilter === key ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {val.icon} {val.label}
            </button>
          ))}
        </div>
        <div className="ml-auto">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
          </select>
        </div>
      </div>

      {/* Loading */}
      {loading ? (
        <div className="text-center py-16">
          <div className="animate-pulse space-y-4 max-w-xl mx-auto">
            {[1, 2, 3].map(i => (
              <div key={i} className="h-24 bg-gray-200 rounded-xl"></div>
            ))}
          </div>
        </div>
      ) : debates.length === 0 ? (
        /* Empty State */
        <div className="text-center py-16 bg-white rounded-xl border border-dashed border-gray-300">
          <div className="text-5xl mb-4">🕉️</div>
          <h2 className="text-xl font-semibold text-gray-700 mb-2">No debates yet</h2>
          <p className="text-gray-500 mb-6 max-w-md mx-auto">
            Śāstrārtha is a formal, structured point-by-point scriptural debate between qualified Gurus.
          </p>
          {isGuru() ? (
            <Link
              to="/debates/create"
              className="inline-flex items-center gap-2 bg-orange-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-orange-700 transition-colors"
            >
              <FiPlus size={18} />
              Propose the First Debate
            </Link>
          ) : (
            <p className="text-sm text-gray-400">Only Gurus can propose debates</p>
          )}
        </div>
      ) : (
        /* Debate Cards */
        <div className="space-y-4">
          {debates.map(debate => (
            <Link
              key={debate._id}
              to={`/debates/${debate._id}`}
              className="block bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md hover:border-orange-300 transition-all duration-200 p-5"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-2">
                    <h2 className="text-lg font-bold text-gray-800 truncate">{debate.title}</h2>
                    {statusBadge(debate.status)}
                  </div>
                  <p className="text-gray-600 text-sm mb-3 line-clamp-2">{debate.motion}</p>
                  <div className="flex flex-wrap items-center gap-4 text-xs text-gray-500">
                    <span className="flex items-center gap-1">
                      <FiBookOpen className="text-orange-500" size={14} />
                      Proposed by {debate.createdBy?.name || 'Unknown'}
                    </span>
                    <span className="flex items-center gap-1">
                      <FiUsers size={14} />
                      Govt: {debate.governmentParticipants?.length || 0}
                    </span>
                    <span className="flex items-center gap-1">
                      <FiUsers size={14} />
                      Opp: {debate.oppositionParticipants?.length || 0}
                    </span>
                    {debate.judges?.length > 0 && (
                      <span className="flex items-center gap-1">
                        <FiShield size={14} />
                        Judges: {debate.judges.length}
                      </span>
                    )}
                    <span>{new Date(debate.createdAt).toLocaleDateString()}</span>
                  </div>
                </div>
                <FiChevronRight className="text-gray-300 ml-4 flex-shrink-0" size={20} />
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* Info Section */}
      <div className="mt-10 bg-gradient-to-r from-orange-50 to-amber-50 rounded-xl border border-orange-200 p-6">
        <h3 className="font-semibold text-gray-800 mb-2">What is Śāstrārtha? 🏛️</h3>
        <p className="text-sm text-gray-600 leading-relaxed">
          Śāstrārtha is a formal, structured point-by-point scriptural debate between qualified Gurus.
          Unlike public forums, debates follow a strict format with Government and Opposition sides,
          recursive counterpoints, and judging by impartial Gurus. The goal is to preserve scholarly
          discussions in an organized, citation-backed format.
        </p>
      </div>
    </div>
  );
};

export default Debates;
