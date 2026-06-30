import React, { useState, useRef, useEffect } from 'react';
import { FiShare2, FiCheck } from 'react-icons/fi';
import {
  FaWhatsapp,
  FaTwitter,
  FaFacebookF,
  FaTelegramPlane,
  FaLinkedinIn,
  FaLink,
} from 'react-icons/fa';
import toast from 'react-hot-toast';

const PLATFORMS = [
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    icon: FaWhatsapp,
    color: 'hover:bg-green-50 hover:text-green-600',
    url: (u, t) => `https://wa.me/?text=${encodeURIComponent(t + ' ' + u)}`,
  },
  {
    key: 'twitter',
    label: 'X (Twitter)',
    icon: FaTwitter,
    color: 'hover:bg-gray-100 hover:text-gray-800',
    url: (u, t) => `https://twitter.com/intent/tweet?text=${encodeURIComponent(t)}&url=${encodeURIComponent(u)}`,
  },
  {
    key: 'facebook',
    label: 'Facebook',
    icon: FaFacebookF,
    color: 'hover:bg-blue-50 hover:text-blue-600',
    url: (u) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}`,
  },
  {
    key: 'telegram',
    label: 'Telegram',
    icon: FaTelegramPlane,
    color: 'hover:bg-sky-50 hover:text-sky-600',
    url: (u, t) => `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}`,
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    icon: FaLinkedinIn,
    color: 'hover:bg-blue-50 hover:text-blue-700',
    url: (u, t) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(u)}`,
  },
];

const ShareButton = ({ title, url, size = 20, className = '' }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const shareUrl = url || window.location.href;
  const shareText = title ? `${title} — Pariprashna` : 'Check this out on Pariprashna';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Link copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link');
    }
    setOpen(false);
  };

  const handlePlatformShare = (platform) => {
    const fullUrl = platform.url(shareUrl, shareText);
    window.open(fullUrl, '_blank', 'noopener,noreferrer');
    setOpen(false);
  };

  const handleClick = () => {
    if (navigator.share) {
      navigator.share({ title: shareText, url: shareUrl }).catch(() => {});
      return;
    }
    setOpen((o) => !o);
  };

  // Use native Web Share API first (great on mobile), fallback to dropdown
  return (
    <div className={`relative ${className}`} ref={ref}>
      <button
        onClick={handleClick}
        className="text-gray-400 hover:text-orange-600 transition-colors p-1 rounded hover:bg-orange-50"
        title="Share"
      >
        <FiShare2 size={size} />
      </button>

      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 bg-white rounded-xl shadow-lg border border-gray-200 py-2 min-w-[180px] z-50">
          {/* Arrow */}
          <div className="absolute left-1/2 -translate-x-1/2 top-full w-3 h-3 bg-white border-r border-b border-gray-200 rotate-45 -mt-1.5" />

          <div className="px-3 pb-1.5 text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
            Share to
          </div>

          {PLATFORMS.map((p) => (
            <button
              key={p.key}
              onClick={() => handlePlatformShare(p)}
              className={`w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 ${p.color} transition-colors`}
            >
              <p.icon size={16} />
              {p.label}
            </button>
          ))}

          <div className="border-t border-gray-100 my-1" />

          <button
            onClick={handleCopyLink}
            className={`w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors`}
          >
            {copied ? <FiCheck size={16} className="text-green-600" /> : <FaLink size={16} />}
            {copied ? 'Copied!' : 'Copy Link'}
          </button>
        </div>
      )}
    </div>
  );
};

export default ShareButton;
