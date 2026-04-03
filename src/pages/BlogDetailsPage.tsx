import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import { motion } from 'motion/react';
import { Calendar, Clock, Heart, MessageCircle, Share2, ArrowLeft, UserPlus } from 'lucide-react';
import type { Comment } from '../types';
import { useAuth } from '../context/AuthContext';

export const BlogDetailsPage = () => {
  const { id } = useParams();
  const { posts, user, getUserById, getComments, addComment, toggleLike, toggleFollow } = useAuth();
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);
  const [error, setError] = useState('');

  const blog = posts.find((post) => post.id === id && post.type === 'blog');
  const author = blog ? getUserById(blog.userId) : undefined;
  const canFollow = !!blog && !!user && user.id !== blog.userId;

  useEffect(() => {
    if (!blog) return;
    setLoadingComments(true);
    void getComments(blog.id)
      .then((data) => setComments(data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load comments'))
      .finally(() => setLoadingComments(false));
  }, [blog?.id]);

  if (!blog) return <div className="pt-32 text-center">Blog not found</div>;

  const handleLike = async () => {
    setError('');
    try {
      await toggleLike(blog.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to like this post');
    }
  };

  const handleCommentSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!commentText.trim()) return;

    setError('');
    try {
      const created = await addComment(blog.id, commentText.trim());
      setComments((prev) => [created, ...prev]);
      setCommentText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post comment');
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/blog/${blog.id}`;
    if (navigator.share) {
      await navigator.share({
        title: blog.title || 'Destination diaries',
        text: blog.caption,
        url,
      });
      return;
    }
    await navigator.clipboard.writeText(url);
  };

  return (
    <div className="pt-24 pb-20 px-4">
      <div className="max-w-4xl mx-auto">
        <Link to="/feed" className="inline-flex items-center gap-2 text-white/60 hover:text-white mb-8 transition-colors">
          <ArrowLeft size={20} />
          Back to feed
        </Link>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="aspect-[21/9] rounded-[40px] overflow-hidden mb-10">
            <img src={blog.thumbnail} className="w-full h-full object-cover" />
          </div>

          <div className="flex items-center gap-4 mb-6">
            <span className="bg-indigo-600/20 text-indigo-400 text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full">Blog</span>
            <div className="flex items-center gap-2 text-white/40 text-sm">
              <Clock size={14} />
              <span>8 min read</span>
            </div>
          </div>

          <h1 className="font-display text-4xl md:text-6xl font-bold mb-8 leading-tight">{blog.title}</h1>

          <div className="flex flex-wrap items-center justify-between gap-4 py-8 border-y border-white/10 mb-12">
            <div className="flex items-center gap-4">
              <img src={blog.userAvatar} className="w-12 h-12 rounded-full border border-white/10" />
              <div>
                <p className="font-bold">{blog.username}</p>
                <div className="flex items-center gap-2 text-white/40 text-xs">
                  <Calendar size={12} />
                  <span>{blog.timestamp}</span>
                </div>
              </div>
              {canFollow && (
                <button onClick={() => void toggleFollow(blog.userId)} className="glass hover:bg-white/10 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2">
                  <UserPlus size={14} />
                  {author?.isFollowing ? 'Following' : 'Follow'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-4">
              <button onClick={handleLike} className={`w-10 h-10 glass rounded-full flex items-center justify-center transition-all ${blog.likedByViewer ? 'text-pink-500' : 'hover:bg-white/10'}`}>
                <Heart size={20} fill={blog.likedByViewer ? 'currentColor' : 'none'} />
              </button>
              <button onClick={() => void handleShare()} className="w-10 h-10 glass rounded-full flex items-center justify-center hover:bg-white/10 transition-all">
                <Share2 size={20} />
              </button>
            </div>
          </div>

          <article className="prose prose-invert prose-indigo max-w-none mb-20">
            <div className="markdown-body">
              <ReactMarkdown>{blog.content}</ReactMarkdown>
            </div>
          </article>

          <section className="glass rounded-[40px] p-8 md:p-12">
            <h3 className="text-2xl font-bold mb-8 flex items-center gap-3">
              <MessageCircle />
              Comments ({blog.comments})
            </h3>

            <form onSubmit={handleCommentSubmit} className="flex gap-4 mb-10">
              <img src={user?.avatar || 'https://picsum.photos/seed/me/100/100'} className="w-10 h-10 rounded-full" />
              <div className="flex-1">
                <textarea
                  value={commentText}
                  onChange={(event) => setCommentText(event.target.value)}
                  disabled={!user}
                  placeholder={user ? 'Share your thoughts...' : 'Login to add comments'}
                  className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 outline-none focus:border-indigo-500/50 min-h-[100px] transition-all"
                />
                <div className="flex justify-end mt-4">
                  <button
                    type="submit"
                    disabled={!user || !commentText.trim()}
                    className="bg-indigo-600 disabled:bg-indigo-900/40 disabled:text-white/50 hover:bg-indigo-500 px-6 py-2 rounded-xl font-bold transition-all"
                  >
                    Post Comment
                  </button>
                </div>
              </div>
            </form>

            {loadingComments && <p className="text-sm text-white/50 mb-6">Loading comments...</p>}

            {!loadingComments && comments.length === 0 && (
              <p className="text-sm text-white/40 mb-6">No comments yet. Be the first to comment.</p>
            )}

            <div className="space-y-8">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-4">
                  <img src={comment.userAvatar} className="w-10 h-10 rounded-full" />
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-bold text-sm">{comment.username}</p>
                      <span className="text-[10px] text-white/20">{comment.timestamp}</span>
                    </div>
                    <p className="text-white/70 text-sm leading-relaxed">{comment.text}</p>
                  </div>
                </div>
              ))}
            </div>

            {error && <p className="text-red-400 text-xs mt-6">{error}</p>}
          </section>
        </motion.div>
      </div>
    </div>
  );
};
