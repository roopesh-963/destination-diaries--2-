import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Image, Video, FileText, X, Upload, Plus, Tag, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const MAX_UPLOAD_SIZE_BYTES = 8 * 1024 * 1024; // Keep payload below MongoDB 16MB document limit.

const readFileAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Failed to read selected file'));
    reader.readAsDataURL(file);
  });

export const CreatePostPage = () => {
  const navigate = useNavigate();
  const { addPost, user } = useAuth();
  const [type, setType] = useState<'image' | 'video' | 'blog'>('image');
  const [preview, setPreview] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [title, setTitle] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [currentTag, setCurrentTag] = useState('');
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setUploadError('');
    if (!file) return;

    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setUploadError('File is too large. Please upload files smaller than 8MB.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPreview(dataUrl);
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : 'Unable to process this file');
    }
  };

  const handleAddTag = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && currentTag.trim()) {
      setTags([...tags, currentTag.trim()]);
      setCurrentTag('');
    }
  };

  const removeTag = (tagToRemove: string) => {
    setTags(tags.filter(t => t !== tagToRemove));
  };

  const handlePublish = async () => {
    if (!user) return;

    await addPost({
      type,
      content: preview || 'https://picsum.photos/seed/new/1080/1350',
      title: type === 'blog' ? title : undefined,
      caption,
      tags,
      thumbnail: type !== 'image' ? 'https://picsum.photos/seed/thumb/800/450' : undefined,
    });
    navigate('/feed');
  };

  return (
    <div className="pt-24 pb-20 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-10">
          <h1 className="font-display text-3xl font-bold">Create New Post</h1>
          <div className="flex gap-3">
            <button 
              onClick={() => setIsPreviewOpen(true)}
              className="glass hover:bg-white/10 px-6 py-2.5 rounded-2xl font-bold text-sm transition-all flex items-center gap-2"
            >
              <Eye size={18} />
              Preview
            </button>
            <button 
              onClick={handlePublish}
              className="bg-indigo-600 hover:bg-indigo-500 px-8 py-2.5 rounded-2xl font-bold text-sm transition-all"
            >
              Publish
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left - Upload Area */}
          <div className="lg:col-span-7">
            <div className="glass rounded-[40px] p-8 min-h-[400px] flex flex-col">
              <div className="flex gap-4 mb-8">
                {[
                  { id: 'image', label: 'Image', icon: Image },
                  { id: 'video', label: 'Video', icon: Video },
                  { id: 'blog', label: 'Blog', icon: FileText },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setType(item.id as any)}
                    className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold transition-all ${
                      type === item.id ? 'bg-indigo-600 text-white' : 'glass-dark text-white/40 hover:text-white'
                    }`}
                  >
                    <item.icon size={18} />
                    {item.label}
                  </button>
                ))}
              </div>

              {preview ? (
                <div className="relative rounded-3xl overflow-hidden group flex-1">
                  {type === 'video' ? (
                    <video src={preview} className="w-full h-full object-cover" controls loop />
                  ) : (
                    <img src={preview} className="w-full h-full object-cover" />
                  )}
                  <button 
                    onClick={() => setPreview(null)}
                    className="absolute top-4 right-4 w-10 h-10 glass rounded-full flex items-center justify-center hover:bg-red-500 transition-all opacity-0 group-hover:opacity-100"
                  >
                    <X size={20} />
                  </button>
                </div>
              ) : (
                <label className="flex-1 border-2 border-dashed border-white/10 rounded-3xl flex flex-col items-center justify-center cursor-pointer hover:border-indigo-500/50 hover:bg-white/5 transition-all">
                  <div className="w-16 h-16 rounded-full glass flex items-center justify-center mb-4">
                    <Upload className="text-indigo-400" />
                  </div>
                  <p className="font-bold mb-1">Click to upload</p>
                  <p className="text-xs text-white/40">PNG, JPG, MP4 or Markdown</p>
                  <input type="file" className="hidden" onChange={handleFileChange} accept={type === 'video' ? 'video/*' : 'image/*'} />
                </label>
              )}
              {uploadError && (
                <p className="text-xs text-red-400 mt-3">{uploadError}</p>
              )}
            </div>
          </div>

          {/* Right - Details Area */}
          <div className="lg:col-span-5 space-y-6">
            <div className="glass rounded-3xl p-6">
              <h3 className="font-bold mb-4">Post Details</h3>
              
              <div className="space-y-4">
                {type === 'blog' && (
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Blog Title</label>
                    <input 
                      type="text" 
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Enter a catchy title..."
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 outline-none focus:border-indigo-500/50 transition-all"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Caption</label>
                  <textarea 
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Write something interesting..."
                    className="w-full bg-white/5 border border-white/10 rounded-xl py-3 px-4 outline-none focus:border-indigo-500/50 min-h-[120px] transition-all"
                  />
                  
                  {/* Tags display below caption */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {tags.map(tag => (
                      <motion.span 
                        layout
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        key={tag} 
                        className="flex items-center gap-1 bg-indigo-600/20 text-indigo-400 text-[10px] font-bold px-2 py-1 rounded-lg group cursor-default"
                      >
                        #{tag}
                        <button 
                          onClick={() => removeTag(tag)}
                          className="hover:text-white transition-colors"
                        >
                          <X size={10} />
                        </button>
                      </motion.span>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-white/40 uppercase tracking-widest">Add Tags</label>
                  <div className="relative">
                    <Tag className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" size={16} />
                    <input 
                      type="text" 
                      value={currentTag}
                      onChange={(e) => setCurrentTag(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder="Type and press Enter"
                      className="w-full bg-white/5 border border-white/10 rounded-xl py-3 pl-10 pr-4 outline-none focus:border-indigo-500/50 transition-all text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="glass rounded-3xl p-6">
              <h3 className="font-bold mb-4">Settings</h3>
              <div className="space-y-3">
                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="text-sm text-white/60 group-hover:text-white transition-colors">Disable comments</span>
                  <div className="w-10 h-5 bg-white/10 rounded-full relative">
                    <div className="absolute left-1 top-1 w-3 h-3 bg-white rounded-full" />
                  </div>
                </label>
                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="text-sm text-white/60 group-hover:text-white transition-colors">Hide like count</span>
                  <div className="w-10 h-5 bg-white/10 rounded-full relative">
                    <div className="absolute left-1 top-1 w-3 h-3 bg-white rounded-full" />
                  </div>
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setIsPreviewOpen(false)}
          />
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="relative w-full max-w-xl glass rounded-[40px] overflow-hidden"
          >
            <div className="p-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-bold">Post Preview</h3>
              <button onClick={() => setIsPreviewOpen(false)}><X /></button>
            </div>
            <div className="max-h-[80vh] overflow-y-auto p-6">
              <div className="flex items-center gap-3 mb-4">
                <img src={user?.avatar} className="w-10 h-10 rounded-full" />
                <p className="font-bold text-sm">{user?.username}</p>
              </div>
              <div className="rounded-2xl overflow-hidden mb-4">
                {preview ? (
                  type === 'video' ? <video src={preview} className="w-full" loop controls /> : <img src={preview} className="w-full" />
                ) : (
                  <div className="aspect-video bg-white/5 flex items-center justify-center text-white/20">No media uploaded</div>
                )}
              </div>
              <p className="text-sm mb-2"><span className="font-bold mr-2">{user?.username}</span>{caption}</p>
              <div className="flex gap-2">
                {tags.map(tag => <span key={tag} className="text-xs text-indigo-400">#{tag}</span>)}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
};
