import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, AudioLines, FileVideo, Lock, RefreshCw, ShieldCheck, Trash2, Video } from 'lucide-react';
import type { PageRoute } from '../types/media';
import { AdSlot } from '../components/AdSlot';

interface HomePageProps {
  onNavigate: (route: PageRoute, prefillUrl?: string) => void;
}

const FORMAT_MATRIX = [
  { format: 'MP4 (H.264 / AAC)', category: 'Video Container', maxInput: '100 MB upload / 150 MB URL', useCase: 'Universal web playback & editing' },
  { format: 'WebM (VP9 / Vorbis)', category: 'Video Container', maxInput: '100 MB upload / 150 MB URL', useCase: 'Open web streaming & HTML5 embed' },
  { format: 'MOV (QuickTime)', category: 'Video Container', maxInput: '100 MB upload', useCase: 'Desktop editing & archival workflows' },
  { format: 'MP3 (LAME 128–320 kbps)', category: 'Audio Track', maxInput: '100 MB upload / 150 MB URL', useCase: 'Portable audio, podcasts & voice' },
  { format: 'WAV (16-bit PCM)', category: 'Audio Track', maxInput: '100 MB upload / 150 MB URL', useCase: 'Uncompressed mastering & DAW import' },
  { format: 'AAC / OGG Vorbis', category: 'Audio Track', maxInput: '100 MB upload / 150 MB URL', useCase: 'Efficient mobile & browser audio' },
];

