import { Link, useNavigate } from 'react-router-dom';
import { call } from '../api.js';
import { clock, near } from '../time.js';

export function ClassCard({ item }) {
  const navigate = useNavigate();
  const join = async () => {
    await call('joinClass', { id: item.id });
    navigate(`/class/${item.id}`);
  };

  return (
    <li className="class">
      <div>
        <h3 dir="auto">{item.name}</h3>
        <p className="facts">
          {item.subject}, by <Link to={`/people/${item.owner.id}`}>{item.owner.name}</Link>, {item.members.length}{' '}
          {item.members.length === 1 ? 'member' : 'members'}
        </p>
        {item.about && <p dir="auto">{item.about}</p>}
        {item.next && (
          <p>
            Next lesson: {near(item.next.at)} at {clock(item.next.at)}, {item.next.title}
          </p>
        )}
        {item.tags.length > 0 && <p className="tags">{item.tags.map((tag) => `#${tag}`).join(' ')}</p>}
      </div>
      {item.joined ? (
        <Link className="button" to={`/class/${item.id}`}>
          Open
        </Link>
      ) : (
        <button onClick={join}>Join</button>
      )}
    </li>
  );
}
