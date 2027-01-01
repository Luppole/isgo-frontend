/**
 * Everything ISGO can do, without knowing where it runs. The server uses it with a
 * database, and the demo uses it inside the browser.
 *
 * A store keeps records by kind and id. Each record has a parent, such as the class
 * of a message, so related records can be listed.
 */

/** An error whose text is meant for the person using the app. */
export class Refused extends Error {}

export const LIMITS = { classes: 50, members: 100, pages: 20, marks: 5000, image: 700_000, messages: 200, quizzes: 50, questions: 20, options: 6 };

const SHAPES = ['pen', 'line', 'rect', 'ellipse', 'text', 'image'];
const newId = () => crypto.randomUUID();

function text(value, name, max, { optional = false } = {}) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (!clean && !optional) throw new Refused(`${name} is missing.`);
  if (clean.length > max) throw new Refused(`${name} can have up to ${max} characters.`);
  return clean;
}

function words(value, max = 8) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(',');
  const clean = list.map((word) => String(word).trim().toLowerCase().slice(0, 30)).filter(Boolean);
  return [...new Set(clean)].slice(0, max);
}

export function userName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(name))
    throw new Refused('A name has 2 to 24 letters, digits, dots, dashes or underscores.');
  return name;
}

const userId = (name) => userName(name).toLowerCase();
const pairId = (a, b) => [a, b].sort().join('|');

export class Core {
  /**
   * @param store where the records are
   * @param send called with a list of user ids and an event they should get
   */
  constructor(store, send = () => {}, now = Date.now) {
    this.store = store;
    this.send = send;
    this.now = now;
  }

  /** Makes sure a user exists and returns the id. */
  addUser(name) {
    const id = userId(name);
    if (!this.store.get('user', id))
      this.store.put('user', id, '', { id, name: userName(name), about: '', school: '', subjects: [], since: this.now() });
    return id;
  }

  /** Runs one action for a user. Only the actions below can be called from outside. */
  run(user, action, args = {}) {
    if (!Object.hasOwn(ACTIONS, action)) throw new Refused('This action does not exist.');
    if (!this.store.get('user', user)) throw new Refused('Sign in again.');
    return ACTIONS[action](this, user, args ?? {});
  }

  classOf(user, id) {
    const found = this.store.get('class', String(id));
    if (!found) throw new Refused('This class does not exist anymore.');
    if (!found.members.includes(user)) throw new Refused('Join the class first.');
    return found;
  }

  person(id) {
    const user = this.store.get('user', id);
    return { id, name: user?.name ?? id };
  }

  view(user, found) {
    const lessons = this.store.list('lesson', found.id).filter((l) => l.at + l.minutes * 60_000 > this.now());
    return {
      ...found,
      members: found.members.map((id) => this.person(id)),
      owner: this.person(found.owner),
      joined: found.members.includes(user),
      next: lessons.sort((a, b) => a.at - b.at)[0] ?? null,
    };
  }

  tell(found, event) {
    this.send(found.members, { class: found.id, ...event });
  }
}

