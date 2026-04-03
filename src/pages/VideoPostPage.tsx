import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Share2,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { Comment } from '../types';
import { useAuth } from '../context/AuthContext';

const WHEEL_THRESHOLD = 45;
const SWIPE_THRESHOLD = 60;

export const VideoPostPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { posts, user, getUserById, toggleLike, toggleFollow, getComments, addComment } = useAuth();

  const [direction, setDirection] = useState<1 | -1>(1);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [actionError, setActionError] = useState('');
  const [isMuted, setIsMuted] = useState(true);

  const wheelLockTimeoutRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);

  const videoFeed = useMemo(() => posts.filter((post) => post.type === 'video'), [posts]);
  const currentIndex = useMemo(() => {
    const index = videoFeed.findIndex((post) => post.id === id);
    return index >= 0 ? index : 0;
  }, [videoFeed, id]);
  const currentVideo = videoFeed[currentIndex];
  const owner = currentVideo ? getUserById(currentVideo.userId) : undefined;
  const canFollow = !!currentVideo && !!user && user.id !== currentVideo.userId;
  const hasQueue = videoFeed.length > 1;

  const navigateVideo = useCallback(
    (step: 1 | -1) => {
      if (!hasQueue) return;
      const nextIndex = (currentIndex + step + videoFeed.length) % videoFeed.length;
      const target = videoFeed[nextIndex];
      if (!target) return;
      setDirection(step);
      setCommentsOpen(false);
      setActionError('');
      navigate(`/video/${target.id}`);
    },
    [currentIndex, hasQueue, navigate, videoFeed],
  );

  useEffect(() => {
    if (!currentVideo && videoFeed.length > 0) {
      navigate(`/video/${videoFeed[0].id}`, { replace: true });
    }
  }, [currentVideo, navigate, videoFeed]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (wheelLockTimeoutRef.current) {
        window.clearTimeout(wheelLockTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        navigateVideo(1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        navigateVideo(-1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [navigateVideo]);

  useEffect(() => {
    if (!currentVideo) return;
    setLoadingComments(true);
    setCommentText('');
    setActionError('');
    void getComments(currentVideo.id)
      .then((data) => setComments(data))
      .catch((err) => setActionError(err instanceof Error ? err.message : 'Unable to load comments'))
      .finally(() => setLoadingComments(false));
  }, [currentVideo?.id, getComments]);

  if (videoFeed.length === 0) {
    return <div className="pt-32 text-center">No videos available</div>;
  }

  if (!currentVideo) {
    return <div className="pt-32 text-center">Loading video...</div>;
  }

  const visibleCommentCount = Math.max(currentVideo.comments, comments.length);

  const handleQueueWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!hasQueue) return;
    if (Math.abs(event.deltaY) < WHEEL_THRESHOLD) return;
    event.preventDefault();
    if (wheelLockTimeoutRef.current !== null) return;
    navigateVideo(event.deltaY > 0 ? 1 : -1);
    wheelLockTimeoutRef.current = window.setTimeout(() => {
      wheelLockTimeoutRef.current = null;
    }, 360);
  };

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = event.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (!hasQueue || touchStartYRef.current === null) return;
    const endY = event.changedTouches[0]?.clientY;
    if (typeof endY !== 'number') return;
    const deltaY = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (Math.abs(deltaY) < SWIPE_THRESHOLD) return;
    navigateVideo(deltaY > 0 ? 1 : -1);
  };

  const handleLike = async () => {
    setActionError('');
    try {
      await toggleLike(currentVideo.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to like this post');
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/video/${currentVideo.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Destination diaries', text: currentVideo.caption, url });
        return;
      }
      await navigator.clipboard.writeText(url);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      setActionError(err instanceof Error ? err.message : 'Unable to share post');
    }
  };

  const handleCommentSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!commentText.trim()) return;
    setActionError('');
    try {
      const created = await addComment(currentVideo.id, commentText.trim());
      setComments((prev) => [created, ...prev]);
      setCommentText('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post comment');
    }
  };

  return (
    <div className="fixed inset-0 bg-black text-white select-none">
      <AnimatePresence custom={direction} mode="wait">
        <motion.section
          key={currentVideo.id}
          custom={direction}
          initial={{ y: direction > 0 ? '16%' : '-16%', opacity: 0.35 }}
          animate={{ y: '0%', opacity: 1 }}
          exit={{ y: direction > 0 ? '-16%' : '16%', opacity: 0.2 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="absolute inset-0"
          onWheel={handleQueueWheel}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <video
            key={currentVideo.id}
            src={currentVideo.content}
            className="absolute inset-0 w-full h-full object-cover"
            autoPlay
            playsInline
            muted={isMuted}
            onEnded={(event) => {
              event.currentTarget.currentTime = 0;
              if (hasQueue) {
                navigateVideo(1);
                return;
              }
              void event.currentTarget.play();
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/55" />

          <div className="absolute top-24 left-4 right-4 z-20 flex items-center justify-between">
            <Link to="/feed" className="bg-black/45 border border-white/20 rounded-full px-4 py-2 text-xs font-semibold tracking-[0.16em] uppercase">
              Back
            </Link>
            <div className="bg-black/45 border border-white/20 rounded-full px-4 py-2 text-xs font-semibold tracking-[0.16em] uppercase">
              {currentIndex + 1} / {videoFeed.length}
            </div>
          </div>

          <div className="absolute right-4 bottom-36 z-20 flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={handleLike}
              className={`bg-black/45 border border-white/20 rounded-2xl px-3 py-2 text-xs font-semibold flex flex-col items-center min-w-[58px] ${
                currentVideo.likedByViewer ? 'text-pink-400' : 'text-white'
              }`}
            >
              <Heart size={20} fill={currentVideo.likedByViewer ? 'currentColor' : 'none'} />
              <span className="mt-1">{currentVideo.likes}</span>
            </button>

            <button
              type="button"
              onClick={() => setCommentsOpen(true)}
              className="bg-black/45 border border-white/20 rounded-2xl px-3 py-2 text-xs font-semibold flex flex-col items-center min-w-[58px]"
            >
              <MessageCircle size={20} />
              <span className="mt-1">{visibleCommentCount}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="bg-black/45 border border-white/20 rounded-2xl px-3 py-2 text-xs font-semibold flex flex-col items-center min-w-[58px]"
            >
              <Share2 size={20} />
              <span className="mt-1">Share</span>
            </button>

            <button
              type="button"
              onClick={() => setIsMuted((prev) => !prev)}
              className="bg-black/45 border border-white/20 rounded-2xl p-3"
              aria-label={isMuted ? 'Unmute' : 'Mute'}
            >
              {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>

          <div className="absolute left-4 right-24 bottom-8 z-20">
            <div className="flex items-center gap-3 mb-3">
              <Link to={`/profile/${currentVideo.userId}`} className="flex items-center gap-3">
                <img src={currentVideo.userAvatar} alt={currentVideo.username} className="w-12 h-12 rounded-full border border-white/20" />
                <div>
                  <p className="font-bold">{currentVideo.username}</p>
                  <p className="text-xs text-white/60">{owner?.status || 'Creator'}</p>
                </div>
              </Link>
              {canFollow && (
                <button
                  type="button"
                  onClick={() => void toggleFollow(currentVideo.userId)}
                  className="bg-white text-black px-4 py-2 rounded-full text-xs font-bold flex items-center gap-2 hover:bg-white/90 transition-all"
                >
                  <UserPlus size={14} />
                  {owner?.isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
            <p className="text-sm md:text-base leading-relaxed">{currentVideo.caption}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {currentVideo.tags.map((tag) => (
                <span key={tag} className="text-xs bg-black/40 border border-white/15 px-2.5 py-1 rounded-full">
                  #{tag}
                </span>
              ))}
            </div>
            {hasQueue && (
              <p className="text-[11px] text-white/65 mt-4 uppercase tracking-[0.15em]">
                Swipe or scroll to loop posts infinitely
              </p>
            )}
            {actionError && <p className="text-red-400 text-xs mt-3">{actionError}</p>}
          </div>

          {hasQueue && (
            <>
              <button
                type="button"
                onClick={() => navigateVideo(-1)}
                className="absolute left-4 top-1/2 -translate-y-1/2 z-20 bg-black/45 border border-white/20 rounded-full p-2 hover:bg-black/65 transition-all"
                aria-label="Previous post"
              >
                <ChevronUp size={20} />
              </button>
              <button
                type="button"
                onClick={() => navigateVideo(1)}
                className="absolute left-4 top-1/2 translate-y-10 z-20 bg-black/45 border border-white/20 rounded-full p-2 hover:bg-black/65 transition-all"
                aria-label="Next post"
              >
                <ChevronDown size={20} />
              </button>
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <AnimatePresence>
        {commentsOpen && (
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: '0%' }}
            exit={{ y: '100%' }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="absolute inset-x-0 bottom-0 z-40 bg-black/92 border-t border-white/15 backdrop-blur-xl"
            onWheel={(event) => event.stopPropagation()}
            onTouchMove={(event) => event.stopPropagation()}
          >
            <div className="mx-auto max-w-3xl px-4 py-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold">Comments ({visibleCommentCount})</h3>
                <button
                  type="button"
                  onClick={() => setCommentsOpen(false)}
                  className="text-white/75 hover:text-white transition-colors"
                  aria-label="Close comments"
                >
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleCommentSubmit} className="flex gap-2 mb-4">
                <input
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  disabled={!user}
                  placeholder={user ? 'Add a comment...' : 'Login to add comments'}
                  className="flex-1 bg-white/5 border border-white/15 rounded-xl px-4 py-3 text-sm outline-none focus:border-indigo-500/60"
                />
                <button
                  type="submit"
                  disabled={!user || !commentText.trim()}
                  className="bg-indigo-600 disabled:bg-indigo-900/40 disabled:text-white/45 hover:bg-indigo-500 px-4 py-3 rounded-xl text-xs font-bold transition-all"
                >
                  Post
                </button>
              </form>

              <div className="max-h-[42vh] overflow-y-auto pr-1 space-y-4">
                {loadingComments && <p className="text-sm text-white/60">Loading comments...</p>}
                {!loadingComments && comments.length === 0 && (
                  <p className="text-sm text-white/60">No comments yet. Start the conversation.</p>
                )}
                {comments.map((comment) => (
                  <div key={comment.id} className="flex gap-3">
                    <img src={comment.userAvatar} alt={comment.username} className="w-9 h-9 rounded-full" />
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="text-sm font-semibold">{comment.username}</p>
                        <span className="text-[10px] text-white/40">{comment.timestamp}</span>
                      </div>
                      <p className="text-sm text-white/85">{comment.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
