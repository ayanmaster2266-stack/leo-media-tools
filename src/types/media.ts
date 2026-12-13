export type PageRoute =
  | '/'
  | '/video-tools'
  | '/audio-tools'
  | '/file-converter'
  | '/about'
  | '/contact'
  | '/privacy-policy'
  | '/terms'
  | '/disclaimer'
  | '/copyright-policy';

export interface MediaStreamInfo {
  codec: string;
  width?: number;
  height?: number;
  fps?: string;
  sampleRate?: number;
  channels?: number;
  bitrate?: number;
}

export interface AnalyzedMedia {
  analysisId: string;
  sourceUrl: string;
  title: string;
  filename: string;
  mediaType: 'video' | 'audio';
  format: string;
  mimeType: string;
  durationSeconds: number;
  fileSizeBytes: number;
  thumbnailUrl?: string;
  videoStream?: MediaStreamInfo;
  audioStream?: MediaStreamInfo;
  permittedFormats: string[];
  expiresAt: number;
}

export interface ConversionJob {
  jobId: string;
  status: 'queued' | 'processing' | 'completed' | 'failed';
  progress: number;
  inputFilename: string;
  outputFilename?: string;
  targetFormat: string;
  outputSizeBytes?: number;
  durationSeconds?: number;
  downloadUrl?: string;
  expiresAt: number;
  error?: string;
  deleted?: boolean;
}

export interface ServerCapabilities {
  ffmpegAvailable: boolean;
  maxUploadBytes: number;
  maxRemoteBytes: number;
  retentionMinutes: number;
  supportedVideoFormats: string[];
  supportedAudioFormats: string[];
}