const ACTIONS = {
  me: (core, user) => core.store.get('user', user),

  saveProfile(core, user, { about, school, subjects }) {
    const next = {
      ...core.store.get('user', user),
      about: text(about, 'The text about you', 500, { optional: true }),
      school: text(school, 'The school', 100, { optional: true }),
      subjects: words(subjects),
    };
    core.store.put('user', user, '', next);
    return next;
  },

  profile(core, user, { id }) {
    const found = core.store.get('user', String(id));
    if (!found) throw new Refused('Nobody here has this name.');
    const classes = core.store.list('class').filter((c) => c.members.includes(found.id));
    return {
      ...found,
      classes: classes.map(({ id, name, subject }) => ({ id, name, subject })),
      stats: {
        classes: classes.length,
        taught: classes.filter((c) => c.owner === found.id).length,
        ...core.store.counts(found.id),
      },
    };
  },

  findPeople(core, user, { query }) {
    const wanted = String(query ?? '').trim().toLowerCase();
    if (!wanted) return [];
    return core.store
      .list('user')
      .filter((u) => u.id !== user && (u.id.includes(wanted) || u.subjects.some((s) => s.includes(wanted))))
      .slice(0, 20)
      .map(({ id, name, subjects, school }) => ({ id, name, subjects, school }));
  },

  classes: (core, user) =>
    core.store
      .list('class')
      .sort((a, b) => b.since - a.since)
      .map((c) => core.view(user, c)),

  class: (core, user, { id }) => core.view(user, core.classOf(user, id)),

  createClass(core, user, { name, subject, about, tags }) {
    const own = core.store.list('class').filter((c) => c.owner === user).length;
    if (own >= LIMITS.classes) throw new Refused(`You can have up to ${LIMITS.classes} classes.`);
    const made = {
      id: newId(),
      name: text(name, 'The name', 80),
      subject: text(subject, 'The subject', 40),
      about: text(about, 'The description', 500, { optional: true }),
      tags: words(tags),
      owner: user,
      members: [user],
      pages: 1,
      since: core.now(),
    };
    core.store.put('class', made.id, '', made);
    return core.view(user, made);
  },

  joinClass(core, user, { id }) {
    const found = core.store.get('class', String(id));
    if (!found) throw new Refused('This class does not exist anymore.');
    if (!found.members.includes(user)) {
      if (found.members.length >= LIMITS.members) throw new Refused('This class is full.');
      found.members.push(user);
      core.store.put('class', found.id, '', found);
      core.tell(found, { type: 'class' });
    }
    return core.view(user, found);
  },

  leaveClass(core, user, { id }) {
    const found = core.classOf(user, id);
    if (found.owner === user) throw new Refused('The class is yours. You can delete it instead.');
    core.tell(found, { type: 'class' });
    found.members = found.members.filter((m) => m !== user);
    core.store.put('class', found.id, '', found);
  },

  deleteClass(core, user, { id }) {
    const found = core.classOf(user, id);
    if (found.owner !== user) throw new Refused('Only the person who made the class can delete it.');
    for (const quiz of core.store.list('quiz', found.id)) dropQuiz(core, quiz.id);
    for (const kind of ['lesson', 'mark', 'message'])
      for (const record of core.store.list(kind, found.id)) core.store.remove(kind, record.id);
    core.store.remove('class', found.id);
    core.tell(found, { type: 'class' });
  },

  lessons(core, user, { id }) {
    const classes = id ? [core.classOf(user, id)] : core.store.list('class').filter((c) => c.members.includes(user));
    return classes
      .flatMap((c) => core.store.list('lesson', c.id).map((l) => ({ ...l, className: c.name })))
      .filter((l) => l.at + l.minutes * 60_000 > core.now())
      .sort((a, b) => a.at - b.at);
  },

  addLesson(core, user, { id, title, at, minutes }) {
    const found = core.classOf(user, id);
    if (!Number.isFinite(at) || at < core.now() - 60_000) throw new Refused('Choose a time that is still ahead.');
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) throw new Refused('A lesson takes 5 to 480 minutes.');
    const lesson = { id: newId(), class: found.id, title: text(title, 'The topic', 100), at, minutes, by: user };
    core.store.put('lesson', lesson.id, found.id, lesson);
    core.tell(found, { type: 'lessons' });
    return lesson;
  },

  removeLesson(core, user, { id }) {
    const lesson = core.store.get('lesson', String(id));
    if (!lesson) return;
    const found = core.classOf(user, lesson.class);
    if (lesson.by !== user && found.owner !== user) throw new Refused('Only its teacher can cancel a lesson.');
    core.store.remove('lesson', lesson.id);
    core.tell(found, { type: 'lessons' });
  },

  quizzes: (core, user, { id }) =>
    core.store
      .list('quiz', core.classOf(user, id).id)
      .reverse()
      .map((quiz) => showQuiz(core, user, quiz)),

  addQuiz(core, user, { id, title, questions }) {
    const found = core.classOf(user, id);
    if (core.store.list('quiz', found.id).length >= LIMITS.quizzes)
      throw new Refused(`A class can have up to ${LIMITS.quizzes} quizzes. Delete an old one first.`);
    const quiz = {
      id: newId(),
      class: found.id,
      title: text(title, 'The title', 100),
      questions: checkQuestions(questions),
      by: user,
      at: core.now(),
    };
    core.store.put('quiz', quiz.id, found.id, quiz);
    core.tell(found, { type: 'quizzes' });
    return showQuiz(core, user, quiz);
  },

  /** Answers a whole quiz at once. Only the first try counts, because the right answers are shown after it. */
  answerQuiz(core, user, { id, choices }) {
    const quiz = core.store.get('quiz', String(id));
    if (!quiz) throw new Refused('This quiz does not exist anymore.');
    const found = core.classOf(user, quiz.class);
    if (quiz.by === user) throw new Refused('You made this quiz, so you know the answers.');
    const own = `${quiz.id}|${user}`;
    if (core.store.get('answer', own)) throw new Refused('You already answered this quiz.');
    const fits = (choice, i) => Number.isInteger(choice) && choice >= 0 && choice < quiz.questions[i].options.length;
    if (!Array.isArray(choices) || choices.length !== quiz.questions.length || !choices.every(fits))
      throw new Refused('Choose an answer for every question.');
    const score = choices.filter((choice, i) => choice === quiz.questions[i].right).length;
    core.store.put('answer', own, quiz.id, { by: user, choices, score, at: core.now() });
    core.tell(found, { type: 'quizzes' });
    return showQuiz(core, user, quiz);
  },

  removeQuiz(core, user, { id }) {
    const quiz = core.store.get('quiz', String(id));
    if (!quiz) return;
    const found = core.classOf(user, quiz.class);
    if (quiz.by !== user && found.owner !== user) throw new Refused('Only the person who made a quiz can delete it.');
    dropQuiz(core, quiz.id);
    core.tell(found, { type: 'quizzes' });
  },

  messages: (core, user, { id }) => latest(core, core.classOf(user, id).id),

  say(core, user, { id, body }) {
    const found = core.classOf(user, id);
    const message = post(core, user, found.id, body);
    core.tell(found, { type: 'message', message });
    return message;
  },

  chats(core, user) {
    return core.store
      .list('chat')
      .filter((c) => c.people.includes(user))
      .sort((a, b) => b.at - a.at)
      .map((c) => ({ with: core.person(c.people.find((p) => p !== user)), last: c.last, at: c.at }));
  },

  chat: (core, user, { to }) => ({ with: core.person(other(core, user, to)), messages: latest(core, pairId(user, String(to))) }),

  write(core, user, { to, body }) {
    const friend = other(core, user, to);
    const id = pairId(user, friend);
    const message = post(core, user, id, body);
    core.store.put('chat', id, '', { id, people: [user, friend], last: message.body.slice(0, 80), at: message.at });
    core.send([user, friend], { type: 'direct', from: core.person(user), to: friend, message });
    return message;
  },

  board(core, user, { id }) {
    const found = core.classOf(user, id);
    return { pages: found.pages, marks: core.store.list('mark', found.id) };
  },

  draw(core, user, { id, mark }) {
    const found = core.classOf(user, id);
    if (core.store.list('mark', found.id).length >= LIMITS.marks) throw new Refused('The board is full. Erase something first.');
    const made = { ...checkMark(mark, found.pages), by: user };
    // Undoing an erase brings a mark back with its old id, but never over somebody else's.
    if (core.store.get('mark', made.id)) throw new Refused('This is already on the board.');
    core.store.put('mark', made.id, found.id, made);
    core.tell(found, { type: 'mark', mark: made });
    return made;
  },

  erase(core, user, { id, marks }) {
    const found = core.classOf(user, id);
    const own = new Set(core.store.list('mark', found.id).map((m) => m.id));
    const gone = (Array.isArray(marks) ? marks : []).filter((m) => own.has(m));
    for (const mark of gone) core.store.remove('mark', mark);
    if (gone.length) core.tell(found, { type: 'erased', marks: gone });
  },

  addPage(core, user, { id }) {
    const found = core.classOf(user, id);
    if (found.pages >= LIMITS.pages) throw new Refused(`A board has up to ${LIMITS.pages} pages.`);
    found.pages += 1;
    core.store.put('class', found.id, '', found);
    core.tell(found, { type: 'pages', pages: found.pages });
    return found.pages;
  },

  /** A mark while it is being drawn, or the place of a pointer. It isn't saved. */
  show(core, user, { id, page, mark, x, y }) {
    const found = core.classOf(user, id);
    const event = { type: 'show', from: core.person(user), page: Number(page) || 1 };
    if (mark) event.mark = { ...checkMark(mark, found.pages), by: user };
    else Object.assign(event, { x: Number(x) || 0, y: Number(y) || 0 });
    core.tell(found, event);
  },
};

