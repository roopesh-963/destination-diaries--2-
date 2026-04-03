import React from 'react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play, Heart, MessageCircle } from 'lucide-react';
import { Hero3D } from '../components/Hero3D';
import { AppFooter } from '../components/AppFooter';
import { MOCK_POSTS } from '../mockData';
import { useAuth } from '../context/AuthContext';

export const LandingPage = () => {
  const { posts } = useAuth();
  const sourcePosts = posts.length > 0 ? posts : MOCK_POSTS;
  const featuredBlogs = sourcePosts.filter((post) => post.type === 'blog');
  const featuredVideos = sourcePosts.filter((post) => post.type === 'video');
  const trendingPhotos = sourcePosts.filter((post) => post.type === 'image');

  return (
    <div className="relative isolate min-h-screen overflow-hidden">
      <Hero3D />

      <section className="pt-32 pb-20 px-4">
        <div className="max-w-7xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8 }}
          >
            <h1 className="font-display text-6xl md:text-8xl font-bold tracking-tight mb-6">
              The Future of <br />
              <span className="text-gradient">Social Blogging</span>
            </h1>
            <p className="text-white/60 text-lg md:text-xl max-w-2xl mx-auto mb-10">
              Experience an immersive 3D world where your stories come to life.
              Share photos, videos, and deep-dive blogs in a stunning glassmorphism interface.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link to="/register" className="w-full sm:w-auto px-8 py-4 bg-indigo-600 hover:bg-indigo-500 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 group">
                Get Started
                <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
              </Link>
              <Link to="/explore" className="w-full sm:w-auto px-8 py-4 glass hover:bg-white/10 rounded-2xl font-bold transition-all">
                Explore Feed
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center justify-between mb-12">
            <h2 className="font-display text-3xl font-bold">Featured Blogs</h2>
            <Link to="/explore" className="text-indigo-400 hover:underline flex items-center gap-1">
              View all <ArrowRight size={16} />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {featuredBlogs.map((blog, index) => (
              <motion.div
                key={blog.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1 }}
                className="glass rounded-3xl overflow-hidden group cursor-pointer"
              >
                <div className="aspect-video overflow-hidden">
                  <img
                    src={blog.thumbnail}
                    alt={blog.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500"
                  />
                </div>
                <div className="p-6">
                  <div className="flex items-center gap-2 mb-3">
                    <img src={blog.userAvatar} alt={blog.username} className="w-6 h-6 rounded-full" />
                    <span className="text-xs text-white/60">{blog.username}</span>
                  </div>
                  <h3 className="text-xl font-bold mb-2 group-hover:text-indigo-400 transition-colors">{blog.title}</h3>
                  <p className="text-sm text-white/40 line-clamp-2 mb-4">{blog.caption}</p>
                  <div className="flex items-center justify-between text-white/40 text-xs">
                    <span>{blog.timestamp}</span>
                    <div className="flex items-center gap-3">
                      <span className="flex items-center gap-1"><Heart size={14} /> {blog.likes}</span>
                      <span className="flex items-center gap-1"><MessageCircle size={14} /> {blog.comments}</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 px-4 bg-white/5">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-3xl font-bold mb-12">Trending Videos</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredVideos.map((video) => (
              <motion.div
                key={video.id}
                initial={{ opacity: 0, scale: 0.9 }}
                whileInView={{ opacity: 1, scale: 1 }}
                className="relative aspect-[9/16] rounded-3xl overflow-hidden group cursor-pointer"
              >
                <img src={video.thumbnail} alt={video.caption || 'Video'} loading="lazy" className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center">
                    <Play fill="white" size={24} />
                  </div>
                </div>
                <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/80 to-transparent">
                  <p className="text-sm font-medium line-clamp-2">{video.caption}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 px-4">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-3xl font-bold mb-12">Visual Stories</h2>
          <div className="columns-2 md:columns-3 lg:columns-4 gap-4 space-y-4">
            {trendingPhotos.map((photo) => (
              <motion.div
                key={photo.id}
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                whileHover={{ scale: 1.05 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="relative rounded-2xl overflow-hidden group cursor-pointer z-0 hover:z-10"
              >
                <img src={photo.content} alt={photo.caption || photo.username} loading="lazy" className="w-full h-auto" />
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <img src={photo.userAvatar} alt={photo.username} className="w-6 h-6 rounded-full" />
                      <span className="text-xs font-medium">{photo.username}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <Heart size={14} /> {photo.likes}
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
            {[...Array(8)].map((_, index) => (
              <motion.div
                key={index}
                whileHover={{ scale: 1.05 }}
                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                className="relative rounded-2xl overflow-hidden group cursor-pointer z-0 hover:z-10"
              >
                <img
                  src={`https://picsum.photos/seed/grid${index}/400/${300 + (index % 3) * 100}`}
                  loading="lazy"
                  className="w-full h-auto"
                />
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <AppFooter />
    </div>
  );
};
