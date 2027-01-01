import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';

let server, address;

before(async () => {
  server = createApp({ file: ':memory:', dist: '/nowhere' });
  await new Promise((resolve) => server.listen(0, resolve));
  address = `localhost:${server.address().port}`;
});
after(() => {
  server.close();
  server.closeAllConnections();
});

async function connect(options) {
  const socket = new WebSocket(`ws://${address}/live`, options);
  const waiting = new Map();
  const events = [];
  let count = 0;
  socket.on('message', (data) => {
    const { id, result, error, event } = JSON.parse(data);
    if (event) return events.push(event);
    const { resolve, reject } = waiting.get(id);
    return error ? reject(new Error(error)) : resolve(result);
  });
  await new Promise((resolve, reject) => socket.on('open', resolve).on('error', reject));
  const call = (action, args) =>
    new Promise((resolve, reject) => {
      waiting.set(++count, { resolve, reject });
      socket.send(JSON.stringify({ id: count, action, args }));
    });
  return { socket, events, call };
}

describe('server', () => {
  it('says that it is there', async () => {
    assert.deepEqual(await (await fetch(`http://${address}/health`)).json(), { isgo: true });
    assert.equal((await fetch(`http://${address}/../package.json`)).status, 404);
  });

  it('signs up, signs in and keeps the session', async () => {
    const dana = await connect();
    await assert.rejects(dana.call('classes'), /Sign in/);
    await assert.rejects(dana.call('signUp', { name: 'Dana', password: 'short' }), /8 characters/);
    const { token, me } = await dana.call('signUp', { name: 'Dana', password: 'correct horse' });
    assert.equal(me.name, 'Dana');
    const other = await connect();
    await assert.rejects(other.call('signUp', { name: 'DANA', password: 'correct horse' }), /taken/);
    await assert.rejects(other.call('signIn', { name: 'dana', password: 'wrong' }), /wrong/);
    await assert.rejects(other.call('resume', { token: 'made up' }), /Sign in/);
    assert.equal((await other.call('resume', { token })).me.name, 'Dana');
    await other.call('signOut');
    await assert.rejects(other.call('resume', { token }), /Sign in/);
    dana.socket.close();
    other.socket.close();
  });

  it('brings the work of one person to another', async () => {
    const [a, b] = [await connect(), await connect()];
    await a.call('signUp', { name: 'Omer', password: 'correct horse' });
    await b.call('signUp', { name: 'Noa', password: 'correct horse' });
    const { id } = await a.call('createClass', { name: 'Physics', subject: 'Physics' });
    await b.call('joinClass', { id });
    await a.call('draw', { id, mark: { id: 'm', page: 1, shape: 'text', text: 'F = ma', x: 5, y: 5, color: '#000000', size: 30 } });
    await b.call('say', { id, body: 'Got it' });
    await a.call('me');
    assert.equal(b.events.find((e) => e.type === 'mark').mark.text, 'F = ma');
    assert.equal(a.events.find((e) => e.type === 'message').message.body, 'Got it');
    a.socket.close();
    b.socket.close();
  });

  it('survives nonsense and refuses other websites', async () => {
    const { socket, call } = await connect();
    await assert.rejects(call('toString'), /Sign in/);
    socket.send('{{{');
    await new Promise((resolve) => socket.on('close', resolve));
    await assert.rejects(connect({ origin: 'https://evil.example' }), /401/);
  });
});
