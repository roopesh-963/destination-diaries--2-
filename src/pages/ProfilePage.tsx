import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Settings, Grid, Video, BookOpen, MapPin, Link as LinkIcon, Edit3, UserPlus } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const ProfilePage = () => {
  const { id } = useParams();
  const { user, posts, getUserById, updateUser, toggleFollow } = useAuth();

  const profileId = id || user?.id;
  const profileUser = profileId ? getUserById(profileId) : undefined;
  const isOwnProfile = !!user && !!profileUser && user.id === profileUser.id;

  const [activeTab, setActiveTab] = useState<'all' | 'posts' | 'videos' | 'blogs'>('all');
  const [isEditing, setIsEditing] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [avatarUploadError, setAvatarUploadError] = useState('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [formState, setFormState] = useState({
    username: '',
    nickname: '',
    bio: '',
    status: '',
    location: '',
    website: '',
    avatar: '',
    banner: '',
  });

  useEffect(() => {
    if (!profileUser) return;
    setFormState({
      username: profileUser.username,
      nickname: profileUser.nickname ?? '',
      bio: profileUser.bio,
      status: profileUser.status,
      location: profileUser.location,
      website: profileUser.website,
      avatar: profileUser.avatar,
      banner: profileUser.banner,
    });
  }, [profileUser?.id, profileUser?.username, profileUser?.nickname, profileUser?.bio, profileUser?.status, profileUser?.location, profileUser?.website, profileUser?.avatar, profileUser?.banner]);

  const profilePosts = useMemo(
    () => posts.filter((post) => post.userId === profileId),
    [posts, profileId],
  );

  const filteredPosts = profilePosts.filter((post) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'posts') return post.type === 'image';
    if (activeTab === 'videos') return post.type === 'video';
    return post.type === 'blog';
  });

  if (!profileId || !profileUser) {
    return <div className="pt-32 text-center">Profile not found. Please login and try again.</div>;
  }

  const displayAvatar = isOwnProfile && isEditing && formState.avatar ? formState.avatar : profileUser.avatar;

  const handleAvatarUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = event.target.files?.[0];
    event.target.value = '';
    if (!selectedFile) return;

    if (!selectedFile.type.startsWith('image/')) {
      setAvatarUploadError('Please choose an image file.');
      return;
    }

    if (selectedFile.size > 8 * 1024 * 1024) {
      setAvatarUploadError('Image must be smaller than 8MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        setAvatarUploadError('Unable to read image.');
        return;
      }

      const image = new Image();
      image.onload = () => {
        const maxSize = 512;
        const ratio = Math.min(1, maxSize / image.width, maxSize / image.height);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * ratio));
        canvas.height = Math.max(1, Math.round(image.height * ratio));

        const context = canvas.getContext('2d');
        if (!context) {
          setAvatarUploadError('Unable to process image.');
          return;
        }

        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const normalizedAvatar = canvas.toDataURL('image/jpeg', 0.85);
        setFormState((prev) => ({ ...prev, avatar: normalizedAvatar }));
        setAvatarUploadError('');
        setIsEditing(true);
      };
      image.onerror = () => {
        setAvatarUploadError('Unable to process image.');
      };
      image.src = result;
    };
    reader.onerror = () => {
      setAvatarUploadError('Unable to read image.');
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleSave = async () => {
    if (!isOwnProfile) return;
    setSaveError('');
    try {
      await updateUser({
        username: formState.username,
        nickname: formState.nickname.trim(),
        bio: formState.bio,
        status: formState.status,
        location: formState.location,
        website: formState.website,
        avatar: formState.avatar,
        banner: formState.banner,
      });
      setIsEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to update profile');
    }
  };

  return (
    <div className="pt-20 pb-20">
      <div className="h-64 md:h-80 w-full relative overflow-hidden">
        <img src={profileUser.banner} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#050505] to-transparent" />
      </div>

      <div className="max-w-5xl mx-auto px-4 -mt-20 relative z-10">
        <div className="flex flex-col md:flex-row items-end gap-6 mb-8">
          <div className="relative">
            <img src={displayAvatar} className="w-32 h-32 md:w-40 md:h-40 rounded-[40px] border-4 border-[#050505] shadow-2xl object-cover" />
            {isOwnProfile && (
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarUpload}
                className="hidden"
              />
            )}
            {isOwnProfile && (
              <button onClick={() => setIsEditing((prev) => !prev)} className="absolute bottom-2 right-2 w-10 h-10 glass rounded-2xl flex items-center justify-center hover:bg-white/10 transition-all" aria-label="Edit profile">
                <Edit3 size={18} />
              </button>
            )}
            {isOwnProfile && (
              <button
                onClick={() => avatarInputRef.current?.click()}
                className="absolute -bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-xl bg-black/70 border border-white/15 text-[11px] font-semibold hover:bg-black/85 transition-colors"
                type="button"
              >
                Change Photo
              </button>
            )}
          </div>
          <div className="flex-1 pb-2">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold mb-1">{profileUser.username}</h1>
                {profileUser.nickname && <p className="text-sm text-indigo-300/90 mb-1">Nickname: {profileUser.nickname}</p>}
                <p className="text-white/60 text-sm flex flex-wrap items-center gap-4">
                  <span className="flex items-center gap-1"><MapPin size={14} /> {profileUser.location}</span>
                  {profileUser.website && (
                    <a href={profileUser.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 hover:text-indigo-400 transition-colors">
                      <LinkIcon size={14} /> {profileUser.website.replace(/^https?:\/\//, '')}
                    </a>
                  )}
                </p>
                <p className="text-xs text-indigo-300 mt-2">{profileUser.status}</p>
              </div>
              <div className="flex items-center gap-3">
                {isOwnProfile ? (
                  <>
                    <button onClick={() => setIsEditing((prev) => !prev)} className="glass hover:bg-white/10 px-6 py-2.5 rounded-2xl font-bold text-sm transition-all">
                      {isEditing ? 'Cancel Edit' : 'Edit Profile'}
                    </button>
                    <button className="w-11 h-11 glass hover:bg-white/10 rounded-2xl flex items-center justify-center transition-all">
                      <Settings size={20} />
                    </button>
                  </>
                ) : (
                  <button onClick={() => void toggleFollow(profileUser.id)} className={`px-6 py-2.5 rounded-2xl font-bold text-sm transition-all flex items-center gap-2 ${profileUser.isFollowing ? 'glass hover:bg-white/10' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
                    <UserPlus size={16} />
                    {profileUser.isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 space-y-6">
            <div className="glass rounded-3xl p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-bold">About</h3>
                {isOwnProfile && (
                  <button onClick={() => setIsEditing((prev) => !prev)} className="text-indigo-400 hover:text-indigo-300 transition-colors">
                    <Edit3 size={16} />
                  </button>
                )}
              </div>

              {isOwnProfile && isEditing ? (
                <div className="space-y-3">
                  <input
                    value={formState.username}
                    onChange={(event) => setFormState((prev) => ({ ...prev, username: event.target.value }))}
                    placeholder="Username"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <input
                    value={formState.nickname}
                    onChange={(event) => setFormState((prev) => ({ ...prev, nickname: event.target.value }))}
                    placeholder="Nickname"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <textarea
                    value={formState.bio}
                    onChange={(event) => setFormState((prev) => ({ ...prev, bio: event.target.value }))}
                    placeholder="Bio"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50 min-h-[90px]"
                  />
                  <input
                    value={formState.status}
                    onChange={(event) => setFormState((prev) => ({ ...prev, status: event.target.value }))}
                    placeholder="Current status"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <input
                    value={formState.location}
                    onChange={(event) => setFormState((prev) => ({ ...prev, location: event.target.value }))}
                    placeholder="Location"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <input
                    value={formState.website}
                    onChange={(event) => setFormState((prev) => ({ ...prev, website: event.target.value }))}
                    placeholder="Website URL"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <input
                    value={formState.avatar}
                    onChange={(event) => setFormState((prev) => ({ ...prev, avatar: event.target.value }))}
                    placeholder="Avatar URL"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <button
                    onClick={() => avatarInputRef.current?.click()}
                    className="w-full glass hover:bg-white/10 py-2.5 rounded-xl text-xs font-bold transition-all"
                    type="button"
                  >
                    Upload Profile Photo
                  </button>
                  {avatarUploadError && <p className="text-red-400 text-xs">{avatarUploadError}</p>}
                  <input
                    value={formState.banner}
                    onChange={(event) => setFormState((prev) => ({ ...prev, banner: event.target.value }))}
                    placeholder="Banner URL"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-3 text-sm outline-none focus:border-indigo-500/50"
                  />
                  <div className="flex gap-2">
                    <button onClick={() => void handleSave()} className="flex-1 bg-indigo-600 hover:bg-indigo-500 py-2 rounded-xl text-xs font-bold transition-all">
                      Save
                    </button>
                    <button
                      onClick={() => {
                        setIsEditing(false);
                        setAvatarUploadError('');
                        setFormState({
                          username: profileUser.username,
                          nickname: profileUser.nickname ?? '',
                          bio: profileUser.bio,
                          status: profileUser.status,
                          location: profileUser.location,
                          website: profileUser.website,
                          avatar: profileUser.avatar,
                          banner: profileUser.banner,
                        });
                      }}
                      className="flex-1 glass hover:bg-white/10 py-2 rounded-xl text-xs font-bold transition-all"
                    >
                      Cancel
                    </button>
                  </div>
                  {saveError && <p className="text-red-400 text-xs">{saveError}</p>}
                </div>
              ) : (
                <p className="text-sm text-white/70 leading-relaxed mb-6">{profileUser.bio}</p>
              )}

              <div className="flex items-center justify-between py-4 border-t border-white/10">
                <div className="text-center">
                  <p className="font-bold text-lg">{profileUser.followers}</p>
                  <p className="text-[10px] text-white/40 uppercase tracking-widest">Followers</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-lg">{profileUser.following}</p>
                  <p className="text-[10px] text-white/40 uppercase tracking-widest">Following</p>
                </div>
                <div className="text-center">
                  <p className="font-bold text-lg">{profilePosts.length}</p>
                  <p className="text-[10px] text-white/40 uppercase tracking-widest">Posts</p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8">
            <div className="flex items-center gap-8 border-b border-white/10 mb-8 overflow-x-auto no-scrollbar">
              {[
                { id: 'all', label: 'Recent', icon: Grid },
                { id: 'posts', label: 'Photos', icon: Grid },
                { id: 'videos', label: 'Videos', icon: Video },
                { id: 'blogs', label: 'Blogs', icon: BookOpen },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as typeof activeTab)}
                  className={`flex items-center gap-2 pb-4 text-sm font-bold transition-all relative ${
                    activeTab === tab.id ? 'text-indigo-400' : 'text-white/40 hover:text-white'
                  }`}
                >
                  <tab.icon size={18} />
                  {tab.label}
                  {activeTab === tab.id && (
                    <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-400" />
                  )}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {filteredPosts.length > 0 ? (
                filteredPosts.map((post) => (
                  <motion.div key={post.id} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="aspect-square rounded-2xl overflow-hidden relative group cursor-pointer">
                    <img src={post.type === 'image' ? post.content : post.thumbnail} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4">
                      <span className="flex items-center gap-1 text-sm font-bold">{post.likes} likes</span>
                    </div>
                  </motion.div>
                ))
              ) : (
                <div className="col-span-full py-20 text-center glass rounded-3xl">
                  <p className="text-white/40">No {activeTab} yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
