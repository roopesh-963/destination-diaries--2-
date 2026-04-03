import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Heart, MessageCircle, Share2, Bookmark, MoreHorizontal, Play, Check, Plus, ChevronLeft, ChevronRight, X, Pause, Volume2, VolumeX, Camera, Circle, Square, Loader2 } from 'lucide-react';
import type { Comment, Post } from '../types';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AppFooter } from '../components/AppFooter';

type StoryMedia = {
  type: 'video' | 'image';
  src: string;
};

const STORY_STATUS_BY_USER: Record<string, string[]> = {
  '1': ['Touchdown in Reykjavik', 'Hunting aurora frames tonight', 'Coffee + route planning'],
  '2': ['Uploading Lisbon walkthrough reel', 'Sketching new app cards', 'Sunset edit in progress'],
  '3': ['Hotfix deployed to prod', 'Reviewing pull requests', 'Backend monitoring all green'],
  '4': ['Rigging complete for new character', 'Lighting pass at 80%', 'Final render starts now'],
  '5': ['Kyoto train to Arashiyama', 'Street food stop update', 'Golden hour at Fushimi Inari'],
};

const STORY_MEDIA_BY_USER: Record<string, StoryMedia> = {
  '1': { type: 'video', src: '/travel.mp4' },
  '2': { type: 'video', src: 'https://assets.mixkit.co/videos/preview/mixkit-waves-in-the-water-of-a-swimming-pool-34011-large.mp4' },
  '3': { type: 'video', src: 'https://assets.mixkit.co/videos/preview/mixkit-abstract-motion-of-a-liquid-surface-34440-large.mp4' },
  '4': { type: 'image', src: 'https://picsum.photos/seed/story-elena/1080/1920' },
  '5': { type: 'image', src: 'https://picsum.photos/seed/story-kai/1080/1920' },
};

const FeedVideo = ({ src, poster }: { src: string; poster?: string }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const iconTimeoutRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [showActionIcon, setShowActionIcon] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = isMuted;
  }, [isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (!entry) return;

        if (entry.isIntersecting && entry.intersectionRatio > 0.65) {
          void video.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: [0.2, 0.65, 1] },
    );

    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (iconTimeoutRef.current) {
        window.clearTimeout(iconTimeoutRef.current);
      }
    };
  }, []);

  const flashActionIcon = () => {
    setShowActionIcon(true);
    if (iconTimeoutRef.current) {
      window.clearTimeout(iconTimeoutRef.current);
    }
    iconTimeoutRef.current = window.setTimeout(() => setShowActionIcon(false), 600);
  };

  const handleTogglePlayback = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      void video.play().then(() => {
        setIsPlaying(true);
        flashActionIcon();
      }).catch(() => setIsPlaying(false));
      return;
    }

    video.pause();
    setIsPlaying(false);
    flashActionIcon();
  };

  return (
    <div className="relative aspect-[4/5] sm:aspect-video bg-black flex items-center justify-center" onClick={handleTogglePlayback}>
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        className="w-full h-full object-cover"
        autoPlay
        loop
        muted={isMuted}
        playsInline
        preload="metadata"
        onEnded={(event) => {
          event.currentTarget.currentTime = 0;
          void event.currentTarget.play();
          setIsPlaying(true);
        }}
      />

      <AnimatePresence>
        {showActionIcon && (
          <motion.div
            initial={{ opacity: 0, scale: 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.85 }}
            className="absolute inset-0 flex items-center justify-center pointer-events-none"
          >
            <div className="w-14 h-14 rounded-full bg-black/55 border border-white/20 flex items-center justify-center">
              {isPlaying ? <Pause size={26} fill="white" /> : <Play size={26} fill="white" />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          setIsMuted((prev) => !prev);
        }}
        className="absolute right-3 bottom-3 w-9 h-9 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white/90 hover:text-white transition-colors"
        aria-label={isMuted ? 'Unmute video' : 'Mute video'}
      >
        {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
      </button>
    </div>
  );
};

const MAX_LIVE_CAPTURE_BYTES = 8 * 1024 * 1024;

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read captured media'));
    reader.readAsDataURL(blob);
  });

