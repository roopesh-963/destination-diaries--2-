import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Home, Compass, PlusSquare, User, LogIn, Search, Menu, X, Hash, Video, FileText, MessageCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

export const Navbar = () => {
  const { user, users, posts } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<{ type: 'user' | 'post' | 'tag', id: string, label: string, sublabel?: string, icon?: any, path: string }[]>([]);
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  const navItems = [
    { name: 'Home', path: user ? '/feed' : '/', icon: Home },
    { name: 'Explore', path: '/explore', icon: Compass },
    { name: 'Messages', path: '/messages', icon: MessageCircle },
    { name: 'Create', path: '/create', icon: PlusSquare },
  ];

  useEffect(() => {
    if (!searchQuery.trim()) {
      setSuggestions([]);
      return;
    }

    const query = searchQuery.toLowerCase();
    const results: any[] = [];

    // Search Users
    users.forEach(u => {
      if (u.username.toLowerCase().includes(query)) {
        results.push({
          type: 'user',
          id: u.id,
          label: u.username,
          sublabel: 'User',
          path: `/profile/${u.id}`,
          icon: User
        });
      }
    });

    // Search Posts (Title or Caption)
    posts.forEach(p => {
      if (p.title?.toLowerCase().includes(query) || p.caption.toLowerCase().includes(query)) {
        results.push({
          type: 'post',
          id: p.id,
          label: p.title || p.caption.substring(0, 30) + '...',
          sublabel: p.type.charAt(0).toUpperCase() + p.type.slice(1),
          path: p.type === 'blog' ? `/blog/${p.id}` : p.type === 'video' ? `/video/${p.id}` : `/feed`,
          icon: p.type === 'blog' ? FileText : p.type === 'video' ? Video : Compass
        });
      }

      // Search Tags
      p.tags.forEach(tag => {
        if (tag.toLowerCase().includes(query)) {
          const tagLabel = `#${tag}`;
          if (!results.find(r => r.label === tagLabel)) {
            results.push({
              type: 'tag',
              id: tag,
              label: tagLabel,
              sublabel: 'Tag',
              path: `/explore?tag=${tag}`,
              icon: Hash
            });
          }
        }
      });
    });

    setSuggestions(results.slice(0, 6));
  }, [searchQuery]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSuggestionClick = (path: string) => {
    navigate(path);
    setSearchQuery('');
    setIsSearchFocused(false);
  };

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 px-4 py-4">
      <div className="max-w-7xl mx-auto">
        <div className="glass rounded-2xl px-6 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2">
            <img src="/logo.svg" alt="Destination Diaries logo" className="w-8 h-8 object-contain" />
            <span className="font-display font-bold text-xl tracking-tight hidden sm:block">Destination diaries</span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center gap-8">
            {navItems.map((item) => (
              <Link
                key={item.name}
                to={item.path}
                className={cn(
                  "flex items-center gap-2 text-sm font-medium transition-colors hover:text-indigo-400",
                  location.pathname === item.path ? "text-indigo-400" : "text-white/70"
                )}
              >
                <item.icon size={18} />
                {item.name}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:block relative" ref={searchRef}>
              <div className={cn(
                "flex items-center glass-dark rounded-xl px-3 py-1.5 gap-2 transition-all border border-transparent",
                isSearchFocused && "border-indigo-500/50 bg-white/10"
              )}>
                <Search size={16} className="text-white/40" />
                <input 
                  type="text" 
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  placeholder="Search..." 
                  className="bg-transparent border-none outline-none text-sm w-32 focus:w-48 transition-all"
                />
              </div>

              <AnimatePresence>
                {isSearchFocused && searchQuery && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute top-full left-0 right-0 mt-2 glass rounded-2xl overflow-hidden shadow-2xl border border-white/10"
                  >
                    {suggestions.length > 0 ? (
                      <div className="py-2">
                        {suggestions.map((s, i) => (
                          <button
                            key={`${s.type}-${s.id}-${i}`}
                            onClick={() => handleSuggestionClick(s.path)}
                            className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/5 transition-colors text-left"
                          >
                            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-white/40">
                              <s.icon size={16} />
                            </div>
                            <div>
                              <p className="text-sm font-medium">{s.label}</p>
                              <p className="text-[10px] text-white/40 uppercase tracking-widest">{s.sublabel}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="p-4 text-center text-sm text-white/40">
                        No results found for "{searchQuery}"
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {user ? (
              <Link to="/profile" className="flex items-center gap-2">
                <img src={user.avatar} alt={user.username} className="w-8 h-8 rounded-full border border-white/20" />
                <span className="text-sm font-medium hidden lg:block">{user.username}</span>
              </Link>
            ) : (
              <Link 
                to="/login" 
                className="glass-dark hover:bg-white/10 px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 transition-all"
              >
                <LogIn size={18} />
                Login
              </Link>
            )}

            <button className="md:hidden" onClick={() => setIsMenuOpen(!isMenuOpen)}>
              {isMenuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="md:hidden absolute top-20 left-4 right-4 glass rounded-2xl p-4 flex flex-col gap-4"
        >
          {navItems.map((item) => (
            <Link
              key={item.name}
              to={item.path}
              onClick={() => setIsMenuOpen(false)}
              className="flex items-center gap-3 p-3 rounded-xl hover:bg-white/5"
            >
              <item.icon size={20} />
              <span className="font-medium">{item.name}</span>
            </Link>
          ))}
        </motion.div>
      )}
    </nav>
  );
};
