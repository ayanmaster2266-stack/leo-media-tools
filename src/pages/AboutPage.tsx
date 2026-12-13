import { ArrowRight, Lock, ShieldCheck, Zap } from 'lucide-react';
import type { PageRoute } from '../types/media';

interface AboutPageProps {
  onNavigate: (route: PageRoute) => void;
}

export function AboutPage({ onNavigate }: AboutPageProps) {
  return (
    <div className="space-y-12">
      {/* Split Overview with Studio Photography */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 rounded-2xl border border-slate-800/80 bg-[#0D1322] p-7 sm:p-10 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-wide text-blue-400">About Leo Media Tools</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-tight text-balance">
              Practical Media Engineering by Leo Lan AI
            </h1>
            <p className="text-base text-slate-200 leading-relaxed">
              Leo Media Tools is a modern media utility platform developed under Leo Lan AI. Our mission is to make media processing, conversion and file management simple, accessible and secure.
            </p>
            <p className="text-sm text-slate-400 leading-relaxed">
              Creators, developers, and teams rely on clean web tools that do not bury workflows behind deceptive ads, browser extensions, or unverified software installers. Every converter and inspection pipeline on this platform runs on isolated server infrastructure with strict temporary file expiration.
            </p>
          </div>

          <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => onNavigate('/file-converter')}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <span>Explore File Converter</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/contact')}
              className="min-h-[42px] px-5 py-2 rounded-xl border border-slate-700 hover:border-slate-500 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
            >
              Contact Leo Lan AI
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-slate-800/80 bg-[#0B0F1A] min-h-[280px]">
          <img
            src="/src/assets/images/about_leo_lan_studio_1797163221660.jpg"
            alt="Leo Lan AI engineering and media processing workspace"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Core Engineering Pillars */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-3">
          <Zap className="w-5 h-5 text-blue-400" />
          <h2 className="text-lg font-semibold text-white">Predictable Speed</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Server-side transcoding delivers consistent codec output across MP4, WebM, MOV, MP3, WAV, AAC, and OGG without draining device battery.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-3">
          <Lock className="w-5 h-5 text-violet-400" />
          <h2 className="text-lg font-semibold text-white">Ephemeral Privacy</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Media files never enter permanent archives. Source uploads purge on completion and converted downloads expire automatically within 15 minutes.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-3">
          <ShieldCheck className="w-5 h-5 text-blue-400" />
          <h2 className="text-lg font-semibold text-white">Responsible Design</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Built strictly for user-owned and properly authorized media. DRM, paywalls, and platform restrictions are never circumvented.
          </p>
        </div>
      </section>
    </div>
  );
}
