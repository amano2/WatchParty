import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Transcodes `sourcePath` into 720p H.264/AAC HLS segments in `outDir`.
 * Always removes `sourcePath` when finished.
 */
export function transcodeToHls(sourcePath, outDir, onDone) {
  const args = [
    '-y',
    '-i', sourcePath,
    '-vf', "scale=-2:'min(720,ih)'",
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-crf', '23',
    '-maxrate', '2500k',
    '-bufsize', '5000k',
    '-g', '144',
    '-sc_threshold', '0',
    '-force_key_frames', 'expr:gte(t,n_forced*6)',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-ac', '2',
    '-f', 'hls',
    '-hls_time', '6',
    '-hls_playlist_type', 'vod',
    '-hls_flags', 'independent_segments',
    '-hls_segment_filename', path.join(outDir, 'seg%04d.ts'),
    path.join(outDir, 'index.m3u8'),
  ];

  const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  let stderrTail = '';
  proc.stderr?.on('data', (chunk) => {
    stderrTail = (stderrTail + chunk.toString()).slice(-1000);
  });

  let settled = false;
  const finish = async (ok, detail) => {
    if (settled) return;
    settled = true;
    await fs.rm(sourcePath, { force: true }).catch(() => {});
    onDone(ok, detail);
  };

  proc.on('error', (err) => finish(false, err.message));
  proc.on('close', (code) => {
    finish(code === 0, code === 0 ? undefined : `ffmpeg exited ${code}: ${stderrTail.trim()}`);
  });

  return proc;
}