export function HomePage({ onNavigate }: HomePageProps) {
  const [heroUrl, setHeroUrl] = useState('');
  const [urlError, setUrlError] = useState('');

  const normalizeInputUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('/api/samples/') || /^https?:\/\//i.test(trimmed)) return trimmed;
    if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(trimmed)) {
      return `https://${trimmed}`;
    }
    return '';
  };

  const handleGetStarted = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = heroUrl.trim();
    if (!trimmed) {
      onNavigate('/file-converter');
      return;
    }

    const normalized = normalizeInputUrl(trimmed);
    if (!normalized) {
      setUrlError('Enter a valid media URL (e.g., https://example.com/video.mp4), or leave empty to open File Converter.');
      return;
    }

    const looksLikeAudio = /\.(mp3|wav|aac|ogg|flac|m4a)(\?|$)/i.test(normalized);
    setUrlError('');
    onNavigate(looksLikeAudio ? '/audio-tools' : '/video-tools', normalized);
  };

  const getCarryOverUrl = (): string | undefined => {
    const normalized = normalizeInputUrl(heroUrl);
    return normalized || undefined;
  };

  return (
    <div className="space-y-14">
      {/* Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-slate-800/80 bg-gradient-to-b from-[#0D1322] to-[#090D18] p-7 sm:p-10">
          <div className="space-y-5">
            <p className="text-xs font-medium tracking-wide text-blue-400">
              Leo Lan AI · Online Media Processing Platform
            </p>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight text-white leading-[1.12] text-balance">
              Your Media. Your Tools. One Powerful Platform.
            </h1>

            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
              Fast, simple and secure tools to process, convert and manage your media files.
            </p>

            {/* Media URL input + Get Started CTA */}
            <form onSubmit={handleGetStarted} className="pt-2 space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-3">
                <label htmlFor="hero-media-url" className="sr-only">
                  Media URL
                </label>
                <input
                  id="hero-media-url"
                  type="text"
                  value={heroUrl}
                  onChange={(e) => {
                    setHeroUrl(e.target.value);
                    if (urlError) setUrlError('');
                  }}
                  placeholder="Paste an authorized direct media URL (MP4, WebM, MP3, WAV)..."
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
                />
                <button
                  type="submit"
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              {urlError && (
                <p role="alert" className="text-xs text-red-400">
                  {urlError}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 pt-1">
                <span>Quick test:</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/video-tools', `${window.location.origin}/api/samples/demo-video.mp4`)}
                  className="text-blue-400 hover:text-blue-300 underline underline-offset-4 cursor-pointer"
                >
                  Analyze Sample MP4 Video
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onNavigate('/audio-tools', `${window.location.origin}/api/samples/demo-audio.wav`)}
                  className="text-violet-400 hover:text-violet-300 underline underline-offset-4 cursor-pointer"
                >
                  Convert Sample WAV Audio
                </button>
              </div>
            </form>
          </div>

          {/* Tool Selector Buttons */}
          <div className="pt-8 mt-8 border-t border-slate-800/80 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/video-tools', getCarryOverUrl())}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700/80 bg-[#0B101D] hover:border-blue-500/60 hover:bg-slate-900 text-sm font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Video className="w-4 h-4 text-blue-400" />
              <span>Video Tools</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/audio-tools', getCarryOverUrl())}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700/80 bg-[#0B101D] hover:border-violet-500/60 hover:bg-slate-900 text-sm font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <AudioLines className="w-4 h-4 text-violet-400" />
              <span>Audio Tools</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/file-converter')}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700/80 bg-[#0B101D] hover:border-blue-500/60 hover:bg-slate-900 text-sm font-medium text-slate-100 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4 text-blue-400" />
              <span>File Converter</span>
            </button>
          </div>
        </div>

        {/* Hero Visual Carrier (16:9 Studio Asset) */}
        <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-slate-800/80 bg-[#0B0F1A] min-h-[280px]">
          <img
            src="/src/assets/images/hero_media_studio_1797163221407.jpg"
            alt="Leo Media Tools dark digital audio and video mastering console"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#07090F] via-[#07090F]/35 to-transparent" />
          <div className="absolute bottom-0 inset-x-0 p-6">
            <p className="text-xs text-slate-300 font-medium">Server-Side Processing Engine</p>
            <p className="text-sm text-white font-semibold mt-1">
              Real-time codec inspection, container transcoding, and temporary encrypted-at-rest storage.
            </p>
          </div>
        </div>
      </section>

      {/* Dedicated Homepage Content Advertisement Area */}
      <AdSlot placement="homepage-content" />

      {/* Core Platform Tools Showcase (Asymmetric Bento Grid) */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Core Media Utilities
            </h2>
            <p className="text-sm sm:text-base text-slate-400 mt-1.5 max-w-2xl">
              Dedicated pipelines for video inspection, audio transcoding, and multi-format file conversion.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Card 1: Video Tools */}
          <article className="rounded-2xl border border-slate-800/80 bg-[#0D1322] overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#090D18] relative overflow-hidden">
              <img
                src="/src/assets/images/video_pipeline_visual_1797163221611.jpg"
                alt="Video stream analyzer and 4K luminance waveform monitor"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-transparent to-transparent" />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <p className="text-xs text-slate-400">01 · Video Inspection &amp; Extraction</p>
                <h3 className="text-lg font-semibold text-white">Video Tools</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Analyze direct media URLs, inspect resolution and bitrate, preview generated frame thumbnails, and download in permitted formats.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/video-tools')}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 hover:border-blue-500/70 hover:bg-blue-600/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Open Video Tools</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>

          {/* Card 2: Audio Tools */}
          <article className="rounded-2xl border border-slate-800/80 bg-[#0D1322] overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-[#090D18] relative overflow-hidden">
              <img
                src="/src/assets/images/audio_mastering_visual_1797163220849.jpg"
                alt="Digital audio mastering converter and frequency spectrum analyzer"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-transparent to-transparent" />
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <p className="text-xs text-slate-400">02 · Audio Transcoding</p>
                <h3 className="text-lg font-semibold text-white">Audio Tools</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Upload local tracks or supply authorized audio URLs to convert seamlessly between MP3, WAV, AAC, and OGG with bitrate selection.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('/audio-tools')}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 hover:border-violet-500/70 hover:bg-violet-600/10 text-sm font-medium text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Open Audio Tools</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </article>

          {/* Card 3: File Converter */}
          <article className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 flex flex-col justify-between space-y-6 md:col-span-2 lg:col-span-1">
            <div className="space-y-5">
              <div className="w-12 h-12 rounded-xl bg-blue-600/15 border border-blue-500/25 flex items-center justify-center text-blue-400">
                <FileVideo className="w-6 h-6" />
              </div>
              <div className="space-y-2">
                <p className="text-xs text-slate-400">03 · Universal Media Pipeline</p>
                <h3 className="text-lg font-semibold text-white">File Converter</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Drag-and-drop video or audio files for reliable conversion across MP4, WebM, MOV, MP3, WAV, AAC, and OGG with automatic temporary deletion.
                </p>
              </div>

              <div className="pt-4 border-t border-slate-800/80 space-y-2.5 text-xs text-slate-400">
                <div className="flex justify-between">
                  <span>Video Output</span>
                  <span className="font-mono text-slate-200">MP4 · WebM · MOV</span>
                </div>
                <div className="flex justify-between">
                  <span>Audio Extraction</span>
                  <span className="font-mono text-slate-200">MP3 · WAV · AAC · OGG</span>
                </div>
                <div className="flex justify-between">
                  <span>Scale Options</span>
                  <span className="font-mono text-slate-200">Original · 1080p · 720p · 480p</span>
                </div>
                <div className="flex justify-between">
                  <span>Temp File Retention</span>
                  <span className="font-mono text-slate-200 tabular-nums">15 min max</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/file-converter')}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Open File Converter</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </article>
        </div>
      </section>

      {/* Between-Tool Section Advertisement */}
      <AdSlot placement="between-tools" />

      {/* Supported Formats & Capabilities Table */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 rounded-2xl border border-slate-800/80 bg-[#0D1322] overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-800/80">
            <h2 className="text-lg font-semibold text-white">Supported Media Formats &amp; Limits</h2>
            <p className="text-xs text-slate-400 mt-1">
              Every uploaded file is verified at the stream level before processing.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800/80 text-xs text-slate-400 bg-[#090D18]">
                  <th className="py-3 px-6 font-medium">Format</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium">Limits</th>
                  <th className="py-3 px-6 font-medium">Typical Workflow</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-sm">
                {FORMAT_MATRIX.map((row) => (
                  <tr key={row.format} className="hover:bg-slate-800/25 transition-colors">
                    <td className="py-3.5 px-6 font-medium text-slate-100 whitespace-nowrap">{row.format}</td>
                    <td className="py-3.5 px-4 text-slate-400 whitespace-nowrap">{row.category}</td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                      {row.maxInput}
                    </td>
                    <td className="py-3.5 px-6 text-slate-400">{row.useCase}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Security & Compliance Highlights */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-5">
          <h2 className="text-lg font-semibold text-white">Built-In Safeguards</h2>
          <ul className="space-y-4 text-sm">
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-100">Stream &amp; MIME Validation</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Files are inspected before processing to reject malformed or non-media uploads.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <Trash2 className="w-5 h-5 text-violet-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-100">Automatic File Deletion</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Source uploads purge immediately after conversion; output files expire automatically in 15 minutes.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3">
              <Lock className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-100">Copyright &amp; DRM Compliance</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Designed strictly for user-owned or authorized media. DRM and access controls are never bypassed.
                </p>
              </div>
            </li>
          </ul>
        </div>
      </section>
    </div>
  );
}
