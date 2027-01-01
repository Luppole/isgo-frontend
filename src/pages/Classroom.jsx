import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { call, useApp, useEvents } from '../api.js';
import { Board } from '../components/Board.jsx';
import { Dialog } from '../components/Dialog.jsx';
import { Field, Form } from '../components/Form.jsx';
import { Lessons } from '../components/Lessons.jsx';
import { Messages } from '../components/Messages.jsx';
import { Quizzes } from '../components/Quizzes.jsx';
import { useLoad } from '../useLoad.js';

export function Classroom() {
  const { id } = useParams();
  const { me } = useApp();
  const navigate = useNavigate();
  const room = useLoad('class', { id }, ['class']);
  const lessons = useLoad('lessons', { id }, ['lessons']);
  const quizzes = useLoad('quizzes', { id }, ['quizzes']);
  const messages = useLoad('messages', { id });
  const [tab, setTab] = useState('Chat');
  const [dialog, setDialog] = useState('');

  useEvents((event) => {
    if (event.class === id && event.type === 'message') messages.load();
  });

  if (room.problem)
    return (
      <main>
        <p className="problem" role="alert">
          {room.problem}
        </p>
        <Link to="/classes">See all classes</Link>
      </main>
    );
  if (!room.value) return <main />;
  const item = room.value;
  const mine = item.owner.id === me.id;
  const unanswered = quizzes.value?.some((quiz) => !quiz.mine && !quiz.own);

  const end = async () => {
    await call(mine ? 'deleteClass' : 'leaveClass', { id });
    navigate('/classes');
  };

  return (
    <main className="classroom">
      <div className="room">
        <h1 dir="auto">{item.name}</h1>
        <Board key={id} id={id} />
      </div>
      <aside>
        <div className="tabs" role="group" aria-label="Class">
          {['Chat', 'Lessons', 'Quizzes', 'Members'].map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
              {name === 'Quizzes' && unanswered && <span className="dot" role="img" aria-label="Not answered yet" />}
            </button>
          ))}
        </div>
        {tab === 'Chat' && (
          <Messages messages={messages.value ?? []} me={me.id} label="Class chat" onSend={(body) => call('say', { id, body })} />
        )}
        {tab === 'Lessons' && (
          <div className="panel">
            <Lessons
              lessons={lessons.value ?? []}
              canCancel={(lesson) => mine || lesson.by === me.id}
              onCancel={(lesson) => call('removeLesson', { id: lesson.id })}
            />
            {lessons.value?.length === 0 && <p>No lessons are planned.</p>}
            <button onClick={() => setDialog('lesson')}>Plan a lesson</button>
          </div>
        )}
        {tab === 'Quizzes' && <Quizzes key={id} id={id} quizzes={quizzes.value ?? []} owner={mine} />}
        {tab === 'Members' && (
          <div className="panel">
            <ul>
              {item.members.map((member) => (
                <li key={member.id}>
                  <Link to={`/people/${member.id}`}>{member.name}</Link> {member.id === item.owner.id && <small>made the class</small>}
                </li>
              ))}
            </ul>
            <button className="danger" onClick={() => setDialog('end')}>
              {mine ? 'Delete class' : 'Leave class'}
            </button>
          </div>
        )}
      </aside>
      {dialog === 'lesson' && (
        <Dialog title="Plan a lesson" onClose={() => setDialog('')}>
          <Form
            button="Plan lesson"
            onSend={async ({ title, at, minutes }) => {
              await call('addLesson', { id, title, at: new Date(at).getTime(), minutes: Number(minutes) });
              setDialog('');
            }}
          >
            <Field label="Topic" name="title" required maxLength={100} autoFocus />
            <Field label="When" name="at" type="datetime-local" required defaultValue={nextHour()} />
            <Field label="Minutes" name="minutes" type="number" min={5} max={480} required defaultValue={60} />
          </Form>
        </Dialog>
      )}
      {dialog === 'end' && (
        <Dialog title={mine ? `Delete ${item.name}?` : `Leave ${item.name}?`} onClose={() => setDialog('')}>
          <p>
            {mine
              ? 'The board, the chat, the lessons and the quizzes are deleted for everyone. This can’t be undone.'
              : 'You can join again whenever you like.'}
          </p>
          <div className="buttons">
            <button onClick={() => setDialog('')}>Stay</button>
            <button className="danger" onClick={end}>
              {mine ? 'Delete class' : 'Leave class'}
            </button>
          </div>
        </Dialog>
      )}
    </main>
  );
}

function nextHour() {
  const at = new Date(Date.now() + 3_600_000);
  at.setMinutes(0, 0, 0);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