function other(core, user, to) {
  const id = String(to ?? '');
  if (id === user) throw new Refused('You can’t write to yourself.');
  if (!core.store.get('user', id)) throw new Refused('Nobody here has this name.');
  return id;
}

function post(core, user, room, body) {
  const message = { id: newId(), from: core.person(user), body: text(body, 'The message', 2000), at: core.now() };
  core.store.put('message', message.id, room, message);
  return message;
}

const latest = (core, room) => core.store.list('message', room).slice(-LIMITS.messages);

function checkQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) throw new Refused('A quiz needs a question.');
  if (questions.length > LIMITS.questions) throw new Refused(`A quiz has up to ${LIMITS.questions} questions.`);
  return questions.map((question, i) => {
    const name = `Question ${i + 1}`;
    const options = Array.isArray(question?.options) ? question.options : [];
    if (options.length < 2 || options.length > LIMITS.options) throw new Refused(`${name} needs 2 to ${LIMITS.options} answers.`);
    const clean = options.map((option, n) => text(option, `Answer ${n + 1} of question ${i + 1}`, 200));
    if (new Set(clean).size < clean.length) throw new Refused(`${name} has the same answer twice.`);
    if (!Number.isInteger(question.right) || !(question.right in clean)) throw new Refused(`Mark the right answer of question ${i + 1}.`);
    return { text: text(question.text, name, 300), options: clean, right: question.right };
  });
}

