import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertCircle, Loader2, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ConversionJob, ServerCapabilities } from '../types/media';
import { AdSlot } from '../components/AdSlot';
import { ConversionResultCard } from '../components/ConversionResultCard';
import { MediaDropzone } from '../components/MediaDropzone';
import { fetchJson } from '../utils/api';
import { formatDuration } from '../utils/format';

interface FileConverterPageProps {
  capabilities: ServerCapabilities | null;
}

const VIDEO_TARGETS = [
  { id: 'mp4', label: 'MP4', sub: 'H.264 + AAC' },
  { id: 'webm', label: 'WebM', sub: 'VP8/Vorbis' },
  { id: 'mov', label: 'MOV', sub: 'QuickTime' },
];

const AUDIO_TARGETS = [
  { id: 'mp3', label: 'MP3', sub: 'LAME Audio' },
  { id: 'wav', label: 'WAV', sub: 'PCM Lossless' },
  { id: 'aac', label: 'AAC', sub: 'ADTS Stream' },
  { id: 'ogg', label: 'OGG', sub: 'Vorbis Audio' },
];

const AUDIO_ONLY_EXTS = new Set(['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']);

export function FileConverterPage({ capabilities }: FileConverterPageProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [targetFormat, setTargetFormat] = useState('mp4');
  const [videoResolution, setVideoResolution] = useState('original');
  const [audioBitrate, setAudioBitrate] = useState('192k');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sourceSummary, setSourceSummary] = useState<{
    filename: string;
    format: string;
    durationSeconds: number;
    hasVideo: boolean;
    hasAudio: boolean;
  } | null>(null);
  const [job, setJob] = useState<ConversionJob | null>(null);

  const selectedExt = selectedFile?.name.split('.').pop()?.toLowerCase() || '';
  const isAudioSource = AUDIO_ONLY_EXTS.has(selectedExt);

  useEffect(() => {
    if (isAudioSource && ['mp4', 'webm', 'mov'].includes(targetFormat)) {
      setTargetFormat('mp3');
    }
  }, [isAudioSource, targetFormat]);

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setJob(null);
    setSourceSummary(null);

    if (!selectedFile) {
      setErrorMsg('Please drop or browse a supported video or audio file to convert.');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('targetFormat', targetFormat);
      formData.append('videoResolution', videoResolution);
      formData.append('audioBitrate', audioBitrate);

      const res = await fetchJson<{
        jobId?: string;
        sourceInfo?: {
          filename: string;
          format: string;
          durationSeconds: number;
          videoStream?: unknown;
          audioStream?: unknown;
        };
      }>('/api/convert', {
        method: 'POST',
        body: formData,
      });
      if (!res.ok || !res.data) {
        setErrorMsg(res.error || 'Conversion failed to start.');
        return;
      }

      if (res.data.sourceInfo) {
        setSourceSummary({
          filename: res.data.sourceInfo.filename,
          format: res.data.sourceInfo.format,
          durationSeconds: res.data.sourceInfo.durationSeconds,
          hasVideo: Boolean(res.data.sourceInfo.videoStream),
          hasAudio: Boolean(res.data.sourceInfo.audioStream),
        });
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
  const isVideoTarget = ['mp4', 'webm', 'mov'].includes(targetFormat);

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">Online File Converter</h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
          Convert video and audio files across MP4, WebM, MOV, MP3, WAV, AAC, and OGG with automatic temporary storage cleanup.
        </p>
      </div>

      {backendUnavailable && (
        <div role="alert" className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-sm text-amber-200">
            The server-side conversion engine is not currently configured in this environment.
          </p>
        </div>
      )}

      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 sm:p-7 space-y-6">
        <form onSubmit={handleSubmit} className="space-y-6">
          <MediaDropzone
            accept=".mp4,.webm,.mov,.mkv,.avi,.m4v,.mp3,.wav,.aac,.ogg,.flac,.m4a,video/*,audio/*"
            acceptLabel="MP4, WebM, MOV, MKV, AVI, MP3, WAV, AAC, OGG, FLAC, M4A"
            allowedExtensions={['mp4', 'webm', 'mov', 'mkv', 'avi', 'm4v', 'mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a']}
            maxSizeBytes={maxUploadBytes}
            selectedFile={selectedFile}
            onFileSelect={(f) => {
              setSelectedFile(f);
              setJob(null);
              setSourceSummary(null);
            }}
            onValidationError={setErrorMsg}
            disabled={submitting || backendUnavailable}
          />

          {/* Target Format Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">Video Formats</span>
                {isAudioSource && (
                  <span className="text-[11px] text-slate-500">Requires video input</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {VIDEO_TARGETS.map((fmt) => {
                  const active = targetFormat === fmt.id;
                  return (
                    <button
                      key={fmt.id}
                      type="button"
                      disabled={isAudioSource}
                      onClick={() => setTargetFormat(fmt.id)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        isAudioSource
                          ? 'opacity-40 cursor-not-allowed bg-[#07090F] border-slate-800/60 text-slate-500'
                          : active
                            ? 'bg-blue-600/20 border-blue-500 text-white cursor-pointer'
                            : 'bg-[#07090F] border-slate-800 text-slate-300 hover:border-slate-600 cursor-pointer'
                      }`}
                    >
                      <span className="block text-sm font-semibold">{fmt.label}</span>
                      <span className="block text-[11px] text-slate-400 mt-0.5">{fmt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-slate-300">Audio Formats (or Extract Track)</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {AUDIO_TARGETS.map((fmt) => {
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
                      <span className="block text-[11px] text-slate-400 mt-0.5 truncate">{fmt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Quality Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {isVideoTarget && (
              <div className="space-y-1.5">
                <label htmlFor="converter-resolution" className="block text-xs font-medium text-slate-300">
                  Target Resolution
                </label>
                <select
                  id="converter-resolution"
                  value={videoResolution}
                  onChange={(e) => setVideoResolution(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="original">Keep Original Resolution</option>
                  <option value="1080p">1080p Full HD</option>
                  <option value="720p">720p HD</option>
                  <option value="480p">480p Standard</option>
                </select>
              </div>
            )}

            {targetFormat !== 'wav' && (
              <div className="space-y-1.5">
                <label htmlFor="converter-bitrate" className="block text-xs font-medium text-slate-300">
                  Audio Bitrate
                </label>
                <select
                  id="converter-bitrate"
                  value={audioBitrate}
                  onChange={(e) => setAudioBitrate(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#07090F] border border-slate-700/80 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="128k">128 kbps</option>
                  <option value="192k">192 kbps (Recommended)</option>
                  <option value="256k">256 kbps</option>
                  <option value="320k">320 kbps</option>
                </select>
              </div>
            )}
          </div>

          {errorMsg && (
            <div role="alert" className="rounded-xl border border-red-500/35 bg-red-950/25 p-4 flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-200">{errorMsg}</p>
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || backendUnavailable}
              className="min-h-[46px] px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span>{submitting ? 'Uploading & Converting...' : `Convert File to ${targetFormat.toUpperCase()}`}</span>
            </button>
          </div>
        </form>

        {sourceSummary && (
          <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-300">
            <span>
              Source: <strong className="text-white">{sourceSummary.filename}</strong>
            </span>
            <span className="font-mono tabular-nums">
              Container: {sourceSummary.format.toUpperCase()}
            </span>
            <span className="font-mono tabular-nums">
              Duration: {formatDuration(sourceSummary.durationSeconds)}
            </span>
          </div>
        )}

        {job && (
          <ConversionResultCard
            job={job}
            onPurge={handlePurge}
            onReset={() => {
              setJob(null);
              setSourceSummary(null);
              setSelectedFile(null);
            }}
          />
        )}
      </section>

      <AdSlot placement="between-tools" />

      <section className="rounded-2xl border border-slate-800/80 bg-[#0D1322] p-6 space-y-2.5">
        <h2 className="text-base font-semibold text-white">Temporary Storage &amp; Automatic Cleanup</h2>
        <p className="text-sm text-slate-300 leading-relaxed">
          Uploaded source files are purged immediately as soon as conversion finishes. Converted output files remain available for 15 minutes in isolated temporary storage before automatic deletion, or you can purge them immediately with a single click.
        </p>
      </section>
    </div>
  );
}
