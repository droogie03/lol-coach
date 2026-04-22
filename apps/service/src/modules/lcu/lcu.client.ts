import * as fs from 'fs';
import * as https from 'https';

const DEFAULT_LOCKFILE_PATHS = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'C:\\Program Files\\Riot Games\\League of Legends\\lockfile',
];

export interface LcuConnection {
  port: number;
  password: string;
}

function parseLockfile(content: string): LcuConnection | null {
  const parts = content.trim().split(':');
  if (parts.length < 5) return null;
  const port = Number(parts[2]);
  const password = parts[3];
  if (!port || !password) return null;
  return { port, password };
}

export function getLcuConnection(customPath?: string): LcuConnection | null {
  const paths = customPath
    ? [customPath, ...DEFAULT_LOCKFILE_PATHS]
    : DEFAULT_LOCKFILE_PATHS;

  for (const p of paths) {
    try {
      const content = fs.readFileSync(p, 'utf-8');
      const conn = parseLockfile(content);
      if (conn) return conn;
    } catch {
      // file not found or unreadable — try next
    }
  }
  return null;
}

const insecureAgent = new https.Agent({ rejectUnauthorized: false });

export function lcuRequest<T>(
  conn: LcuConnection,
  endpoint: string,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(`riot:${conn.password}`).toString('base64');
    const options: https.RequestOptions = {
      hostname: '127.0.0.1',
      port: conn.port,
      path: endpoint,
      method: 'GET',
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: 'application/json',
      },
      agent: insecureAgent,
      timeout: 3000,
    };

    const req = https.request(options, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks).toString();
        try {
          resolve(JSON.parse(body) as T);
        } catch {
          reject(new Error(`LCU parse error: ${body.slice(0, 100)}`));
        }
      });
    });

    req.on('error', reject);
    req.on('timeout', () => { req.destroy(); reject(new Error('LCU request timeout')); });
    req.end();
  });
}
