import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Clock, Download, Film, Loader2, Search, ShieldAlert, Trash2 } from 'lucide-react';
import type { AnalyzedMedia, ConversionJob, ServerCapabilities } from '../types/media';
import { AdSlot } from '../components/AdSlot';
import { ConversionResultCard } from '../components/ConversionResultCard';
import { encodeTargetPayload, fetchJson } from '../utils/api';
import { formatBytes, formatCountdown, formatDuration } from '../utils/format';

interface VideoToolsPageProps {
  initialUrl?: string;
  capabilities: ServerCapabilities | null;
}

export function VideoToolsPage({ initialUrl = '', capabilities }: VideoToolsPageProps) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [analyzed, setAnalyzed] = useState<AnalyzedMedia | null>(null);
  const [selectedFormat, setSelectedFormat] = useState('original');
  const [videoResolution, setVideoResolution] = useState('original');
  const [preparingDownload, setPreparingDownload] = useState(false);
  const [directDownload, setDirectDownload] = useState<{ url: string; filename: string; sizeBytes: number } | null>(null);
  const [job, setJob] = useState<ConversionJob | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const lastAutoUrlRef = useRef('');

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const [proxyBlocked, setProxyBlocked] = useState(false);

  const analyzeUrl = async (targetUrl: string) => {
    let cleaned = targetUrl.trim();
    if (!cleaned) {
      setErrorMsg('Please enter a direct video or media URL to analyze.');
      return;
    }
    if (!cleaned.startsWith('/api/samples/') && !/^https?:\/\//i.test(cleaned) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(cleaned)) {
      cleaned = `https://${cleaned}`;
      setUrlInput(cleaned);
    }

    setAnalyzing(true);
    setErrorMsg('');
    setProxyBlocked(false);
    setAnalyzed(null);
    setDirectDownload(null);
    setJob(null);

    try {
      const encoded = encodeTargetPayload(cleaned);
      let res = await fetchJson<AnalyzedMedia & { pending?: boolean; status?: string }>('/api/video/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ encodedTarget: encoded }),
      });

      if (res.proxyBlocked) {
        res = await fetchJson<AnalyzedMedia & { pending?: boolean; status?: string }>(
          `/api/video/inspect?t=${encodeURIComponent(encoded)}`
        );
      }

      if (!res.ok || !res.data) {
        if (res.proxyBlocked) {
          setProxyBlocked(true);
          setErrorMsg(
            'Your browser or preview iframe blocked the API request (HTTP 403). Open the app in a new tab or allow third-party cookies for this preview domain.'
          );
        } else {
          setErrorMsg(res.error || 'Could not analyze the provided URL.');
        }
        return;
      }

      if (res.status === 202 && res.data.pending && res.data.analysisId) {
        const analysisId = res.data.analysisId;
        for (let attempt = 0; attempt < 90; attempt++) {
          await new Promise((r) => setTimeout(r, 700));
          const poll = await fetchJson<AnalyzedMedia & { status?: string }>(`/api/video/analyze/${analysisId}`);
          if (!poll.ok) {
            setErrorMsg(poll.error || 'Could not analyze the provided URL.');
            return;
          }
          if (poll.data?.status === 'ready') {
            setAnalyzed(poll.data);
            setSelectedFormat('original');
            return;
          }
        }
        setErrorMsg('Analysis timed out while fetching remote media.');
        return;
      }

      setAnalyzed(res.data);
      setSelectedFormat('original');
    } finally {
      setAnalyzing(false);
    }
  };

  useEffect(() => {
    if (initialUrl && lastAutoUrlRef.current !== initialUrl) {
      lastAutoUrlRef.current = initialUrl;
      setUrlInput(initialUrl);
      void analyzeUrl(initialUrl);
    }
  }, [initialUrl]);

  // Poll active conversion job
  useEffect(() => {
    if (!job || (job.status !== 'processing' && job.status !== 'queued')) return;
    const timer = setInterval(async () => {
      const res = await fetchJson<ConversionJob>(`/api/jobs/${job.jobId}`);
      if (res.ok && res.data) {
        setJob(res.data);
      }
    }, 650);
    return () => clearInterval(timer);
  }, [job]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void analyzeUrl(urlInput);
  };

  const handlePrepareDownload = async () => {
    if (!analyzed) return;
    setPreparingDownload(true);
    setErrorMsg('');
    setDirectDownload(null);
    setJob(null);

    try {
      let res = await fetchJson<{
        mode: 'direct' | 'job';
        downloadUrl?: string;
        filename?: string;
        sizeBytes?: number;
        jobId?: string;
      }>('/api/video/prepare-download', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysisId: analyzed.analysisId,
          targetFormat: selectedFormat,
          videoResolution,
        }),
      });

      if (res.proxyBlocked) {
        const qs = new URLSearchParams({
          a: analyzed.analysisId,
          f: selectedFormat,
          r: videoResolution,
        });
        res = await fetchJson<{
          mode: 'direct' | 'job';
          downloadUrl?: string;
          filename?: string;
          sizeBytes?: number;
          jobId?: string;
        }>(`/api/video/prepare?${qs.toString()}`);
      }

      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Unable to prepare media download.');
        return;
      }

      if (res.data.mode === 'direct' && res.data.downloadUrl && res.data.filename) {
        setDirectDownload({
          url: res.data.downloadUrl,
          filename: res.data.filename,
          sizeBytes: res.data.sizeBytes || 0,
        });
      } else if (res.data.mode === 'job' && res.data.jobId) {
        const jobRes = await fetchJson<ConversionJob>(`/api/jobs/${res.data.jobId}`);
        if (jobRes.ok && jobRes.data) {
          setJob(jobRes.data);
        }
      }
    } finally {
      setPreparingDownload(false);
    }
  };

  const handlePurgeSession = async (idToPurge: string) => {
    try {
      await fetch(`/api/files/${idToPurge}`, { method: 'DELETE' });
    } catch {
      // Ignore
    }
    if (job && job.jobId === idToPurge) {
      setJob({ ...job, deleted: true });
    } else if (analyzed && analyzed.analysisId === idToPurge) {
      setAnalyzed(null);
      setDirectDownload(null);
      setJob(null);
    }
  };

  const backendUnavailable = capabilities !== null && !capabilities.ffmpegAvailable;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Video Tools &amp; URL Analyzer</h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
          Inspect authorized direct video URLs, preview metadata and frame thumbnails, and download in permitted formats.
        </p>
      </div>

      {backendUnavailable && (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-200">
            The server-side media processing engine is not currently configured in this environment.
          </p>
        </div>
      )}

      {/* URL Input Card */}
      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 sm:p-7 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-3">
          <label htmlFor="video-url-input" className="block text-sm font-medium text-slate-200">
            Authorized Video or Direct Media URL
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              id="video-url-input"
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://example.com/public-media/clip.mp4"
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
            <button
              type="submit"
              disabled={analyzing || backendUnavailable}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{analyzing ? 'Analyzing...' : 'Analyze URL'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-1">
            <span>Supports direct MP4, WebM, MOV, MP3, WAV, OGG, AAC URLs (max 150 MB).</span>
            <button
              type="button"
              onClick={() => {
                const sampleUrl = `${window.location.origin}/api/samples/demo-video.mp4`;
                setUrlInput(sampleUrl);
                void analyzeUrl(sampleUrl);
              }}
              className="text-blue-400 hover:text-blue-300 underline underline-offset-4 cursor-pointer"
            >
              Load Sample Public MP4
            </button>
          </div>
        </form>

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-red-500/35 bg-red-950/25 p-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <p className="text-sm font-semibold text-red-200">Unable to Analyze Source</p>
              <p className="text-sm text-red-300/90 leading-relaxed">{errorMsg}</p>
              {proxyBlocked && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors"
                >
                  Open App in New Tab
                </a>
              )}
            </div>
          </div>
        )}

        {/* Analyzed Video Result */}
        {analyzed && (
          <div className="pt-4 border-t border-slate-800/80 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Thumbnail Preview */}
              <div className="md:col-span-5 rounded-xl overflow-hidden border border-slate-800 bg-[#07090F] aspect-video flex items-center justify-center">
                {analyzed.thumbnailUrl ? (
                  <img
                    src={analyzed.thumbnailUrl}
                    alt={`Preview frame for ${analyzed.title}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-slate-500 p-4 text-center">
                    <Film className="w-8 h-8" />
                    <span className="text-xs">No video frame preview available</span>
                  </div>
                )}
              </div>

              {/* Metadata */}
              <div className="md:col-span-7 space-y-4">
                <div>
                  <p className="text-xs text-blue-400 font-medium">Verified Authorized Media</p>
                  <h2 className="text-lg font-semibold text-white mt-1 break-words">{analyzed.title}</h2>
                  <p className="text-xs text-slate-400 font-mono mt-0.5 truncate">{analyzed.filename}</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs border-y border-slate-800/80 py-3.5">
                  <div>
                    <span className="text-slate-400 block">Duration</span>
                    <span className="font-mono tabular-nums text-sm font-medium text-white mt-0.5 block">
                      {formatDuration(analyzed.durationSeconds)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">File Size</span>
                    <span className="font-mono tabular-nums text-sm font-medium text-white mt-0.5 block">
                      {formatBytes(analyzed.fileSizeBytes)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Container</span>
                    <span className="font-mono text-sm font-medium text-white uppercase mt-0.5 block">
                      {analyzed.format}
                    </span>
                  </div>
                  {analyzed.videoStream && (
                    <div>
                      <span className="text-slate-400 block">Resolution</span>
                      <span className="font-mono tabular-nums text-sm font-medium text-white mt-0.5 block">
                        {analyzed.videoStream.width}×{analyzed.videoStream.height}
                        {analyzed.videoStream.fps ? ` · ${analyzed.videoStream.fps}fps` : ''}
                      </span>
                    </div>
                  )}
                  {analyzed.videoStream && (
                    <div>
                      <span className="text-slate-400 block">Video Codec</span>
                      <span className="font-mono text-sm font-medium text-white uppercase mt-0.5 block">
                        {analyzed.videoStream.codec}
                      </span>
                    </div>
                  )}
                  {analyzed.audioStream && (
                    <div>
                      <span className="text-slate-400 block">Audio Codec</span>
                      <span className="font-mono text-sm font-medium text-white uppercase mt-0.5 block">
                        {analyzed.audioStream.codec}
                      </span>
                    </div>
                  )}
                </div>

                {/* Format Selection */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-300">Select Permitted Output Format</span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      Session expires in {formatCountdown(analyzed.expiresAt, now)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {analyzed.permittedFormats.map((fmt) => {
                      const active = selectedFormat === fmt;
                      return (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => {
                            setSelectedFormat(fmt);
                            setDirectDownload(null);
                            setJob(null);
                          }}
                          className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-blue-600/20 border-blue-500 text-white'
                              : 'bg-[#07090F] border-slate-700/80 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {fmt === 'original' ? 'Original Source' : fmt.toUpperCase()}
                        </button>
                      );
                    })}
                  </div>

                  {['mp4', 'webm', 'mov'].includes(selectedFormat) && (
                    <div className="flex items-center gap-3 pt-1">
                      <label htmlFor="video-res-select" className="text-xs text-slate-400">
                        Max Resolution:
                      </label>
                      <select
                        id="video-res-select"
                        value={videoResolution}
                        onChange={(e) => setVideoResolution(e.target.value)}
                        className="px-3 py-1.5 rounded-lg bg-[#07090F] border border-slate-700 text-xs text-slate-100 focus:outline-none focus:border-blue-500"
                      >
                        <option value="original">Original Resolution</option>
                        <option value="1080p">1080p HD</option>
                        <option value="720p">720p HD</option>
                        <option value="480p">480p SD</option>
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handlePrepareDownload}
                      disabled={preparingDownload}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {preparingDownload ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                      <span>
                        {selectedFormat === 'original'
                          ? 'Prepare Original Download'
                          : `Convert & Prepare ${selectedFormat.toUpperCase()}`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handlePurgeSession(analyzed.analysisId)}
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 hover:border-red-500/60 text-xs font-medium text-slate-300 hover:text-red-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Clear Temporary Copy</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {directDownload && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{directDownload.filename}</p>
                    <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                      {formatBytes(directDownload.sizeBytes)} · Ready for download
                    </p>
                  </div>
                </div>
                <a
                  href={directDownload.url}
                  download={directDownload.filename}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Media File</span>
                </a>
              </div>
            )}

            {job && (
              <ConversionResultCard
                job={job}
                onPurge={handlePurgeSession}
                onReset={() => setJob(null)}
              />
            )}
          </div>
        )}
      </section>

      {/* Between-tool Ad Placement (strictly separated from download controls) */}
      <AdSlot placement="between-tools" />

      {/* Permitted Usage Notice */}
      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-3">
        <h2 className="text-base font-semibold text-white">Supported Sources &amp; Compliance</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Leo Media Tools verifies URLs for direct, unencrypted public media files and respects platform access controls. DRM-protected streams, login-gated videos, encrypted HLS/DASH manifests, and restricted third-party platforms are blocked automatically. Only download or convert content that you own or have explicit permission to process.
        </p>
      </section>
    </div>
  );
}
