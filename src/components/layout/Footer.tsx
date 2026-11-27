import React from 'react';
import { Instagram, Linkedin, Github } from 'lucide-react';

interface FooterProps {
  onNavigate: (view: string, param?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  const handleAboutClick = () => {
    onNavigate('landing');
    setTimeout(() => {
      const el = document.getElementById('tentang-codepath');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 100);
  };

  return (
    <footer className="w-full border-t border-[#D8B995]/40 dark:border-slate-800 bg-[#F7F0E4] dark:bg-[#0c121e] text-[#605043] dark:text-slate-400 transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          {/* Brand Identity */}
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="flex items-center gap-2.5 group text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#78977A] rounded-xl self-start cursor-pointer"
            title="CodePath - Beranda"
          >
            <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#1F2937] border border-[#D8B995]/60 dark:border-slate-700 flex items-center justify-center shadow-xs overflow-hidden p-1 group-hover:border-[#78977A] transition-colors shrink-0">
              <img
                src="/assets/mascot/capybara-sidebar-logo.png"
                alt="Logo CodePath"
                className="w-full h-full object-contain pointer-events-none select-none"
                loading="lazy"
              />
            </div>
            <span className="font-extrabold text-base tracking-tight text-[#263B35] dark:text-white">
              Code<span className="text-[#78977A] dark:text-[#20B8A6]">Path</span>
            </span>
          </button>

          {/* Compact Navigation Links */}
          <nav
            aria-label="Navigasi footer"
            className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium"
          >
            <button
              type="button"
              onClick={() => onNavigate('landing')}
              className="text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => onNavigate('learning-paths')}
              className="text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Jalur Belajar
            </button>
            <button
              type="button"
              onClick={() => onNavigate('playground')}
              className="text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Playground
            </button>
            <button
              type="button"
              onClick={handleAboutClick}
              className="text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors cursor-pointer whitespace-nowrap"
            >
              Tentang CodePath
            </button>
          </nav>

          {/* Compact Social Links */}
          <div className="flex items-center gap-3">
            <a
              href="https://www.instagram.com/sra_ajaa"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram @sra_ajaa"
              className="inline-flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors p-1.5 rounded-lg"
            >
              <Instagram className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">@sra_ajaa</span>
            </a>
            <a
              href="https://www.linkedin.com/in/israruddin-1b03032a6"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn Israruddin"
              className="inline-flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors p-1.5 rounded-lg"
            >
              <Linkedin className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">Israruddin</span>
            </a>
            <a
              href="https://github.com/IsraruddinTech"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub IsraruddinTech"
              className="inline-flex items-center gap-1.5 text-xs text-[#605043] dark:text-slate-400 hover:text-[#263B35] dark:hover:text-[#20B8A6] transition-colors p-1.5 rounded-lg"
            >
              <Github className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">IsraruddinTech</span>
            </a>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-[#D8B995]/30 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#8B654A]/85 dark:text-slate-500">
          <p>&copy; 2026 CodePath. Hak cipta dilindungi.</p>
          <p>Belajar coding dari dasar bareng Rara.</p>
        </div>
      </div>
    </footer>
  );
}
