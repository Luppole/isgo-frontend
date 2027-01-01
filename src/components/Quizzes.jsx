import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { call } from '../api.js';
import { near } from '../time.js';
import { Dialog } from './Dialog.jsx';
import { Field, Form } from './Form.jsx';

const emptyQuestion = () => ({ key: crypto.randomUUID(), text: '', options: ['', ''], right: 0 });
const emptyQuiz = () => ({ title: '', questions: [emptyQuestion()] });
const count = (number, one, many) => `${number} ${number === 1 ? one : many}`;

export function Quizzes({ id, quizzes, owner }) {
  const [open, setOpen] = useState('');
  // The draft lives here, so closing the dialog by accident doesn't lose it.
  const [draft, setDraft] = useState(emptyQuiz);
  const quiz = quizzes.find((q) => q.id === open);
  const close = () => setOpen('');

  return (
    <div className="panel">
      <ul className="quizzes">
        {quizzes.map((item) => (
          <li key={item.id}>
            <div>
              <b dir="auto">{item.title}</b>
              <small>
                {item.mine ? 'You' : item.by.name}, {near(item.at)}. {count(item.questions.length, 'question', 'questions')}.
              </small>
              {item.own && (
                <small>
                  You got {item.own.score} of {item.questions.length}.
                </small>
              )}
              {item.mine && <small>{count(item.answered, 'person', 'people')} answered.</small>}
            </div>
            <button className={item.mine || item.own ? '' : 'primary'} aria-label={`${label(item)}: ${item.title}`} onClick={() => setOpen(item.id)}>
              {label(item)}
            </button>
          </li>
        ))}
      </ul>
      {quizzes.length === 0 && <p>No quizzes yet. Ask the class a few questions and see what to go over again.</p>}
      <button onClick={() => setOpen('new')}>Make a quiz</button>
      {open === 'new' && (
        <Dialog title="Make a quiz" onClose={close}>
          <Editor
            quiz={draft}
            onChange={setDraft}
            onSend={async () => {
              await call('addQuiz', { id, title: draft.title, questions: draft.questions.map(({ text, options, right }) => ({ text, options, right })) });
              setDraft(emptyQuiz());
              close();
            }}
          />
        </Dialog>
      )}
      {quiz && (
        <Dialog title={quiz.title} onClose={close}>
          {quiz.mine || quiz.own ? <Results quiz={quiz} /> : <Questions quiz={quiz} />}
          {(quiz.mine || owner) && <Remove quiz={quiz} onDone={close} />}
        </Dialog>
      )}
    </div>
  );
}

const label = (quiz) => (quiz.mine || quiz.own ? 'See results' : 'Answer');

