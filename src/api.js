import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Core, Refused } from '../shared/core.js';
import { MemoryStore } from '../shared/memory.js';
import { fillDemo } from './demo.js';

/**
 * The website talks to a server when there is one at the same address. Without a server,
 * such as on a static host, it runs the same code in the browser as a demo.
 */
const listeners = new Set();
const watchers = new Set();
let state = { ready: false, demo: false, online: true, me: null };
let backend = null;

function set(next) {
  state = { ...state, ...next };
  watchers.forEach((watcher) => watcher());
}

const receive = (event) => listeners.forEach((listener) => listener(event));

export const call = (action, args) => backend.call(action, args);

export async function begin() {
  const server = await fetch('/health')
    .then((response) => response.json())
    .then((body) => body.isgo === true)
    .catch(() => false);
  backend = server ? remote() : local();
  set({ demo: !server });
  await backend.begin();
  set({ ready: true });
}

export async function signIn(action, args) {
  const { token, me } = await backend.call(action, args);
  backend.remember(token);
  set({ me });
}

export async function signOut() {
  await backend.call('signOut').catch(() => {});
  backend.remember(null);
  set({ me: null });
}

export const refreshMe = (me) => set({ me });

function remote() {
  let socket;
  let count = 0;
  let wait = 500;
  const waiting = new Map();

  const open = () =>
    new Promise((resolve) => {
      socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/live`);
      socket.onmessage = ({ data }) => {
        const { id, result, error, event } = JSON.parse(data);
        if (event) return receive(event);
        const request = waiting.get(id);
        waiting.delete(id);
        if (error) request?.reject(new Refused(error));
        else request?.resolve(result);
      };
      socket.onopen = async () => {
        wait = 500;
        const again = !state.online;
        await resume();
        set({ online: true });
        // Things may have happened while the connection was down.
        if (again) receive({ type: 'reconnected' });
        resolve();
      };
      socket.onclose = () => {
        set({ online: false });
        waiting.forEach((request) => request.reject(new Refused('There is no connection right now.')));
        waiting.clear();
        setTimeout(() => open().then(resolve), wait);
        wait = Math.min(wait * 2, 15_000);
      };
    });

  const resume = async () => {
    const token = localStorage.getItem('isgo-session');
    if (!token) return;
    try {
      set({ me: (await api.call('resume', { token })).me });
    } catch (error) {
      if (!/Sign in/.test(error.message)) return;
      api.remember(null);
      set({ me: null });
    }
  };

  const api = {
    begin: open,
    call: (action, args) =>
      new Promise((resolve, reject) => {
        if (socket.readyState !== WebSocket.OPEN) return reject(new Refused('There is no connection right now.'));
        waiting.set(++count, { resolve, reject });
        socket.send(JSON.stringify({ id: count, action, args }));
      }),
    remember: (token) => (token ? localStorage.setItem('isgo-session', token) : localStorage.removeItem('isgo-session')),
  };
  return api;
}

/** The demo. Tabs of the same browser share the data, so two tabs can be two people. */
function local() {
  const KEY = 'isgo-demo';
  const store = new MemoryStore();
  const tabs = new BroadcastChannel(KEY);
  let user = null;

  const deliver = ({ users, event }) => users.includes(user) && receive(event);
  tabs.onmessage = ({ data }) => deliver(data);
  const core = new Core(store, (users, event) => {
    tabs.postMessage({ users, event });
    queueMicrotask(() => deliver({ users, event }));
  });

  const read = () => {
    const saved = localStorage.getItem(KEY);
    if (saved) store.load(JSON.parse(saved));
  };
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify([...store.records.values()]));
    } catch {
      throw new Refused('The demo is full. Erase a picture or a board first.');
    }
  };
  const signInAs = (name) => {
    user = core.addUser(name);
    save();
    return { token: user, me: core.run(user, 'me') };
  };

  return {
    async begin() {
      read();
      if (!store.records.size) {
        fillDemo(core);
        save();
      }
      const last = sessionStorage.getItem(KEY);
      if (last) set({ me: signInAs(last).me });
    },
    async call(action, args) {
      if (action === 'show') return core.run(user, action, args);
      read();
      if (action === 'signIn') return signInAs(args.name);
      if (action === 'signOut') return (user = null);
      const result = core.run(user, action, args);
      save();
      return result;
    },
    remember: (name) => (name ? sessionStorage.setItem(KEY, name) : sessionStorage.removeItem(KEY)),
  };
}

export const useApp = () =>
  useSyncExternalStore(
    (watcher) => {
      watchers.add(watcher);
      return () => watchers.delete(watcher);
    },
    () => state,
  );

/** Calls the handler for everything that others do. */
export function useEvents(handler) {
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => {
    const listener = (event) => latest.current(event);
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, []);
}
