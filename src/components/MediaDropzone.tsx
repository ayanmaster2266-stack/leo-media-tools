import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { FileAudio, FileVideo, Upload, X } from 'lucide-react';
import { formatBytes } from '../utils/format';

interface MediaDropzoneProps {
  accept: string;
  acceptLabel: string;
  maxSizeBytes: number;
  selectedFile: File | null;
  onFileSelect: (file: File | null) => void;
  onValidationError: (msg: string) => void;
  disabled?: boolean;
  allowedExtensions: string[];
}

export function MediaDropzone({
  accept,
  acceptLabel,
  maxSizeBytes,
  selectedFile,
  onFileSelect,
  onValidationError,
  disabled = false,
  allowedExtensions,
}: MediaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const validateAndPick = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!allowedExtensions.includes(ext)) {
      onValidationError(`Unsupported file type ".${ext || 'unknown'}". Allowed formats: ${acceptLabel}.`);
      return;
    }
    if (file.size > maxSizeBytes) {
      onValidationError(`File exceeds the ${formatBytes(maxSizeBytes)} upload limit.`);
      return;
    }
    if (file.size === 0) {
      onValidationError('Selected file is empty.');
      return;
    }
    onValidationError('');
    onFileSelect(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    validateAndPick(e.dataTransfer.files?.[0]);
  };

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    validateAndPick(e.target.files?.[0]);
    e.target.value = '';
  };

  const isAudio = selectedFile
    ? ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'].includes(selectedFile.name.split('.').pop()?.toLowerCase() || '')
    : false;

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={handleDrop}
      className={`rounded-xl border border-dashed transition-colors duration-150 p-6 ${
        isDragging
          ? 'border-blue-500 bg-blue-950/20'
          : 'border-slate-700/80 bg-[#0D1322]/60 hover:border-slate-600'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        onChange={handleChange}
        className="sr-only"
        aria-label="Upload media file"
      />

      {selectedFile ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-blue-600/15 border border-blue-500/25 flex items-center justify-center shrink-0 text-blue-400">
              {isAudio ? <FileAudio className="w-5 h-5" /> : <FileVideo className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100 truncate">{selectedFile.name}</p>
              <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                {formatBytes(selectedFile.size)} · Ready for upload
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 border border-slate-700 hover:border-slate-500 hover:bg-slate-800/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Replace File
            </button>
            <button
              type="button"
              onClick={() => onFileSelect(null)}
              aria-label="Clear selected file"
              className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center text-center py-4">
          <div className="w-12 h-12 rounded-xl bg-[#121A2E] border border-slate-700/70 flex items-center justify-center text-blue-400 mb-3.5">
            <Upload className="w-5 h-5" />
          </div>
          <p className="text-sm font-medium text-slate-100">
            Drag and drop a media file here, or{' '}
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="text-blue-400 hover:text-blue-300 underline underline-offset-4 cursor-pointer"
            >
              browse your device
            </button>
          </p>
          <p className="text-xs text-slate-400 mt-1.5">
            Supported: {acceptLabel} · Max {formatBytes(maxSizeBytes)}
          </p>
        </div>
      )}
    </div>
  );
}
