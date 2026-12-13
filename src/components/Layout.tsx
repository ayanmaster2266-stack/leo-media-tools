import { useState } from 'react';
import type { ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import type { PageRoute } from '../types/media';
import { AdSlot } from './AdSlot';

interface LayoutProps {
  currentRoute: PageRoute;
  onNavigate: (route: PageRoute) => void;
  children: ReactNode;
  showSidebarAd?: boolean;
}

const PRIMARY_NAV: Array<{ label: string; route: PageRoute }> = [
  { label: 'Home', route: '/' },
  { label: 'Video Tools', route: '/video-tools' },
  { label: 'Audio Tools', route: '/audio-tools' },
  { label: 'File Converter', route: '/file-converter' },
  { label: 'About', route: '/about' },
];

const FOOTER_TOOL_LINKS: Array<{ label: string; route: PageRoute }> = [
  { label: 'Video Tools', route: '/video-tools' },
  { label: 'Audio Tools', route: '/audio-tools' },
  { label: 'File Converter', route: '/file-converter' },
];

const FOOTER_COMPANY_LINKS: Array<{ label: string; route: PageRoute }> = [
  { label: 'About Us', route: '/about' },
  { label: 'Contact Us', route: '/contact' },
];

const FOOTER_LEGAL_LINKS: Array<{ label: string; route: PageRoute }> = [
  { label: 'Privacy Policy', route: '/privacy-policy' },
  { label: 'Terms & Conditions', route: '/terms' },
  { label: 'Disclaimer', route: '/disclaimer' },
  { label: 'Copyright Policy', route: '/copyright-policy' },
];

export function Layout({ currentRoute, onNavigate, children, showSidebarAd = false }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (route: PageRoute) => {
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#07090F] text-slate-100">
      {/* Sticky Top Bar following strict 3-zone contract */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#07090F]/90 backdrop-blur-md">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handleNav('/');
            }}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-500 rounded-md"
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold shadow-sm"
            >
              L
            </span>
            <span>Leo Media Tools</span>
          </a>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-6">
            {PRIMARY_NAV.map((item) => {
              const active = currentRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={item.route}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.route);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 ${
                    active
                      ? 'text-white border-blue-500'
                      : 'text-slate-300 border-transparent hover:text-white hover:border-slate-600'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA + mobile drawer button */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav('/file-converter')}
              className="hidden sm:inline-flex items-center justify-center px-4 py-2 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 active:bg-blue-700 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
            >
              Start Converting
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-800 text-slate-200 hover:bg-slate-900 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-slate-800/80 bg-[#0B0F1A] px-4 py-4 space-y-1"
          >
            {[...PRIMARY_NAV, { label: 'Contact Us', route: '/contact' as PageRoute }].map((item) => {
              const active = currentRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={item.route}
                  onClick={(e) => {
                    e.preventDefault();
                    handleNav(item.route);
                  }}
                  className={`flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium transition-colors ${
                    active ? 'bg-blue-600/15 text-blue-300' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleNav('/file-converter')}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg text-sm font-semibold text-white bg-blue-600 hover:bg-blue-500 transition-colors cursor-pointer"
              >
                Start Converting
              </button>
            </div>
          </nav>
        )}
      </header>

      {/* Dedicated Header Advertisement Area (clearly separated from nav & tool CTAs) */}
      <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6">
        <AdSlot placement="header" />
      </div>

      {/* Main Content Shell */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {showSidebarAd ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 xl:col-span-9 min-w-0">{children}</div>
            <div className="hidden lg:block lg:col-span-4 xl:col-span-3 space-y-6 sticky top-24">
              <AdSlot placement="sidebar" />
              <div className="rounded-xl border border-slate-800/80 bg-[#0D1322] p-5 space-y-3">
                <h3 className="text-sm font-semibold text-white">Security &amp; Auto-Deletion</h3>
                <p className="text-xs leading-relaxed text-slate-400">
                  Uploaded and converted media are stored in isolated temporary storage and purged automatically after 15 minutes.
                </p>
                <div className="pt-2 border-t border-slate-800/80 text-xs text-slate-400 space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span>Max Upload</span>
                    <span className="text-slate-200">100 MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Max Remote URL</span>
                    <span className="text-slate-200">150 MB</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Auto-Purge TTL</span>
                    <span className="text-slate-200">15 min</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          children
        )}
      </main>

      {/* Dedicated Footer Advertisement Area */}
      <div className="max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pb-8">
        <AdSlot placement="footer" />
      </div>

      {/* Clean SaaS Footer */}
      <footer className="border-t border-slate-800/80 bg-[#06080E]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            <div className="space-y-3">
              <div className="flex items-center gap-2.5 text-base font-bold text-white">
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-md bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xs font-bold"
                >
                  L
                </span>
                <span>Leo Media Tools</span>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed max-w-xs">
                Fast, simple and secure online media processing and conversion platform.
              </p>
              <p className="text-xs font-medium text-slate-300 pt-1">Powered by Leo Lan AI.</p>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-200 tracking-wide mb-3">Media Tools</h4>
              <ul className="space-y-2.5">
                {FOOTER_TOOL_LINKS.map((link) => (
                  <li key={link.route}>
                    <a
                      href={link.route}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(link.route);
                      }}
                      className="text-sm text-slate-400 hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-200 tracking-wide mb-3">Company</h4>
              <ul className="space-y-2.5">
                {FOOTER_COMPANY_LINKS.map((link) => (
                  <li key={link.route}>
                    <a
                      href={link.route}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(link.route);
                      }}
                      className="text-sm text-slate-400 hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-slate-200 tracking-wide mb-3">Legal &amp; Compliance</h4>
              <ul className="space-y-2.5">
                {FOOTER_LEGAL_LINKS.map((link) => (
                  <li key={link.route}>
                    <a
                      href={link.route}
                      onClick={(e) => {
                        e.preventDefault();
                        handleNav(link.route);
                      }}
                      className="text-sm text-slate-400 hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} Leo Lan AI. All rights reserved.</p>
            <p>Powered by Leo Lan AI · Authorized &amp; Permissioned Media Processing Only</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
