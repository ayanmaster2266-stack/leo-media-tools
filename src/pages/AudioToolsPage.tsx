import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, AudioLines, Loader2, Search, ShieldAlert } from 'lucide-react';
import type { AnalyzedMedia, ConversionJob, ServerCapabilities } from '../types/media';
import { AdSlot } from '../components/AdSlot';
import { ConversionResultCard } from '../components/ConversionResultCard';
import { MediaDropzone } from '../components/MediaDropzone';
import { encodeTargetPayload, fetchJson } from '../utils/api';
import { formatBytes, formatDuration } from '../utils/format';

interface AudioToolsPageProps {
  initialUrl?: string;
  capabilities: ServerCapabilities | null;
}

const AUDIO_FORMATS = [
  { id: 'mp3', label: 'MP3', desc: 'Universal compressed audio' },
  { id: 'wav', label: 'WAV', desc: 'Lossless 16-bit PCM' },
  { id: 'aac', label: 'AAC', desc: 'High-efficiency mobile audio' },
  { id: 'ogg', label: 'OGG', desc: 'Open Vorbis container' },
];

const BITRATE_OPTIONS = [
  { id: '128k', label: '128 kbps · Standard' },
  { id: '192k', label: '192 kbps · High' },
  { id: '256k', label: '256 kbps · Studio' },
  { id: '320k', label: '320 kbps · Maximum' },
];

