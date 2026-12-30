import { spawn } from 'node:child_process';

const TUNNEL_URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

/**
 * Starts a Cloudflare quick tunnel to `http://localhost:${port}`.
 * Returns a cleanup function; never throws if `cloudflared` is missing.
 */
export function startQuickTunnel(port, onUrl) {
  const proc = spawn('cloudflared', ['tunnel', '--url', `http://localhost:${port}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let found = false;
  const scan = (chunk) => {
    if (found) return;
    const match = chunk.toString().match(TUNNEL_URL_RE);
    if (match) {
      found = true;
      onUrl(match[0]);
    }
  };

  proc.stdout?.on('data', scan);
  proc.stderr?.on('data', scan);
  proc.on('error', (err) => {
    if (err.code === 'ENOENT') {
      console.log('[tunnel] cloudflared not found on PATH; sharing locally only');
    } else {
      console.log(`[tunnel] error: ${err.message}`);
    }
  });

  return () => {
    if (!proc.killed) proc.kill();
  };
}