type LivePostKind = 'image' | 'video' | 'blog';

const LiveBlogStudio = () => {
  const { user, addPost } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);

  const [kind, setKind] = useState<LivePostKind>('blog');
  const [cameraError, setCameraError] = useState('');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [capturedMedia, setCapturedMedia] = useState<string | null>(null);
  const [capturedType, setCapturedType] = useState<'image' | 'video' | null>(null);
  const [caption, setCaption] = useState('');
  const [blogTitle, setBlogTitle] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [publishSuccess, setPublishSuccess] = useState('');

  const canUseCamera = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const canRecordVideo = typeof window !== 'undefined' && typeof window.MediaRecorder !== 'undefined';

  const stopCamera = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
    setIsRecording(false);
    setCameraReady(false);
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const startCamera = async () => {
    if (!canUseCamera) {
      setCameraError('Camera is not supported on this device/browser.');
      return;
    }

    setCameraError('');
    setPublishSuccess('');
    setCameraLoading(true);
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: kind === 'video',
      });
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraReady(true);
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : 'Unable to access camera');
      setCameraReady(false);
    } finally {
      setCameraLoading(false);
    }
  };

  const captureFrame = () => {
    const videoEl = videoRef.current;
    const canvasEl = captureCanvasRef.current;
    if (!videoEl || !canvasEl) return;

    const width = videoEl.videoWidth || 1280;
    const height = videoEl.videoHeight || 720;
    canvasEl.width = width;
    canvasEl.height = height;

    const context = canvasEl.getContext('2d');
    if (!context) return;
    context.drawImage(videoEl, 0, 0, width, height);

    const imageDataUrl = canvasEl.toDataURL('image/jpeg', 0.92);
    setCapturedMedia(imageDataUrl);
    setCapturedType('image');
    if (kind === 'video') {
      setKind('image');
    }
    setPublishSuccess('Frame captured. Ready to publish.');
    setPublishError('');
  };

  const handleStartRecording = () => {
    if (!streamRef.current) {
      setCameraError('Start camera first to record a live clip.');
      return;
    }
    if (!canRecordVideo) {
      setCameraError('Video recording is not supported in this browser.');
      return;
    }

    setCameraError('');
    setPublishError('');
    setPublishSuccess('');
    setCapturedMedia(null);
    setCapturedType(null);

    const mimeTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const supportedMimeType = mimeTypes.find((candidate) => MediaRecorder.isTypeSupported(candidate));
    const options = supportedMimeType ? { mimeType: supportedMimeType } : undefined;
    const recorder = new MediaRecorder(streamRef.current, options);
    recorderRef.current = recorder;
    recorderChunksRef.current = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        recorderChunksRef.current.push(event.data);
      }
    };

    recorder.onstop = async () => {
      try {
        const blob = new Blob(recorderChunksRef.current, { type: recorder.mimeType || 'video/webm' });
        if (blob.size > MAX_LIVE_CAPTURE_BYTES) {
          setPublishError('Recorded clip is too large. Keep it shorter than about 8MB.');
          return;
        }
        const dataUrl = await blobToDataUrl(blob);
        setCapturedMedia(dataUrl);
        setCapturedType('video');
        setPublishSuccess('Live clip captured. Ready to publish.');
      } catch (error) {
        setPublishError(error instanceof Error ? error.message : 'Unable to process recorded clip');
      }
    };

    recorder.start(250);
    setIsRecording(true);
  };

  const handleStopRecording = () => {
    if (!recorderRef.current || recorderRef.current.state === 'inactive') return;
    recorderRef.current.stop();
    setIsRecording(false);
  };

  const handlePublishLivePost = async () => {
    if (!user) {
      setPublishError('Login required to publish live updates.');
      return;
    }

    const cleanCaption = caption.trim();
    const cleanTitle = blogTitle.trim();

    if (kind !== 'blog' && !capturedMedia) {
      setPublishError('Capture a photo or record a video before publishing.');
      return;
    }

    if (kind === 'image' && capturedType !== 'image') {
      setPublishError('Use "Capture frame" to create an image post.');
      return;
    }

    if (kind === 'video' && capturedType !== 'video') {
      setPublishError('Record a clip before publishing a video post.');
      return;
    }

    setIsPublishing(true);
    setPublishError('');
    setPublishSuccess('');

    try {
      if (kind === 'image') {
        await addPost({
          type: 'image',
          content: capturedMedia || '',
          caption: cleanCaption || 'Live camera update',
          tags: ['live', 'camera', 'realtime'],
        });
      } else if (kind === 'video') {
        await addPost({
          type: 'video',
          content: capturedMedia || '',
          caption: cleanCaption || 'Live video update',
          tags: ['live', 'camera', 'realtime'],
          thumbnail: 'https://picsum.photos/seed/live-video-thumb/800/450',
        });
      } else {
        const resolvedTitle = cleanTitle || `Live blog from ${user.username}`;
        const markdownContent = [
          `## ${resolvedTitle}`,
          '',
          cleanCaption || 'Sharing a live moment from my journey.',
          '',
          `- Posted at: ${new Date().toLocaleString()}`,
          capturedMedia ? '- Captured live from camera: yes' : '- Captured live from camera: no',
        ].join('\n');

        await addPost({
          type: 'blog',
          title: resolvedTitle,
          content: markdownContent,
          caption: cleanCaption || resolvedTitle,
          tags: ['live', 'blog', 'realtime'],
          thumbnail: capturedType === 'image' ? capturedMedia || undefined : 'https://picsum.photos/seed/live-blog-thumb/800/450',
        });
      }

      setCaption('');
      setBlogTitle('');
      setCapturedMedia(null);
      setCapturedType(null);
      setPublishSuccess('Live post published to your feed.');
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : 'Unable to publish live post');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="glass rounded-3xl p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-white/80">Live Blog Studio</h2>
          <p className="text-xs text-white/50 mt-1">Capture in real time and publish to feed or explore instantly.</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold uppercase tracking-[0.2em]">
          <Circle size={9} className="fill-current" />
          Live
        </span>
      </div>

      <div className="flex gap-2 mb-4">
        {[
          { id: 'blog', label: 'Live Blog' },
          { id: 'image', label: 'Photo' },
          { id: 'video', label: 'Video' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setKind(item.id as LivePostKind)}
            className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
              kind === item.id ? 'bg-indigo-600 text-white' : 'bg-white/5 text-white/70 hover:bg-white/10'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <div className="rounded-2xl border border-white/10 bg-black/50 overflow-hidden aspect-video flex items-center justify-center">
            {cameraReady ? (
              <video ref={videoRef} className="w-full h-full object-cover" muted playsInline />
            ) : (
              <div className="text-center px-4">
                <Camera className="mx-auto mb-2 text-white/50" size={24} />
                <p className="text-xs text-white/50">Start camera to capture a live update.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={startCamera}
              disabled={cameraLoading}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-60 text-xs font-semibold transition-colors"
            >
              {cameraLoading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              {cameraReady ? 'Restart camera' : 'Start camera'}
            </button>
            <button
              type="button"
              onClick={stopCamera}
              disabled={!cameraReady}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-40 text-xs font-semibold transition-colors"
            >
              Stop
            </button>
            <button
              type="button"
              onClick={captureFrame}
              disabled={!cameraReady}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-40 text-xs font-semibold transition-colors"
            >
              Capture frame
            </button>
            {kind === 'video' && (
              isRecording ? (
                <button
                  type="button"
                  onClick={handleStopRecording}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/80 hover:bg-red-500 text-xs font-semibold transition-colors"
                >
                  <Square size={12} />
                  Stop recording
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={!cameraReady}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/80 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold transition-colors"
                >
                  <Circle size={12} />
                  Record clip
                </button>
              )
            )}
          </div>

          {cameraError && <p className="text-xs text-red-400">{cameraError}</p>}
          <canvas ref={captureCanvasRef} className="hidden" />
        </div>

        <div className="space-y-3">
          {kind === 'blog' && (
            <input
              value={blogTitle}
              onChange={(event) => setBlogTitle(event.target.value)}
              placeholder="Live blog title"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-indigo-500/50"
            />
          )}

          <textarea
            value={caption}
            onChange={(event) => setCaption(event.target.value)}
            placeholder={kind === 'blog' ? 'Share what is happening right now...' : 'Add context to your live capture...'}
            className="w-full bg-white/5 border border-white/10 rounded-xl px-3 py-2.5 text-sm min-h-[110px] outline-none focus:border-indigo-500/50"
          />

          <div className="rounded-2xl border border-white/10 bg-black/35 p-2 min-h-[120px] flex items-center justify-center">
            {capturedMedia ? (
              capturedType === 'video' ? (
                <video src={capturedMedia} className="w-full max-h-[190px] rounded-xl object-cover" controls />
              ) : (
                <img src={capturedMedia} alt="Captured live" className="w-full max-h-[190px] rounded-xl object-cover" />
              )
            ) : (
              <p className="text-xs text-white/45 text-center px-4">No captured media yet. Camera input is optional for live blogs.</p>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handlePublishLivePost()}
            disabled={isPublishing}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-70 text-sm font-bold transition-colors"
          >
            {isPublishing ? 'Publishing...' : 'Publish live update'}
          </button>

          {publishError && <p className="text-xs text-red-400">{publishError}</p>}
          {publishSuccess && <p className="text-xs text-emerald-300">{publishSuccess}</p>}
          {!user && <p className="text-xs text-white/50">Login to publish live updates.</p>}
        </div>
      </div>
    </div>
  );
};

const PostCard = ({ post }: { post: Post }) => {
  const { user, getUserById, toggleLike, getComments, addComment, toggleFollow } = useAuth();
  const [isCopied, setIsCopied] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentText, setCommentText] = useState('');
  const [actionError, setActionError] = useState('');

  const postOwner = getUserById(post.userId);
  const canFollow = !!user && user.id !== post.userId;

  const handleShare = async () => {
    const shareData = {
      title: post.title || 'Check out this post on Destination diaries',
      text: post.caption,
      url: `${window.location.origin}/${post.type === 'blog' ? 'blog' : post.type === 'video' ? 'video' : 'feed'}/${post.id}`,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        setIsCopied(true);
        setTimeout(() => setIsCopied(false), 2000);
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const handleLike = async () => {
    setActionError('');
    try {
      await toggleLike(post.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to like post');
    }
  };

  const handleToggleComments = async () => {
    setCommentsOpen((prev) => !prev);
    if (!commentsOpen && comments.length === 0) {
      setLoadingComments(true);
      try {
        const data = await getComments(post.id);
        setComments(data);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : 'Unable to load comments');
      } finally {
        setLoadingComments(false);
      }
    }
  };

  const handleCommentSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!commentText.trim()) return;

    setActionError('');
    try {
      const created = await addComment(post.id, commentText.trim());
      setComments((prev) => [created, ...prev]);
      setCommentText('');
      setCommentsOpen(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post comment');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="glass rounded-3xl overflow-hidden mb-8 max-w-xl mx-auto"
    >
      <div className="p-4 flex items-center justify-between">
        <Link to={`/profile/${post.userId}`} className="flex items-center gap-3">
          <img src={post.userAvatar} alt={post.username} className="w-10 h-10 rounded-full border border-white/10" />
          <div>
            <p className="font-bold text-sm">{post.username}</p>
            <p className="text-xs text-white/40">{post.timestamp}</p>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          {canFollow && (
            <button
              onClick={() => void toggleFollow(post.userId)}
              className={`text-xs font-bold px-3 py-1.5 rounded-xl transition-all ${
                postOwner?.isFollowing ? 'glass text-white/80' : 'bg-indigo-600 hover:bg-indigo-500'
              }`}
            >
              {postOwner?.isFollowing ? 'Following' : 'Follow'}
            </button>
          )}
          <button className="text-white/40 hover:text-white">
            <MoreHorizontal size={20} />
          </button>
        </div>
      </div>

      <div className="relative group">
        {post.type === 'image' && <img src={post.content} alt="Post" className="w-full h-auto" />}
        {post.type === 'video' && (
          <FeedVideo src={post.content} poster={post.thumbnail} />
        )}
        {post.type === 'blog' && (
          <Link to={`/blog/${post.id}`} className="block relative aspect-video overflow-hidden">
            <img src={post.thumbnail} alt={post.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent p-6 flex flex-col justify-end">
              <span className="bg-indigo-600 text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-md w-fit mb-2">Blog Post</span>
              <h3 className="text-xl font-bold">{post.title}</h3>
            </div>
          </Link>
        )}
      </div>

      <div className="p-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <button onClick={handleLike} className={`transition-colors flex items-center gap-1.5 ${post.likedByViewer ? 'text-pink-500' : 'hover:text-pink-500'}`}>
              <Heart size={24} fill={post.likedByViewer ? 'currentColor' : 'none'} />
              <span className="text-sm font-medium">{post.likes}</span>
            </button>
            <button onClick={handleToggleComments} className="hover:text-indigo-400 transition-colors flex items-center gap-1.5">
              <MessageCircle size={24} />
              <span className="text-sm font-medium">{post.comments}</span>
            </button>
            <button onClick={handleShare} className="hover:text-emerald-400 transition-colors relative">
              <AnimatePresence mode="wait">
                {isCopied ? (
                  <motion.div key="check" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}>
                    <Check size={24} className="text-emerald-400" />
                  </motion.div>
                ) : (
                  <motion.div key="share" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }}>
                    <Share2 size={24} />
                  </motion.div>
                )}
              </AnimatePresence>
              {isCopied && (
                <span className="absolute -top-8 left-1/2 -translate-x-1/2 bg-emerald-500 text-white text-[10px] px-2 py-1 rounded font-bold whitespace-nowrap">
                  Copied!
                </span>
              )}
            </button>
          </div>
          <button className="hover:text-yellow-400 transition-colors">
            <Bookmark size={24} />
          </button>
        </div>

        <div className="space-y-1">
          <p className="text-sm">
            <span className="font-bold mr-2">{post.username}</span>
            {post.caption}
          </p>
          <div className="flex gap-2">
            {post.tags.map((tag) => (
              <span key={tag} className="text-xs text-indigo-400 hover:underline cursor-pointer">
                #{tag}
              </span>
            ))}
          </div>
        </div>

        {actionError && <p className="text-red-400 text-xs mt-3">{actionError}</p>}

        {commentsOpen && (
          <div className="mt-4 border-t border-white/10 pt-4 space-y-4">
            <form onSubmit={handleCommentSubmit} className="flex gap-2">
              <input
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
                placeholder={user ? 'Add a comment...' : 'Login to comment'}
                disabled={!user}
                className="flex-1 bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-sm outline-none focus:border-indigo-500/50"
              />
              <button
                type="submit"
                disabled={!user || !commentText.trim()}
                className="bg-indigo-600 disabled:bg-indigo-900/40 disabled:text-white/50 hover:bg-indigo-500 px-4 py-2 rounded-xl text-xs font-bold transition-all"
              >
                Post
              </button>
            </form>

            {loadingComments && <p className="text-xs text-white/50">Loading comments...</p>}

            {!loadingComments && comments.length === 0 && (
              <p className="text-xs text-white/40">No comments yet. Start the conversation.</p>
            )}

            <div className="space-y-3">
              {comments.map((comment) => (
                <div key={comment.id} className="flex gap-3">
                  <img src={comment.userAvatar} alt={comment.username} className="w-8 h-8 rounded-full" />
                  <div className="flex-1">
                    <p className="text-xs">
                      <span className="font-bold mr-2">{comment.username}</span>
                      <span className="text-white/70">{comment.text}</span>
                    </p>
                    <p className="text-[10px] text-white/30 mt-1">{comment.timestamp}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const HomeFeed = () => {
  const { posts, users, user, loading, toggleFollow } = useAuth();
  const suggestions = users.filter((entry) => entry.id !== user?.id).slice(0, 5);
  const [storyTick, setStoryTick] = useState(0);
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);
  const [storyViewerOpen, setStoryViewerOpen] = useState(false);
  const [viewerStoryId, setViewerStoryId] = useState<string | null>(null);
  const [viewerProgress, setViewerProgress] = useState(0);
  const [storyViewerMuted, setStoryViewerMuted] = useState(true);

  const storyUsers = useMemo(() => {
    if (user) {
      return [user, ...users.filter((entry) => entry.id !== user.id)].slice(0, 8);
    }
    return users.slice(0, 8);
  }, [users, user]);

  const baseStories = useMemo(
    () =>
      storyUsers.map((storyUser, index) => ({
        id: `story-${storyUser.id}`,
        userId: storyUser.id,
        username: storyUser.username,
        avatar: storyUser.avatar,
        statuses: STORY_STATUS_BY_USER[storyUser.id] ?? [storyUser.status, `Live update: ${storyUser.status}`],
        media: STORY_MEDIA_BY_USER[storyUser.id] ?? ({ type: 'image', src: storyUser.banner || storyUser.avatar } satisfies StoryMedia),
        isOwn: user?.id === storyUser.id,
        isLive: index < 3,
        baseMinutesAgo: index + 1,
      })),
    [storyUsers, user?.id],
  );

  const liveStories = useMemo(
    () =>
      baseStories.map((story, index) => {
        const statusIndex = (storyTick + index) % story.statuses.length;
        const minutesAgo = story.baseMinutesAgo + ((storyTick + index) % 6);
        return {
          ...story,
          currentStatus: story.statuses[statusIndex],
          timeLabel: minutesAgo <= 1 ? 'Just now' : `${minutesAgo}m ago`,
        };
      }),
    [baseStories, storyTick],
  );

  const activeStory = liveStories.find((story) => story.id === activeStoryId) ?? liveStories[0];
  const viewerStory = liveStories.find((story) => story.id === viewerStoryId);
  const viewerStoryIndex = liveStories.findIndex((story) => story.id === viewerStoryId);

  useEffect(() => {
    if (!baseStories.length) {
      setActiveStoryId(null);
      return;
    }

    setActiveStoryId((current) => {
      if (current && baseStories.some((story) => story.id === current)) {
        return current;
      }
      return baseStories[0].id;
    });
  }, [baseStories]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setStoryTick((prev) => prev + 1);
    }, 6000);

    return () => window.clearInterval(intervalId);
  }, []);

  const handleStoryOpen = useCallback((storyId: string) => {
    setActiveStoryId(storyId);
    setViewerStoryId(storyId);
    setViewerProgress(0);
    setStoryViewerOpen(true);
  }, []);

  const navigateViewerStory = useCallback(
    (direction: 1 | -1) => {
      if (!liveStories.length || !viewerStoryId) return;

      const currentIndex = liveStories.findIndex((story) => story.id === viewerStoryId);
      if (currentIndex === -1) return;

      const nextIndex = currentIndex + direction;
      if (nextIndex < 0) return;
      if (nextIndex >= liveStories.length) {
        setStoryViewerOpen(false);
        return;
      }

      const nextStoryId = liveStories[nextIndex].id;
      setViewerStoryId(nextStoryId);
      setActiveStoryId(nextStoryId);
      setViewerProgress(0);
    },
    [liveStories, viewerStoryId],
  );

  useEffect(() => {
    if (!storyViewerOpen || !viewerStoryId || viewerStory?.media.type === 'video') return;

    const timerId = window.setInterval(() => {
      setViewerProgress((prev) => {
        const next = prev + 1.25;
        if (next >= 100) {
          navigateViewerStory(1);
          return 0;
        }
        return next;
      });
    }, 100);

    return () => window.clearInterval(timerId);
  }, [storyViewerOpen, viewerStoryId, viewerStory?.media.type, navigateViewerStory]);

  useEffect(() => {
    if (!storyViewerOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setStoryViewerOpen(false);
      } else if (event.key === 'ArrowRight') {
        navigateViewerStory(1);
      } else if (event.key === 'ArrowLeft') {
        navigateViewerStory(-1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [storyViewerOpen, navigateViewerStory]);

  if (loading) {
    return <div className="pt-32 text-center text-white/60">Loading feed...</div>;
  }

  return (
    <div className="relative min-h-screen">
      <video className="fixed inset-0 h-full w-full object-cover" autoPlay loop muted playsInline preload="auto">
        <source src="/travel.mp4" type="video/mp4" />
      </video>
      <div className="fixed inset-0 bg-black/65" aria-hidden="true" />

      <div className="relative z-10 pt-24 pb-20 px-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="hidden lg:block lg:col-span-3">
            <div className="glass rounded-3xl p-6 sticky top-24">
              {user ? (
                <>
                  <div className="flex flex-col items-center text-center mb-6">
                    <img src={user.avatar} className="w-20 h-20 rounded-full border-2 border-indigo-500 mb-4" />
                    <h3 className="font-bold text-lg">{user.username}</h3>
                    <p className="text-white/40 text-sm">{user.status}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-4 border-y border-white/10 py-4 mb-6">
                    <div className="text-center">
                      <p className="font-bold">{posts.filter((post) => post.userId === user.id).length}</p>
                      <p className="text-[10px] text-white/40 uppercase">Posts</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold">{user.followers}</p>
                      <p className="text-[10px] text-white/40 uppercase">Followers</p>
                    </div>
                    <div className="text-center">
                      <p className="font-bold">{user.following}</p>
                      <p className="text-[10px] text-white/40 uppercase">Following</p>
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-sm text-white/60 mb-4">Login to personalize your feed.</p>
              )}
              <Link to="/profile" className="block w-full text-center py-3 glass hover:bg-white/10 rounded-xl text-sm font-bold transition-all">
                View Profile
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-8">
            <LiveBlogStudio />

            {liveStories.length > 0 && (
              <div className="glass rounded-3xl p-4 md:p-5">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="text-sm font-bold uppercase tracking-[0.18em] text-white/80">Stories</h2>
                  <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300">Real-time</span>
                </div>

                <div className="flex items-start gap-4 overflow-x-auto no-scrollbar pb-2">
                  {liveStories.map((story) => {
                    const isActive = story.id === activeStory?.id;
                    return (
                      <button
                        key={story.id}
                        type="button"
                        onClick={() => handleStoryOpen(story.id)}
                        className={`min-w-[82px] flex flex-col items-center gap-2 text-center transition-all ${
                          isActive ? 'opacity-100 scale-105' : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        <div className={`rounded-full p-[2px] ${isActive ? 'bg-gradient-to-br from-pink-500 via-orange-400 to-amber-300' : 'bg-white/25'}`}>
                          <div className="relative rounded-full p-[2px] bg-black/60">
                            <img src={story.avatar} alt={story.username} className="w-16 h-16 rounded-full object-cover border border-black/40" />
                            {story.isLive && <span className="absolute bottom-1 right-1 w-3 h-3 rounded-full bg-emerald-400 border-2 border-black" />}
                            {story.isOwn && (
                              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-indigo-500 border-2 border-black flex items-center justify-center">
                                <Plus size={12} />
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs font-semibold w-full truncate">{story.username}</p>
                        <p className="text-[10px] text-white/45">{story.timeLabel}</p>
                      </button>
                    );
                  })}
                </div>

                {activeStory && (
                  <div className="mt-4 rounded-2xl border border-white/10 bg-black/35 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/45 mb-1">Dummy status</p>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-sm text-white/90 truncate">{activeStory.currentStatus}</p>
                      <span className="text-xs text-emerald-300 whitespace-nowrap">{activeStory.timeLabel}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {posts.length === 0 && (
              <div className="glass rounded-3xl p-8 text-center text-white/60">
                No posts yet. Create your first one.
              </div>
            )}
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>

          <div className="hidden lg:block lg:col-span-3">
            <div className="glass rounded-3xl p-6 sticky top-24">
              <h3 className="font-bold mb-4">Suggestions for you</h3>
              <div className="space-y-4">
                {suggestions.map((suggestedUser) => (
                  <div key={suggestedUser.id} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img src={suggestedUser.avatar} className="w-8 h-8 rounded-full" />
                      <div>
                        <p className="text-xs font-bold">{suggestedUser.username}</p>
                        <p className="text-[10px] text-white/40">{suggestedUser.status}</p>
                      </div>
                    </div>
                    {user && (
                      <button onClick={() => void toggleFollow(suggestedUser.id)} className="text-xs font-bold text-indigo-400 hover:text-indigo-300">
                        {suggestedUser.isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-8 pt-6 border-t border-white/10">
                <p className="text-[10px] text-white/20 uppercase tracking-widest mb-4">Trending Tags</p>
                <div className="flex flex-wrap gap-2">
                  {['3dart', 'travel', 'creative', 'design', 'storytelling'].map((tag) => (
                    <span key={tag} className="px-3 py-1 glass rounded-lg text-[10px] font-medium text-white/60 hover:text-white cursor-pointer transition-colors">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-10">
        <AppFooter />
      </div>

      <AnimatePresence>
        {storyViewerOpen && viewerStory && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md p-3 md:p-8 flex items-center justify-center"
            onClick={() => setStoryViewerOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="w-full max-w-md glass-dark rounded-3xl overflow-hidden border border-white/10"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="p-4">
                <div className="flex gap-1.5 mb-4">
                  {liveStories.map((story, index) => {
                    let fillWidth = 0;
                    if (index < viewerStoryIndex) fillWidth = 100;
                    if (index === viewerStoryIndex) fillWidth = viewerProgress;

                    return (
                      <div key={story.id} className="flex-1 h-1 rounded-full bg-white/20 overflow-hidden">
                        <div className="h-full bg-white transition-all duration-100" style={{ width: `${fillWidth}%` }} />
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between mb-5">
                  <div className="flex items-center gap-3">
                    <img src={viewerStory.avatar} alt={viewerStory.username} className="w-10 h-10 rounded-full border border-white/20" />
                    <div>
                      <p className="text-sm font-semibold">{viewerStory.username}</p>
                      <p className="text-[11px] text-white/55">{viewerStory.timeLabel}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {viewerStory.media.type === 'video' && (
                      <button
                        type="button"
                        onClick={() => setStoryViewerMuted((prev) => !prev)}
                        className="text-white/70 hover:text-white transition-colors"
                      >
                        {storyViewerMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                      </button>
                    )}
                    <button type="button" onClick={() => setStoryViewerOpen(false)} className="text-white/70 hover:text-white transition-colors">
                      <X size={20} />
                    </button>
                  </div>
                </div>

                <div className="relative rounded-2xl border border-white/10 overflow-hidden min-h-[420px] bg-black">
                  {viewerStory.media.type === 'video' ? (
                    <video
                      key={viewerStory.id}
                      src={viewerStory.media.src}
                      className="absolute inset-0 w-full h-full object-cover"
                      autoPlay
                      loop
                      playsInline
                      muted={storyViewerMuted}
                      onLoadedMetadata={(event) => {
                        const duration = event.currentTarget.duration;
                        if (!duration || Number.isNaN(duration)) return;
                        setViewerProgress((event.currentTarget.currentTime / duration) * 100);
                      }}
                      onTimeUpdate={(event) => {
                        const duration = event.currentTarget.duration;
                        if (!duration || Number.isNaN(duration)) return;
                        setViewerProgress((event.currentTarget.currentTime / duration) * 100);
                      }}
                      onEnded={(event) => {
                        event.currentTarget.currentTime = 0;
                        void event.currentTarget.play();
                      }}
                    />
                  ) : (
                    <img src={viewerStory.media.src} alt={viewerStory.username} className="absolute inset-0 w-full h-full object-cover" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/20" />
                  <div className="relative z-10 h-full min-h-[420px] p-6 flex flex-col justify-end">
                    {viewerStory.isLive && (
                      <span className="mb-3 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300">Live now</span>
                    )}
                    <p className="text-2xl font-bold leading-tight">{viewerStory.currentStatus}</p>
                    <p className="text-xs text-white/55 mt-4">Dummy status view</p>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-4">
                  <button
                    type="button"
                    onClick={() => navigateViewerStory(-1)}
                    disabled={viewerStoryIndex <= 0}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-xl bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-white/20 transition-colors"
                  >
                    <ChevronLeft size={14} />
                    Prev
                  </button>
                  <p className="text-[11px] text-white/45">Use arrow keys to navigate</p>
                  <button
                    type="button"
                    onClick={() => navigateViewerStory(1)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                  >
                    Next
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
