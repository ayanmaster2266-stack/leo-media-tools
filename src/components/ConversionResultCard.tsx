import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, Download, Loader2, Trash2, AlertCircle } from 'lucide-react';
import type { ConversionJob } from '../types/media';
import { formatBytes, formatCountdown, formatDuration } from '../utils/format';

interface ConversionResultCardProps {
  job: ConversionJob;
  onPurge: (jobId: string) => void;
  onReset: () => void;
}

export function ConversionResultCard({ job, onPurge, onReset }: ConversionResultCardProps) {
  const [now, setNow] = useState(() => Date.now());
  const [purging, setPurging] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const isExpired = now >= job.expiresAt;

  const handlePurge = async () => {
    setPurging(true);
    await onPurge(job.jobId);
    setPurging(false);
  };

  if (job.status === 'processing' || job.status === 'queued') {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#090D18] p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Loader2 className="w-5 h-5 text-blue-400 animate-spin shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">
                Converting {job.inputFilename} to {job.targetFormat.toUpperCase()}
              </p>
              <p className="text-xs text-slate-400 mt-0.5">Encoding streams on server...</p>
            </div>
          </div>
          <span className="font-mono tabular-nums text-sm font-semibold text-blue-400 shrink-0">
            {job.progress}%
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-blue-500 to-violet-500 transition-all duration-200"
            style={{ width: `${Math.max(4, job.progress)}%` }}
          />
        </div>
      </div>
    );
  }

  if (job.status === 'failed') {
    return (
      <div role="alert" className="rounded-xl border border-red-500/30 bg-red-950/20 p-5 space-y-3">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-red-200">Conversion Failed</p>
            <p className="text-sm text-red-300/90">{job.error || 'An error occurred while converting this file.'}</p>
          </div>
        </div>
        <div>
          <button
            type="button"
            onClick={onReset}
            className="px-4 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 transition-colors cursor-pointer"
          >
            Try Another File
          </button>
        </div>
      </div>
    );
  }

  if (job.deleted || isExpired) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#090D18] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-semibold text-slate-200">Temporary File Deleted</p>
          <p className="text-xs text-slate-400">
            {job.outputFilename} has been removed from temporary server storage.
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Convert Another File
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white truncate">{job.outputFilename}</p>
            <p className="text-xs text-slate-300 mt-1 font-mono tabular-nums">
              {job.targetFormat.toUpperCase()} · {formatBytes(job.outputSizeBytes)}
              {job.durationSeconds ? ` · ${formatDuration(job.durationSeconds)}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300 font-mono tabular-nums shrink-0">
          <Clock className="w-4 h-4 text-slate-400" />
          <span>Auto-deletes in {formatCountdown(job.expiresAt, now)}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/70">
        <div className="flex flex-wrap items-center gap-3">
          {job.downloadUrl && (
            <a
              href={job.downloadUrl}
              download={job.outputFilename}
              className="min-h-[42px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download {job.targetFormat.toUpperCase()}</span>
            </a>
          )}
          <button
            type="button"
            onClick={handlePurge}
            disabled={purging}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 hover:border-red-500/60 hover:bg-red-950/30 text-xs font-medium text-slate-300 hover:text-red-200 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>{purging ? 'Deleting...' : 'Delete Now'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="text-xs font-medium text-slate-400 hover:text-white underline underline-offset-4 cursor-pointer"
        >
          Start New Conversion
        </button>
      </div>
    </div>
  );
}