export function AudioToolsPage({ initialUrl = '', capabilities }: AudioToolsPageProps) {
  const [sourceMode, setSourceMode] = useState<'upload' | 'url'>(initialUrl ? 'url' : 'upload');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [analyzingUrl, setAnalyzingUrl] = useState(false);
  const [analyzedUrlMedia, setAnalyzedUrlMedia] = useState<AnalyzedMedia | null>(null);
  const [targetFormat, setTargetFormat] = useState('mp3');
  const [audioBitrate, setAudioBitrate] = useState('192k');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sourceInfo, setSourceInfo] = useState<{
    filename: string;
    format: string;
    durationSeconds: number;
    codec: string;
    sampleRate?: number;
    channels?: number;
    fileSizeBytes?: number;
  } | null>(null);
  const [job, setJob] = useState<ConversionJob | null>(null);
  const lastAutoUrlRef = useRef('');

  const handleAnalyzeAudioUrl = async (targetUrl: string) => {
    let cleaned = targetUrl.trim();
    if (!cleaned) {
      setErrorMsg('Please enter a direct audio or media URL to analyze.');
      return;
    }
    if (!cleaned.startsWith('/api/samples/') && !/^https?:\/\//i.test(cleaned) && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(\/|$|\?)/.test(cleaned)) {
      cleaned = `https://${cleaned}`;
      setUrlInput(cleaned);
    }

    setAnalyzingUrl(true);
    setErrorMsg('');
    setAnalyzedUrlMedia(null);
    setSourceInfo(null);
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
        setErrorMsg(
          res.proxyBlocked
            ? 'Your browser or preview iframe blocked the API request (HTTP 403). Open the app in a new tab or allow third-party cookies for this preview domain.'
            : res.error || 'Could not analyze the audio URL.'
        );
        return;
      }

      let media: AnalyzedMedia | null = res.data;
      if (res.status === 202 && res.data.pending && res.data.analysisId) {
        media = null;
        for (let attempt = 0; attempt < 90; attempt++) {
          await new Promise((r) => setTimeout(r, 700));
          const poll = await fetchJson<AnalyzedMedia & { status?: string }>(`/api/video/analyze/${res.data.analysisId}`);
          if (!poll.ok) {
            setErrorMsg(poll.error || 'Could not analyze the audio URL.');
            return;
          }
          if (poll.data?.status === 'ready') {
            media = poll.data;
            break;
          }
        }
      }

      if (!media || !media.audioStream) {
        setErrorMsg('No audio stream was detected in the provided media URL.');
        return;
      }
      setAnalyzedUrlMedia(media);
      setSourceInfo({
        filename: media.filename,
        format: media.format,
        durationSeconds: media.durationSeconds,
        codec: media.audioStream.codec,
        sampleRate: media.audioStream.sampleRate,
        channels: media.audioStream.channels,
        fileSizeBytes: media.fileSizeBytes,
      });
    } finally {
      setAnalyzingUrl(false);
    }
  };

  useEffect(() => {
    if (initialUrl && lastAutoUrlRef.current !== initialUrl) {
      lastAutoUrlRef.current = initialUrl;
      setSourceMode('url');
      setUrlInput(initialUrl);
      void handleAnalyzeAudioUrl(initialUrl);
    }
  }, [initialUrl]);

  useEffect(() => {
    if (!job || (job.status !== 'processing' && job.status !== 'queued')) return;
    const timer = setInterval(async () => {
      const res = await fetchJson<ConversionJob>(`/api/jobs/${job.jobId}`);
      if (res.ok && res.data) {
        setJob(res.data);
      }
    }, 600);
    return () => clearInterval(timer);
  }, [job]);

  const handleConvert = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setJob(null);

    if (sourceMode === 'upload' && !selectedFile) {
      setErrorMsg('Please select or drop an audio or video file first.');
      return;
    }
    if (sourceMode === 'url' && !urlInput.trim()) {
      setErrorMsg('Please provide a direct audio or media URL.');
      return;
    }

    setSubmitting(true);
    try {
      if (sourceMode === 'url' && analyzedUrlMedia && analyzedUrlMedia.sourceUrl.trim() === urlInput.trim()) {
        let res = await fetchJson<{ jobId?: string }>('/api/video/prepare-download', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            analysisId: analyzedUrlMedia.analysisId,
            targetFormat,
            audioBitrate,
          }),
        });
        if (res.proxyBlocked) {
          const qs = new URLSearchParams({
            a: analyzedUrlMedia.analysisId,
            f: targetFormat,
            b: audioBitrate,
          });
          res = await fetchJson<{ jobId?: string }>(`/api/video/prepare?${qs.toString()}`);
        }
        if (res.ok && res.data?.jobId) {
          const jobRes = await fetchJson<ConversionJob>(`/api/jobs/${res.data.jobId}`);
          if (jobRes.ok && jobRes.data) {
            setJob(jobRes.data);
            return;
          }
        }
      }

      const formData = new FormData();
      formData.append('targetFormat', targetFormat);
      formData.append('audioBitrate', audioBitrate);
      if (sourceMode === 'upload' && selectedFile) {
        formData.append('file', selectedFile);
      } else {
        formData.append('encodedTarget', encodeTargetPayload(urlInput.trim()));
      }

      const res = await fetchJson<{
        jobId?: string;
        sourceInfo?: {
          filename: string;
          format: string;
          durationSeconds: number;
          codec: string;
          sampleRate?: number;
          channels?: number;
        };
      }>('/api/audio/process', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Could not process the audio input.');
        return;
      }

      if (res.data.sourceInfo) {
        setSourceInfo(res.data.sourceInfo);
      }
      if (res.data.jobId) {
        const jobRes = await fetchJson<ConversionJob>(`/api/jobs/${res.data.jobId}`);
        if (jobRes.ok && jobRes.data) {
          setJob(jobRes.data);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePurge = async (jobId: string) => {
    try {
      await fetch(`/api/files/${jobId}`, { method: 'DELETE' });
    } catch {
      // Ignore
    }
    if (job) {
      setJob({ ...job, deleted: true });
    }
  };

  const backendUnavailable = capabilities !== null && !capabilities.ffmpegAvailable;
  const maxUploadBytes = capabilities?.maxUploadBytes ?? 100 * 1024 * 1024;

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Audio Tools &amp; Converter</h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
          Upload audio files or analyze authorized direct media URLs to convert into MP3, WAV, AAC, or OGG with selectable bitrate.
        </p>
      </div>

      {backendUnavailable && (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-200">
            The server-side audio processing engine is not currently configured in this environment.
          </p>
        </div>
      )}

      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 sm:p-7 space-y-6">
        {/* Source Mode Switcher */}
        <div className="inline-flex items-center p-1 rounded-xl bg-[#07090F] border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setSourceMode('upload');
              setErrorMsg('');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === 'upload' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Upload Audio File
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('url');
              setErrorMsg('');
            }}
            className={`px-4 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === 'url' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Direct Media URL
          </button>
        </div>

        <form onSubmit={handleConvert} className="space-y-6">
          {sourceMode === 'upload' ? (
            <MediaDropzone
              accept=".mp3,.wav,.aac,.ogg,.flac,.m4a,.mp4,.webm,.mov,audio/*,video/*"
              acceptLabel="MP3, WAV, AAC, OGG, FLAC, M4A (or extract audio from MP4/WebM)"
              allowedExtensions={['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a', 'mp4', 'webm', 'mov', 'mkv', 'avi']}
              maxSizeBytes={maxUploadBytes}
              selectedFile={selectedFile}
              onFileSelect={(f) => {
                setSelectedFile(f);
                setJob(null);
                setSourceInfo(null);
              }}
              onValidationError={setErrorMsg}
              disabled={submitting || backendUnavailable}
            />
          ) : (
            <div className="space-y-2.5">
              <label htmlFor="audio-url-input" className="block text-sm font-medium text-slate-200">
                Authorized Direct Audio or Video URL
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="audio-url-input"
                  type="text"
                  value={urlInput}
                  onChange={(e) => {
                    setUrlInput(e.target.value);
                    setAnalyzedUrlMedia(null);
                  }}
                  placeholder="https://example.com/audio/sample.wav"
                  className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => void handleAnalyzeAudioUrl(urlInput)}
                  disabled={analyzingUrl || backendUnavailable}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl border border-slate-700 hover:border-violet-500/70 bg-[#07090F] hover:bg-slate-900 disabled:opacity-50 text-sm font-medium text-slate-100 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {analyzingUrl ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4 text-violet-400" />}
                  <span>{analyzingUrl ? 'Analyzing...' : 'Analyze URL'}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>Only direct, publicly authorized audio/media URLs are supported.</span>
                <button
                  type="button"
                  onClick={() => {
                    const sample = `${window.location.origin}/api/samples/demo-audio.wav`;
                    setUrlInput(sample);
                    void handleAnalyzeAudioUrl(sample);
                  }}
                  className="text-violet-400 hover:text-violet-300 underline underline-offset-4 cursor-pointer"
                >
                  Analyze Sample WAV Audio
                </button>
              </div>
            </div>
          )}

          {/* Output Format Selection */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-2">
            <div className="md:col-span-7 space-y-2.5">
              <span className="block text-xs font-medium text-slate-300">Output Format</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {AUDIO_FORMATS.map((fmt) => {
                  const active = targetFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setTargetFormat(fmt.id)}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-violet-600/20 border-violet-500 text-white'
                          : 'bg-[#07090F] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{fmt.label}</span>
                      <span className="block text-[11px] text-slate-400 mt-0.5 truncate">{fmt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="md:col-span-5 space-y-2.5">
              <label htmlFor="audio-bitrate-select" className="block text-xs font-medium text-slate-300">
                Audio Quality
              </label>
              {targetFormat === 'wav' ? (
                <div className="min-h-[60px] px-4 py-3 rounded-xl bg-[#07090F] border border-slate-800 text-xs text-slate-300 flex items-center">
                  Lossless Uncompressed 16-bit PCM (WAV)
                </div>
              ) : (
                <select
                  id="audio-bitrate-select"
                  value={audioBitrate}
                  onChange={(e) => setAudioBitrate(e.target.value)}
                  className="w-full min-h-[60px] px-4 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-violet-500"
                >
                  {BITRATE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-red-500/35 bg-red-950/25 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-200">{errorMsg}</p>
            </div>
          )}

          <div className="flex items-center justify-between gap-4 pt-2">
            <button
              type="submit"
              disabled={submitting || analyzingUrl || backendUnavailable}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <AudioLines className="w-4 h-4" />}
              <span>{submitting ? 'Processing Audio...' : `Convert to ${targetFormat.toUpperCase()}`}</span>
            </button>
          </div>
        </form>

        {/* Source Audio Stream Info */}
        {sourceInfo && (
          <div className="pt-4 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
            <div className="col-span-2 sm:col-span-1">
              <span className="text-slate-400 block">Source Track</span>
              <span className="text-slate-100 font-medium truncate block mt-0.5">{sourceInfo.filename}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Duration</span>
              <span className="font-mono tabular-nums text-slate-100 block mt-0.5">
                {formatDuration(sourceInfo.durationSeconds)}
              </span>
            </div>
            <div>
              <span className="text-slate-400 block">Input Codec</span>
              <span className="font-mono uppercase text-slate-100 block mt-0.5">{sourceInfo.codec}</span>
            </div>
            <div>
              <span className="text-slate-400 block">Sample Rate / Ch</span>
              <span className="font-mono tabular-nums text-slate-100 block mt-0.5">
                {sourceInfo.sampleRate ? `${sourceInfo.sampleRate} Hz` : 'Standard'}
                {sourceInfo.channels ? ` · ${sourceInfo.channels}ch` : ''}
              </span>
            </div>
            {sourceInfo.fileSizeBytes ? (
              <div>
                <span className="text-slate-400 block">File Size</span>
                <span className="font-mono tabular-nums text-slate-100 block mt-0.5">
                  {formatBytes(sourceInfo.fileSizeBytes)}
                </span>
              </div>
            ) : null}
          </div>
        )}

        {job && (
          <ConversionResultCard
            job={job}
            onPurge={handlePurge}
            onReset={() => {
              setJob(null);
            }}
          />
        )}
      </section>

      <AdSlot placement="between-tools" />

      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-2.5">
        <h2 className="text-base font-semibold text-white">Permissioned Audio Processing</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Only process or convert audio tracks that you created, licensed, or have explicit authorization to use. Uploaded source files are deleted immediately after conversion completes.
        </p>
      </section>
    </div>
  );
}
