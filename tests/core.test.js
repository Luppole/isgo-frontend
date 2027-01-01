import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { Database } from '../server/database.js';
import { Core, Refused } from '../shared/core.js';
import { MemoryStore } from '../shared/memory.js';

const HOUR = 3_600_000;
const pen = (id = 'a', more = {}) => ({ id, page: 1, shape: 'pen', points: [0, 0, 10.04, 20], color: '#112233', size: 4, ...more });

// The browser demo and the server have to behave the same.
for (const [name, makeStore] of [['memory', () => new MemoryStore()], ['database', () => new Database(':memory:')]]) {
  describe(`with the ${name}`, () => {
    let core, sent, clock, lesson;
    const as = (user) => (action, args) => core.run(user, action, args);
    const refuses = (run, text) => assert.throws(run, (error) => error instanceof Refused && text.test(error.message));
    const dana = as('dana'), omer = as('omer');

    beforeEach(() => {
      sent = [];
      clock = 1_000_000;
      core = new Core(makeStore(), (users, event) => sent.push({ users, event }), () => clock);
      for (const user of ['Dana', 'Omer', 'Noa']) core.addUser(user);
      lesson = { title: 'Vectors', at: clock + HOUR, minutes: 60 };
    });

    it('makes, finds and joins a class', () => {
      const made = dana('createClass', { name: ' Algebra ', subject: 'Math', tags: 'Exam, exam, ,Linear' });
      assert.deepEqual([made.name, made.tags, made.joined], ['Algebra', ['exam', 'linear'], true]);
      refuses(() => omer('board', { id: made.id }), /Join the class/);
      assert.equal(omer('classes')[0].joined, false);
      omer('joinClass', { id: made.id });
      omer('joinClass', { id: made.id });
      assert.deepEqual(dana('class', { id: made.id }).members.map((m) => m.name), ['Dana', 'Omer']);
      refuses(() => dana('leaveClass', { id: made.id }), /yours/);
      refuses(() => omer('deleteClass', { id: made.id }), /Only the person/);
      omer('leaveClass', { id: made.id });
      dana('deleteClass', { id: made.id });
      assert.equal(dana('classes').length, 0);
    });

    it('refuses empty and endless text', () => {
      refuses(() => dana('createClass', { name: '  ', subject: 'Math' }), /missing/);
      refuses(() => dana('createClass', { name: 'x'.repeat(81), subject: 'Math' }), /80/);
      refuses(() => dana('constructor'), /does not exist/);
      refuses(() => core.addUser('a b'), /letters/);
      assert.equal(core.addUser('נועה'), 'נועה');
    });

    it('plans lessons and forgets them when they end', () => {
      const { id } = dana('createClass', { name: 'Algebra', subject: 'Math' });
      omer('joinClass', { id });
      const made = dana('addLesson', { id, ...lesson });
      assert.equal(omer('lessons')[0].className, 'Algebra');
      assert.equal(omer('class', { id }).next.title, 'Vectors');
      refuses(() => omer('removeLesson', { id: made.id }), /teacher/);
      refuses(() => dana('addLesson', { id, ...lesson, at: clock - HOUR }), /ahead/);
      clock += 1.5 * HOUR;
      assert.equal(omer('lessons').length, 1);
      clock += HOUR;
      assert.equal(omer('lessons').length, 0);
      assert.equal(core.run('noa', 'lessons').length, 0);
    });

    it('sends class messages to the members only', () => {
      const { id } = dana('createClass', { name: 'Algebra', subject: 'Math' });
      omer('joinClass', { id });
      sent = [];
      omer('say', { id, body: 'Hi' });
      assert.deepEqual(sent[0].users, ['dana', 'omer']);
      assert.equal(sent[0].event.message.from.name, 'Omer');
      assert.equal(dana('messages', { id })[0].body, 'Hi');
      refuses(() => core.run('noa', 'messages', { id }), /Join/);
    });

    it('keeps direct messages between two people', () => {
      dana('write', { to: 'omer', body: 'First' });
      omer('write', { to: 'dana', body: 'Second' });
      assert.deepEqual(dana('chat', { to: 'omer' }).messages.map((m) => m.body), ['First', 'Second']);
      assert.deepEqual(omer('chats').map((c) => [c.with.name, c.last]), [['Dana', 'Second']]);
      assert.equal(core.run('noa', 'chats').length, 0);
      refuses(() => dana('write', { to: 'dana', body: 'x' }), /yourself/);
      refuses(() => dana('write', { to: 'nobody', body: 'x' }), /Nobody/);
    });

    it('draws, erases and brings back', () => {
      const { id } = dana('createClass', { name: 'Algebra', subject: 'Math' });
      const mark = dana('draw', { id, mark: pen() });
      assert.deepEqual(mark.points, [0, 0, 10, 20]);
      refuses(() => dana('draw', { id, mark: pen() }), /already/);
      refuses(() => dana('draw', { id, mark: pen('b', { page: 2 }) }), /page/);
      dana('addPage', { id });
      dana('draw', { id, mark: pen('b', { page: 2 }) });
      dana('erase', { id, marks: ['a', 'zzz'] });
      assert.deepEqual(sent.at(-1).event.marks, ['a']);
      dana('draw', { id, mark: pen() });
      assert.deepEqual(dana('board', { id }).marks.map((m) => m.id), ['b', 'a']);
      dana('show', { id, page: 1, mark: pen('c') });
      assert.equal(dana('board', { id }).marks.length, 2);
    });

    it('refuses marks that could harm the page', () => {
      const { id } = dana('createClass', { name: 'Algebra', subject: 'Math' });
      const image = { id: 'i', page: 1, shape: 'image', x: 0, y: 0, w: 10, h: 10 };
      refuses(() => dana('draw', { id, mark: { ...image, src: 'https://example.com/track.png' } }), /picture/);
      refuses(() => dana('draw', { id, mark: { ...image, src: 'data:image/svg+xml;base64,AAAA' } }), /picture/);
      refuses(() => dana('draw', { id, mark: pen('a', { color: 'red;' }) }), /drawn/);
      refuses(() => dana('draw', { id, mark: pen('a', { points: [0, Infinity] }) }), /drawn/);
      const clean = dana('draw', { id, mark: { ...image, src: 'data:image/png;base64,AAAA', onload: 'x' } });
      assert.equal(clean.onload, undefined);
    });

    it('cannot erase the board of another class', () => {
      const a = dana('createClass', { name: 'A', subject: 'Math' });
      const b = omer('createClass', { name: 'B', subject: 'Math' });
      dana('draw', { id: a.id, mark: pen() });
      omer('erase', { id: b.id, marks: ['a'] });
      assert.equal(dana('board', { id: a.id }).marks.length, 1);
    });

    it('shows a profile with what somebody did', () => {
      dana('saveProfile', { about: 'Hello', school: 'Technion', subjects: 'Math, Physics' });
      const { id } = dana('createClass', { name: 'Algebra', subject: 'Math' });
      dana('say', { id, body: 'Hi' });
      dana('draw', { id, mark: pen() });
      const profile = omer('profile', { id: 'dana' });
      assert.deepEqual(profile.stats, { classes: 1, taught: 1, messages: 1, marks: 1 });
      assert.deepEqual(omer('findPeople', { query: 'phys' }).map((p) => p.name), ['Dana']);
      assert.deepEqual(dana('findPeople', { query: 'dana' }), []);
    });
  });
}
