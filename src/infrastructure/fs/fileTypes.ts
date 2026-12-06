import path from 'node:path';

const VIDEO = new Set(['.mp4', '.mkv', '.webm', '.mov', '.m4v']);
const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic', '.gif']);
const AUDIO = new Set(['.mp3', '.m4a', '.aac', '.ogg', '.opus', '.wav', '.flac']);

const ext = (f: string): string => path.extname(f).toLowerCase();

export const isVideoFile = (f: string): boolean => VIDEO.has(ext(f));
export const isImageFile = (f: string): boolean => IMAGE.has(ext(f));
export const isAudioFile = (f: string): boolean => AUDIO.has(ext(f));
/** Archivos auxiliares que no son contenido (json, partes, thumbnails de yt-dlp, etc.). */
export const isAuxFile = (f: string): boolean => ['.json', '.part', '.ytdl', '.txt'].includes(ext(f));
