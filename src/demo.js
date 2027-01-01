/** A class to look at in the demo, so it doesn't start with empty pages. */
export function fillDemo(core) {
  const noa = core.addUser('Noa');
  const omer = core.addUser('Omer');
  core.run(noa, 'saveProfile', { about: 'I explain things best with drawings.', school: 'Haifa', subjects: 'math, physics' });
  core.run(omer, 'saveProfile', { about: '', school: '', subjects: 'history, english' });

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(18, 0, 0, 0);

  const math = core.run(noa, 'createClass', {
    name: 'Calculus before the exam',
    subject: 'Math',
    about: 'We solve one old exam every week.',
    tags: 'exam, derivatives',
  });
  core.run(omer, 'joinClass', { id: math.id });
  core.run(noa, 'addLesson', { id: math.id, title: 'Derivatives and tangents', at: tomorrow.getTime(), minutes: 60 });
  core.run(noa, 'say', { id: math.id, body: 'I drew the tangent we talked about.' });
  core.run(omer, 'say', { id: math.id, body: 'So the slope at the top is zero?' });

  const draw = (mark) =>
    core.run(noa, 'draw', { id: math.id, mark: { id: crypto.randomUUID(), page: 1, size: 5, color: '#1b1f3b', ...mark } });
  draw({ shape: 'line', x: 260, y: 690, w: 1080, h: 0 });
  draw({ shape: 'line', x: 800, y: 860, w: 0, h: -680 });
  const curve = [];
  for (let x = -2.2; x <= 2.2; x += 0.1) curve.push(800 + x * 190, 330 + x * x * 90);
  draw({ shape: 'pen', points: curve, color: '#24319c', size: 8 });
  draw({ shape: 'line', x: 560, y: 330, w: 480, h: 0, color: '#c8324b' });
  draw({ shape: 'text', x: 1060, y: 300, text: 'slope = 0', size: 44, color: '#c8324b' });
  draw({ shape: 'text', x: 1130, y: 440, text: 'f(x) = 4 - x²', size: 44, color: '#24319c' });

  core.run(noa, 'addQuiz', {
    id: math.id,
    title: 'Derivatives, warm up',
    questions: [
      { text: 'What is the derivative of x²?', options: ['x', '2x', '2', 'x³'], right: 1 },
      { text: 'What is the slope at the top of the curve on the board?', options: ['4', '-1', '0'], right: 2 },
    ],
  });

  core.run(omer, 'createClass', {
    name: 'English conversation',
    subject: 'English',
    about: 'Half an hour of talking, no grammar tests.',
    tags: 'speaking',
  });
}