function Questions({ quiz }) {
  return (
    <Form
      button="Send answers"
      onSend={(values) => call('answerQuiz', { id: quiz.id, choices: quiz.questions.map((_, i) => (values[i] === undefined ? null : Number(values[i]))) })}
    >
      {quiz.questions.map((question, i) => (
        <fieldset key={i} className="question">
          <legend dir="auto">{question.text}</legend>
          {question.options.map((option, n) => (
            <label key={n}>
              <input type="radio" name={i} value={n} required />
              <span dir="auto">{option}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <small>You can answer once. Then you see the right answers.</small>
    </Form>
  );
}

function Results({ quiz }) {
  return (
    <div className="results">
      {quiz.own && (
        <p>
          You got{' '}
          <b>
            {quiz.own.score} of {quiz.questions.length}
          </b>
          .
        </p>
      )}
      {quiz.answered === 0 && <p>Nobody has answered yet. The answers show up here as they come in.</p>}
      {quiz.questions.map((question, i) => (
        <section key={i} className="question">
          <h3 dir="auto">{question.text}</h3>
          <ul>
            {question.options.map((option, n) => {
              const right = n === question.right;
              const chosen = quiz.own?.choices[i] === n;
              return (
                <li key={n} className={right ? 'right' : ''}>
                  <i style={{ width: `${quiz.answered ? (question.votes[n] / quiz.answered) * 100 : 0}%` }} />
                  {right ? <Check role="img" aria-label="Right answer" /> : chosen ? <X role="img" aria-label="Wrong" /> : <span />}
                  <span dir="auto">{option}</span>
                  {chosen && <small>Your answer</small>}
                  <small aria-label={`${count(question.votes[n], 'person', 'people')} chose this`}>{question.votes[n]}</small>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {quiz.scores?.length > 0 && (
        <section className="question">
          <h3>Scores</h3>
          <ul className="scores">
            {quiz.scores.map((person) => (
              <li key={person.id}>
                <span>{person.name}</span>
                <span>
                  {person.score} of {quiz.questions.length}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Remove({ quiz, onDone }) {
  const [sure, setSure] = useState(false);
  const [problem, setProblem] = useState('');
  const remove = () => call('removeQuiz', { id: quiz.id }).then(onDone, (error) => setProblem(error.message));

  return (
    <div className="remove">
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {sure ? (
        <>
          <p>The answers are deleted too. This can’t be undone.</p>
          <div className="buttons">
            <button autoFocus onClick={() => setSure(false)}>
              Keep quiz
            </button>
            <button className="danger" onClick={remove}>
              Delete quiz
            </button>
          </div>
        </>
      ) : (
        <button className="danger" onClick={() => setSure(true)}>
          Delete quiz
        </button>
      )}
    </div>
  );
}

function Editor({ quiz, onChange, onSend }) {
  const edit = (key, change) => onChange({ ...quiz, questions: quiz.questions.map((q) => (q.key === key ? { ...q, ...change(q) } : q)) });

  return (
    <Form button="Share with the class" onSend={onSend}>
      <Field label="Title" required maxLength={100} autoFocus value={quiz.title} onChange={(e) => onChange({ ...quiz, title: e.target.value })} />
      {quiz.questions.map((question, i) => (
        <fieldset key={question.key} className="question edit">
          <legend>Question {i + 1}</legend>
          <div>
            <input
              aria-label={`Question ${i + 1}`}
              required
              maxLength={300}
              dir="auto"
              value={question.text}
              onChange={(e) => edit(question.key, () => ({ text: e.target.value }))}
            />
            {quiz.questions.length > 1 && (
              <button
                type="button"
                className="icon"
                aria-label={`Delete question ${i + 1}`}
                title="Delete the question"
                onClick={() => onChange({ ...quiz, questions: quiz.questions.filter((q) => q !== question) })}
              >
                <Trash2 />
              </button>
            )}
          </div>
          <small>Mark the right answer.</small>
          {question.options.map((option, n) => (
            <div key={n}>
              <input
                type="radio"
                name={`right-${question.key}`}
                aria-label={`Answer ${n + 1} is right`}
                checked={question.right === n}
                onChange={() => edit(question.key, () => ({ right: n }))}
              />
              <input
                aria-label={`Answer ${n + 1}`}
                required
                maxLength={200}
                dir="auto"
                value={option}
                onChange={(e) => edit(question.key, (q) => ({ options: q.options.map((o, k) => (k === n ? e.target.value : o)) }))}
              />
              {question.options.length > 2 && (
                <button
                  type="button"
                  className="icon"
                  aria-label={`Delete answer ${n + 1}`}
                  title="Delete the answer"
                  onClick={() =>
                    edit(question.key, (q) => ({
                      options: q.options.filter((_, k) => k !== n),
                      right: q.right === n ? 0 : q.right - (q.right > n ? 1 : 0),
                    }))
                  }
                >
                  <X />
                </button>
              )}
            </div>
          ))}
          {question.options.length < 6 && (
            <button type="button" onClick={() => edit(question.key, (q) => ({ options: [...q.options, ''] }))}>
              <Plus /> Add answer
            </button>
          )}
        </fieldset>
      ))}
      {quiz.questions.length < 20 && (
        <button type="button" onClick={() => onChange({ ...quiz, questions: [...quiz.questions, emptyQuestion()] })}>
          <Plus /> Add question
        </button>
      )}
    </Form>
  );
}
