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

    describe('a quiz', () => {
      const questions = [
        { text: '2 + 2', options: ['3', '4'], right: 1 },
        { text: 'The slope of x²', options: ['x', '2x', '2'], right: 1 },
      ];
      let id, quiz;
      beforeEach(() => {
        id = dana('createClass', { name: 'Algebra', subject: 'Math' }).id;
        omer('joinClass', { id });
        quiz = dana('addQuiz', { id, title: 'Warm up', questions });
      });

      it('hides the right answers until somebody has answered', () => {
        const before = omer('quizzes', { id })[0];
        assert.deepEqual(before.questions, questions.map(({ text, options }) => ({ text, options })));
        assert.equal(before.scores, undefined);
        const after = omer('answerQuiz', { id: quiz.id, choices: [1, 0] });
        assert.equal(after.own.score, 1);
        assert.equal(after.questions[1].right, 1);
        assert.deepEqual(after.questions[1].votes, [1, 0, 0]);
        assert.equal(after.scores, undefined);
      });

      it('shows the scores to the author', () => {
        omer('answerQuiz', { id: quiz.id, choices: [1, 1] });
        assert.deepEqual(dana('quizzes', { id })[0].scores, [{ id: 'omer', name: 'Omer', score: 2 }]);
      });

      it('takes one complete answer from each member', () => {
        for (const choices of [undefined, [1], [1, 3], [1, -1], [1, '1'], [1, 1, 1]])
          refuses(() => omer('answerQuiz', { id: quiz.id, choices }), /every question/);
        omer('answerQuiz', { id: quiz.id, choices: [0, 0] });
        refuses(() => omer('answerQuiz', { id: quiz.id, choices: [1, 1] }), /already/);
        refuses(() => dana('answerQuiz', { id: quiz.id, choices: [1, 1] }), /You made/);
        refuses(() => core.run('noa', 'answerQuiz', { id: quiz.id, choices: [1, 1] }), /Join/);
        refuses(() => core.run('noa', 'quizzes', { id }), /Join/);
      });

      it('refuses questions that nobody could answer', () => {
        const add = (question) => () => omer('addQuiz', { id, title: 'x', questions: [{ ...questions[0], ...question }] });
        refuses(add({ options: ['4'] }), /2 to 6/);
        refuses(add({ options: ['4', ' 4'] }), /twice/);
        refuses(add({ options: ['4', ' '] }), /Answer 2 of question 1 is missing/);
        refuses(add({ right: 2 }), /Mark the right/);
        refuses(add({ right: undefined }), /Mark the right/);
        refuses(add({ text: '' }), /missing/);
        refuses(() => omer('addQuiz', { id, title: 'x', questions: [] }), /needs a question/);
      });

      it('disappears with its answers', () => {
        omer('answerQuiz', { id: quiz.id, choices: [1, 1] });
        refuses(() => omer('removeQuiz', { id: quiz.id }), /Only the person/);
        dana('removeQuiz', { id: quiz.id });
        assert.equal(core.store.list('answer', quiz.id).length, 0);
        const next = omer('addQuiz', { id, title: 'Again', questions });
        dana('answerQuiz', { id: next.id, choices: [1, 1] });
        dana('deleteClass', { id });
        assert.equal(core.store.list('quiz', id).length + core.store.list('answer', next.id).length, 0);
      });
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
