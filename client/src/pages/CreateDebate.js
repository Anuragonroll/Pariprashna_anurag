import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { FiArrowLeft, FiSend, FiInfo } from 'react-icons/fi';
import toast from 'react-hot-toast';

const CreateDebate = () => {
  const { user, isGuru } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    title: '',
    motion: '',
    description: '',
    notes: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});

  // Redirect if not guru
  React.useEffect(() => {
    if (!isGuru()) {
      navigate('/debates');
    }
  }, [isGuru, navigate]);

  const validate = () => {
    const errs = {};
    if (!form.title.trim()) errs.title = 'Title is required';
    if (!form.motion.trim()) errs.motion = 'Motion is required';
    if (form.title.length > 200) errs.title = 'Title must be under 200 characters';
    if (form.motion.length > 500) errs.motion = 'Motion must be under 500 characters';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await api.post('/debates', form);
      toast.success('Debate proposal submitted for admin approval!');
      navigate(`/debates/${res.data._id}`);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create debate');
    }
    setSubmitting(false);
  };

  const handleChange = (field, value) => {
    setForm(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
  };

  return (
    <div className="max-w-3xl mx-auto">
      <Link
        to="/debates"
        className="inline-flex items-center text-sm text-gray-500 hover:text-orange-600 mb-6"
      >
        <FiArrowLeft className="mr-1" /> Back to Debates
      </Link>

      <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-orange-600 to-orange-700 px-6 py-5">
          <h1 className="text-xl font-bold text-white">Propose a Śāstrārtha Debate</h1>
          <p className="text-orange-100 text-sm mt-1">
            Create a formal debate motion for Guru discussion
          </p>
        </div>

        {/* Info notice */}
        <div className="bg-orange-50 border-b border-orange-200 px-6 py-3 flex items-start gap-2">
          <FiInfo className="text-orange-600 mt-0.5 flex-shrink-0" />
          <p className="text-xs text-orange-800">
            Your proposal will be reviewed by an admin. Once approved, other Gurus can join as Government or Opposition.
            You cannot participate as a debater if you created the debate — only as an observer or judge.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Title */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Debate Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => handleChange('title', e.target.value)}
              placeholder="e.g., The Role of Idol Worship in Moksha"
              className={`w-full border ${errors.title ? 'border-red-400' : 'border-gray-300'} rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-orange-400`}
              maxLength={200}
            />
            <div className="flex justify-between mt-1">
              {errors.title && <p className="text-red-500 text-xs">{errors.title}</p>}
              <p className="text-gray-400 text-xs ml-auto">{form.title.length}/200</p>
            </div>
          </div>

          {/* Motion */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Motion <span className="text-red-500">*</span>
            </label>
            <textarea
              value={form.motion}
              onChange={(e) => handleChange('motion', e.target.value)}
              placeholder="e.g., Is idol worship essential for attaining moksha?"
              rows={2}
              className={`w-full border ${errors.motion ? 'border-red-400' : 'border-gray-300'} rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-orange-400 resize-none`}
              maxLength={500}
            />
            <div className="flex justify-between mt-1">
              {errors.motion && <p className="text-red-500 text-xs">{errors.motion}</p>}
              <p className="text-gray-400 text-xs ml-auto">{form.motion.length}/500</p>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              A single, clear sentence that defines the exact statement being debated. This cannot be changed later.
            </p>
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Description
            </label>
            <textarea
              value={form.description}
              onChange={(e) => handleChange('description', e.target.value)}
              placeholder="Provide context, background, and scope of the debate..."
              rows={4}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
              maxLength={2000}
            />
            <p className="text-gray-400 text-xs mt-1 text-right">{form.description.length}/2000</p>
          </div>

          {/* Notes */}
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              Private Notes (for admin review)
            </label>
            <textarea
              value={form.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
              placeholder="Any additional notes for the admin reviewing this proposal..."
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-orange-400"
              maxLength={2000}
            />
          </div>

          {/* Submit */}
          <div className="flex items-center justify-end gap-3 pt-2 border-t border-gray-100">
            <Link to="/debates" className="text-sm text-gray-500 hover:text-gray-700">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 bg-orange-600 text-white px-6 py-2.5 rounded-lg font-semibold hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? (
                <>Submitting...</>
              ) : (
                <><FiSend size={16} /> Submit for Approval</>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Guidelines */}
      <div className="mt-6 bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-800 mb-3">📋 Guidelines for a Good Motion</h3>
        <ul className="space-y-2 text-sm text-gray-600">
          <li className="flex items-start gap-2">
            <span className="text-orange-600 mt-0.5">•</span>
            <span><strong>Clear and focused</strong> — The motion should be a single, debatable statement.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-orange-600 mt-0.5">•</span>
            <span><strong>Scripturally grounded</strong> — Good debates reference śāstra (scripture) as evidence.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-orange-600 mt-0.5">•</span>
            <span><strong>Not overly broad</strong> — Narrow motions lead to deeper, more fruitful debates.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-orange-600 mt-0.5">•</span>
            <span><strong>Respectful tone</strong> — Remember: this is a scholarly pursuit of truth, not a contest.</span>
          </li>
        </ul>
      </div>
    </div>
  );
};

export default CreateDebate;
