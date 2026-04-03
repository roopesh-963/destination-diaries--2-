import React from 'react';
import { Share2 } from 'lucide-react';

export const AppFooter = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="py-12 px-4 border-t border-white/10">
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
        <div className="flex items-center gap-2">
          <img src="/logo.svg" alt="Destination Diaries logo" className="w-8 h-8 object-contain" />
          <span className="font-display font-bold text-xl">Destination Diaries</span>
        </div>
        <div className="flex gap-8 text-white/60 text-sm">
          <a href="#" className="hover:text-white transition-colors">Privacy</a>
          <a href="#" className="hover:text-white transition-colors">Terms</a>
          <a href="#" className="hover:text-white transition-colors">Contact</a>
        </div>
        <div className="flex gap-4">
          <div className="w-10 h-10 glass rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer transition-all">
            <Share2 size={18} />
          </div>
        </div>
      </div>
      <p className="text-center text-white/20 text-xs mt-12">© {currentYear} Destination Diaries. All rights reserved.</p>
    </footer>
  );
};
