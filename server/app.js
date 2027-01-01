import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { Core, Refused, userName } from '../shared/core.js';
import { Database } from './database.js';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

/**
 * One address serves the website and a WebSocket at /live. On the socket each side
 * sends JSON: { id, action, args } gets { id, result } or { id, error } back, and
 * { event } arrives when somebody else does something.
 */
export function createApp({ file = 'isgo.db', dist = 'dist' } = {}) {
  const database = new Database(file);
  const sockets = new Map();
  const attempts = new Map();

  const core = new Core(database, (users, event) => {
    const message = JSON.stringify({ event });
    for (const user of users) for (const socket of sockets.get(user) ?? []) socket.send(message);
  });

  const server = createServer((request, response) => {
    const path = decodeURI(new URL(request.url, 'http://localhost').pathname);
    if (path === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' }).end('{"isgo":true}');
      return;
    }
    let found = join(dist, normalize(path));
    if (!found.startsWith(dist + sep) || !existsSync(found) || !statSync(found).isFile()) found = join(dist, 'index.html');
    if (!existsSync(found)) {
      response.writeHead(404).end('Run "npm run build" first.');
      return;
    }
    const cache = found.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache';
    response.writeHead(200, { 'content-type': TYPES[extname(found)] ?? 'application/octet-stream', 'cache-control': cache });
    createReadStream(found).pipe(response);
  });

  const live = new WebSocketServer({
    server,
    path: '/live',
    maxPayload: 1_500_000,
    // Other websites can't use the session of somebody who is signed in here.
    verifyClient: ({ origin, req }) => !origin || new URL(origin).hostname === req.headers.host?.replace(/:\d+$/, ''),
  });

  live.on('connection', (socket, request) => {
    const session = { user: null, token: null };
    let budget = 300;
    const refill = setInterval(() => (budget = 300), 5000);

    const signIn = (user, token = database.startSession(user)) => {
      leave();
      Object.assign(session, { user, token });
      if (!sockets.has(user)) sockets.set(user, new Set());
      sockets.get(user).add(socket);
      return { token, me: core.run(user, 'me') };
    };
    const leave = () => {
      const own = sockets.get(session.user);
      own?.delete(socket);
      if (own?.size === 0) sockets.delete(session.user);
      session.user = null;
    };

    const ACCOUNT = {
      signUp({ name, password }) {
        limit(attempts, request.socket.remoteAddress);
        const id = userName(name).toLowerCase();
        if (typeof password !== 'string' || password.length < 8 || password.length > 200)
          throw new Refused('A password has at least 8 characters.');
        database.addPassword(id, password);
        core.addUser(name);
        return signIn(id);
      },
      signIn({ name, password }) {
        limit(attempts, request.socket.remoteAddress);
        const id = String(name ?? '').trim().toLowerCase();
        if (!database.checkPassword(id, String(password ?? '').slice(0, 200))) throw new Refused('The name or the password is wrong.');
        return signIn(id);
      },
      resume({ token }) {
        const user = database.userOf(token);
        if (!user) throw new Refused('Sign in again.');
        return signIn(user, token);
      },
      signOut() {
        database.endSession(session.token);
        leave();
      },
    };

    socket.on('message', (data) => {
      const message = read(data);
      if (!message) return socket.close(1003);
      const { id } = message;
      try {
        if (--budget < 0) throw new Refused('That was too much at once. Wait a few seconds.');
        const own = Object.hasOwn(ACCOUNT, message.action) ? ACCOUNT[message.action] : null;
        if (!own && !session.user) throw new Refused('Sign in again.');
        const result = own ? own(message.args ?? {}) : core.run(session.user, message.action, message.args);
        socket.send(JSON.stringify({ id, result: result ?? null }));
      } catch (error) {
        if (!(error instanceof Refused)) console.error(error);
        socket.send(JSON.stringify({ id, error: error instanceof Refused ? error.message : 'Something went wrong here. Try again.' }));
      }
    });
    socket.on('error', () => {});
    socket.on('close', () => {
      clearInterval(refill);
      leave();
    });
  });

  server.on('close', () => database.close());
  return server;
}

function read(data) {
  try {
    const message = JSON.parse(data);
    return typeof message?.action === 'string' ? message : null;
  } catch {
    return null;
  }
}

/** Twenty tries in ten minutes from one address. */
function limit(attempts, address) {
  const now = Date.now();
  const recent = (attempts.get(address) ?? []).filter((at) => now - at < 600_000);
  if (recent.length >= 20) throw new Refused('Too many tries. Wait ten minutes.');
  attempts.set(address, [...recent, now]);
}
