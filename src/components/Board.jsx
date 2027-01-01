import { ChevronLeft, ChevronRight, Circle, Download, Eraser, Grid3x3, ImagePlus, Minus, Pencil, Plus, Redo2, Square, Type, Undo2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { call, useApp, useEvents } from '../api.js';
import { Mark } from './Mark.jsx';

const WIDTH = 1600, HEIGHT = 1000;
const COLORS = [['Ink', '#1b1f3b'], ['Blue', '#24319c'], ['Red', '#c8324b'], ['Green', '#1d7f54'], ['Orange', '#d9730d']];
const SIZES = [['Thin', 4], ['Medium', 9], ['Thick', 20]];
const TOOLS = [
  ['pen', 'Pen', Pencil, 'p'],
  ['line', 'Line', Minus, 'l'],
  ['rect', 'Rectangle', Square, 'r'],
  ['ellipse', 'Circle', Circle, 'c'],
  ['text', 'Text', Type, 't'],
  ['erase', 'Eraser', Eraser, 'e'],
];

export function Board({ id }) {
  const { me } = useApp();
  const [marks, setMarks] = useState([]);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [tool, setTool] = useState('pen');
  const [color, setColor] = useState(COLORS[0][1]);
  const [size, setSize] = useState(SIZES[0][1]);
  const [grid, setGrid] = useState(false);
  const [draft, setDraft] = useState(null);
  const [writing, setWriting] = useState(null);
  const [others, setOthers] = useState({});
  const [problem, setProblem] = useState('');
  const [history, setHistory] = useState({ done: [], undone: [] });
  const svg = useRef(null);
  const file = useRef(null);
  const drag = useRef(null);
  const shown = useRef(0);
  const later = useRef(0);

  const load = useCallback(async () => {
    const board = await call('board', { id });
    setMarks(board.marks);
    setPages(board.pages);
  }, [id]);
  useEffect(() => {
    load().catch((error) => setProblem(error.message));
  }, [load]);

  useEvents((event) => {
    if (event.type === 'reconnected') load().catch((error) => setProblem(error.message));
    if (event.class !== id) return;
    if (event.type === 'mark') {
      setMarks((old) => (old.some((m) => m.id === event.mark.id) ? old : [...old, event.mark]));
      setOthers((old) => without(old, event.mark.by));
    }
    if (event.type === 'erased') setMarks((old) => old.filter((m) => !event.marks.includes(m.id)));
    if (event.type === 'pages') setPages(event.pages);
    if (event.type === 'show' && event.from.id !== me.id)
      setOthers((old) => ({ ...old, [event.from.id]: { ...event, at: Date.now() } }));
  });

  // A pointer that stopped moving disappears.
  const someone = Object.keys(others).length > 0;
  useEffect(() => {
    if (!someone) return;
    const timer = setInterval(
      () => setOthers((old) => Object.fromEntries(Object.entries(old).filter(([, o]) => Date.now() - o.at < 4000))),
      1000,
    );
    return () => clearInterval(timer);
  }, [someone]);

  /** Shows the change at once, and takes it back when the server refuses. */
  const add = async (list) => {
    setMarks((old) => [...old, ...list.filter((m) => !old.some((o) => o.id === m.id))]);
    try {
      for (const mark of list) await call('draw', { id, mark });
      setProblem('');
    } catch (error) {
      setProblem(error.message);
      await load().catch(() => {});
    }
  };
  const erase = async (list) => {
    const ids = list.map((m) => m.id);
    setMarks((old) => old.filter((m) => !ids.includes(m.id)));
    await call('erase', { id, marks: ids }).catch((error) => setProblem(error.message));
  };
  const remember = (step) => setHistory((old) => ({ done: [...old.done.slice(-99), step], undone: [] }));

  const undo = () => {
    const step = history.done.at(-1);
    if (!step) return;
    setHistory({ done: history.done.slice(0, -1), undone: [...history.undone, step] });
    if (step.added) erase(step.added);
    else add(step.erased);
  };
  const redo = () => {
    const step = history.undone.at(-1);
    if (!step) return;
    setHistory({ done: [...history.done, step], undone: history.undone.slice(0, -1) });
    if (step.added) add(step.added);
    else erase(step.erased);
  };
  const draw = (mark) => {
    remember({ added: [mark] });
    add([mark]);
  };

  const keys = useRef(null);
  useEffect(() => {
    keys.current = (event) => {
      if (event.target.closest('input, textarea, dialog, select')) return;
      const command = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (command && (key === 'y' || (key === 'z' && event.shiftKey))) redo();
      else if (command && key === 'z') undo();
      else {
        const found = !command && !event.altKey && TOOLS.find((t) => t[3] === key);
        if (found) setTool(found[0]);
        return;
      }
      event.preventDefault();
    };
  });
  useEffect(() => {
    const listener = (event) => keys.current(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const place = (event) => {
    const box = svg.current.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * WIDTH, ((event.clientY - box.top) / box.height) * HEIGHT];
  };
  /** Tells the others, not too often, and always about the last place. A long line is a lot to send, so it goes less often. */
  const show = (args) => {
    clearTimeout(later.current);
    const wait = shown.current + 60 + (args.mark?.points?.length ?? 0) / 10 - Date.now();
    later.current = setTimeout(() => {
      shown.current = Date.now();
      call('show', { id, page, ...args }).catch(() => {});
    }, Math.max(0, wait));
  };
  // The elements under the pointer, a little around it, so thin lines are easy to hit.
  const eraseAt = (event) => {
    const found = new Set();
    for (const [dx, dy] of [[0, 0], [7, 0], [-7, 0], [0, 7], [0, -7]]) {
      const mark = document.elementFromPoint(event.clientX + dx, event.clientY + dy)?.closest('[data-mark]')?.dataset.mark;
      if (mark) found.add(mark);
    }
    const hit = marks.filter((m) => found.has(m.id) && !drag.current.erased.some((e) => e.id === m.id));
    if (!hit.length) return;
    drag.current.erased.push(...hit);
    erase(hit);
  };

  const down = (event) => {
    if (event.button !== 0 || drag.current) return;
    const [x, y] = place(event);
    if (tool === 'text') {
      event.preventDefault();
      setWriting({ x, y });
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointer: event.pointerId, erased: [] };
    if (tool === 'erase') return eraseAt(event);
    const mark = { id: crypto.randomUUID(), page, color, size };
    drag.current.mark = tool === 'pen' ? { ...mark, shape: 'pen', points: [x, y, x + 0.1, y] } : { ...mark, shape: tool, x, y, w: 0, h: 0 };
    setDraft(drag.current.mark);
  };
  const move = (event) => {
    const [x, y] = place(event);
    if (!drag.current) return event.pointerType === 'mouse' && show({ x, y });
    if (drag.current.pointer !== event.pointerId) return;
    if (tool === 'erase') return eraseAt(event);
    const { mark } = drag.current;
    if (mark.shape === 'pen') {
      const points = [...mark.points];
      for (const e of event.nativeEvent.getCoalescedEvents?.() ?? [event]) points.push(...place(e));
      drag.current.mark = { ...mark, points: points.slice(0, 8000) };
    } else {
      let [w, h] = [x - mark.x, y - mark.y];
      // With Shift, a square, a circle, or a straight line.
      if (event.shiftKey && mark.shape === 'line') [w, h] = Math.abs(w) > Math.abs(h) ? [w, 0] : [0, h];
      else if (event.shiftKey) h = Math.sign(h || 1) * Math.abs(w);
      drag.current.mark = { ...mark, w, h };
    }
    setDraft(drag.current.mark);
    show({ mark: drag.current.mark });
  };
  const up = (event) => {
    if (drag.current?.pointer !== event.pointerId) return;
    const { mark, erased } = drag.current;
    drag.current = null;
    clearTimeout(later.current);
    setDraft(null);
    if (erased.length) remember({ erased });
    if (mark && (mark.shape === 'pen' || Math.abs(mark.w) + Math.abs(mark.h) > 4)) draw(mark);
  };

  const write = (text) => {
    setWriting(null);
    if (text.trim()) draw({ id: crypto.randomUUID(), page, shape: 'text', text: text.trim(), x: writing.x, y: writing.y, w: 0, h: 0, color, size: 28 + size });
  };

  const addImage = async (chosen) => {
    file.current.value = '';
    if (!chosen) return;
    try {
      const { src, width, height } = await shrink(chosen);
      const scale = Math.min(1, 900 / width, 700 / height);
      const [w, h] = [width * scale, height * scale];
      draw({ id: crypto.randomUUID(), page, shape: 'image', src, x: (WIDTH - w) / 2, y: (HEIGHT - h) / 2, w, h });
    } catch {
      setProblem('This picture can’t be opened.');
    }
  };

  const download = async () => {
    const copy = svg.current.cloneNode(true);
    copy.querySelectorAll('.others').forEach((node) => node.remove());
    copy.setAttribute('width', WIDTH);
    copy.setAttribute('height', HEIGHT);
    copy.setAttribute('font-family', 'sans-serif');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
    const image = Object.assign(new Image(), { src: url });
    await image.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: WIDTH, height: HEIGHT });
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.drawImage(image, 0, 0);
    URL.revokeObjectURL(url);
    Object.assign(document.createElement('a'), { href: canvas.toDataURL('image/png'), download: `board-${page}.png` }).click();
  };

  const nextPage = async () => {
    try {
      if (page === pages) setPages(await call('addPage', { id }));
      setPage(page + 1);
    } catch (error) {
      setProblem(error.message);
    }
  };

  return (
    <div className="board">
      <div className="tools" role="toolbar" aria-label="Drawing">
        <div>
          {TOOLS.map(([name, label, Icon, key]) => (
            <button key={name} className="icon" aria-label={label} title={`${label} (${key})`} aria-pressed={tool === name} onClick={() => setTool(name)}>
              <Icon />
            </button>
          ))}
          <button className="icon" aria-label="Picture" title="Picture" onClick={() => file.current.click()}>
            <ImagePlus />
          </button>
          <input ref={file} type="file" accept="image/*" hidden onChange={(e) => addImage(e.target.files[0])} />
        </div>
        <div>
          {COLORS.map(([name, value]) => (
            <button key={value} className="icon" aria-label={name} title={name} aria-pressed={color === value} onClick={() => setColor(value)}>
              <i style={{ background: value }} />
            </button>
          ))}
        </div>
        <div>
          {SIZES.map(([name, value]) => (
            <button key={value} className="icon" aria-label={name} title={name} aria-pressed={size === value} onClick={() => setSize(value)}>
              <i style={{ width: value, height: value, background: 'currentColor' }} />
            </button>
          ))}
        </div>
        <div>
          <button className="icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!history.done.length} onClick={undo}>
            <Undo2 />
          </button>
          <button className="icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!history.undone.length} onClick={redo}>
            <Redo2 />
          </button>
          <button className="icon" aria-label="Grid" title="Grid" aria-pressed={grid} onClick={() => setGrid(!grid)}>
            <Grid3x3 />
          </button>
          <button className="icon" aria-label="Save as picture" title="Save as picture" onClick={download}>
            <Download />
          </button>
        </div>
      </div>
      <div className="paper">
        <svg
          ref={svg}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className={tool}
          role="img"
          aria-label={`Whiteboard, page ${page}`}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <defs>
            <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
              <path d="M50 0H0V50" fill="none" stroke="#dfe2ef" strokeWidth="2" />
            </pattern>
          </defs>
          {grid && <rect width={WIDTH} height={HEIGHT} fill="url(#grid)" />}
          {marks
            .filter((m) => m.page === page)
            .map((m) => (
              <Mark key={m.id} mark={m} data-mark={m.id} />
            ))}
          {draft && <Mark mark={draft} />}
          <g className="others">
            {Object.values(others)
              .filter((o) => o.page === page)
              .map((o) =>
                o.mark ? (
                  <Mark key={o.from.id} mark={o.mark} />
                ) : (
                  <g key={o.from.id} transform={`translate(${o.x} ${o.y})`}>
                    <path d="M0 0L0 30L9 23L21 22Z" fill="#24319c" />
                    <text x="24" y="48" fontSize="24" fill="#24319c">
                      {o.from.name}
                    </text>
                  </g>
                ),
              )}
          </g>
        </svg>
        {writing && (
          <input
            className="writing"
            autoFocus
            aria-label="Text"
            maxLength={500}
            dir="auto"
            style={{ left: `${(writing.x / WIDTH) * 100}%`, top: `${(writing.y / HEIGHT) * 100}%`, color }}
            onBlur={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.target.blur();
              if (e.key === 'Escape') setWriting(null);
            }}
          />
        )}
      </div>
      <div className="pages">
        {problem && (
          <span className="problem" role="alert">
            {problem}
          </span>
        )}
        <button className="icon" aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)}>
          <ChevronLeft />
        </button>
        <span>
          Page {page} of {pages}
        </span>
        <button className="icon" aria-label={page === pages ? 'Add a page' : 'Next page'} title={page === pages ? 'Add a page' : 'Next page'} onClick={nextPage}>
          {page === pages ? <Plus /> : <ChevronRight />}
        </button>
      </div>
    </div>
  );
}

const without = (object, key) => Object.fromEntries(Object.entries(object).filter(([k]) => k !== key));

/** Makes a picture small enough to send: at most 1200 pixels, and smaller when it is still too big. */
async function shrink(file) {
  const picture = await createImageBitmap(file);
  for (let longest = 1200; ; longest *= 0.7) {
    const scale = Math.min(1, longest / Math.max(picture.width, picture.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(picture.width * scale));
    canvas.height = Math.max(1, Math.round(picture.height * scale));
    const context = canvas.getContext('2d');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(picture, 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/jpeg', 0.82);
    if (src.length < 600_000) return { src, width: canvas.width, height: canvas.height };
  }
}