/** What one person may see of a quiz. The right answers stay on the server until that person has answered. */
function showQuiz(core, user, quiz) {
  const answers = core.store.list('answer', quiz.id);
  const mine = quiz.by === user;
  const own = answers.find((a) => a.by === user) ?? null;
  const shown = { ...quiz, by: core.person(quiz.by), mine, answered: answers.length, own };
  if (!mine && !own) return { ...shown, questions: quiz.questions.map(({ text, options }) => ({ text, options })) };
  shown.questions = quiz.questions.map((question, i) => ({
    ...question,
    votes: question.options.map((_, option) => answers.filter((a) => a.choices[i] === option).length),
  }));
  // Everybody sees how the class did, but only the author sees who got which score.
  if (mine) shown.scores = answers.map((a) => ({ ...core.person(a.by), score: a.score })).sort((a, b) => b.score - a.score);
  return shown;
}

function dropQuiz(core, id) {
  for (const answer of core.store.list('answer', id)) core.store.remove('answer', `${id}|${answer.by}`);
  core.store.remove('quiz', id);
}

function checkMark(mark, pages) {
  const number = (value) => {
    if (!Number.isFinite(value) || Math.abs(value) > 20_000) throw new Refused('This can’t be drawn.');
    return Math.round(value * 10) / 10;
  };
  if (!mark || !SHAPES.includes(mark.shape) || typeof mark.id !== 'string' || mark.id.length > 40)
    throw new Refused('This can’t be drawn.');
  if (!Number.isInteger(mark.page) || mark.page < 1 || mark.page > pages) throw new Refused('This page does not exist.');
  const clean = { id: mark.id, page: mark.page, shape: mark.shape };
  if (mark.shape === 'pen') {
    if (!Array.isArray(mark.points) || mark.points.length < 2 || mark.points.length > 8000) throw new Refused('This can’t be drawn.');
    clean.points = mark.points.map(number);
  } else {
    for (const key of ['x', 'y', 'w', 'h']) clean[key] = number(mark[key] ?? 0);
  }
  if (mark.shape === 'image') {
    if (typeof mark.src !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(mark.src) || mark.src.length > LIMITS.image)
      throw new Refused('This picture can’t be used.');
    clean.src = mark.src;
    return clean;
  }
  if (mark.shape === 'text') clean.text = text(mark.text, 'The text', 500);
  if (!/^#[0-9a-f]{6}$/i.test(mark.color)) throw new Refused('This can’t be drawn.');
  clean.color = mark.color;
  clean.size = Math.min(80, Math.max(1, number(mark.size)));
  return clean;
}
