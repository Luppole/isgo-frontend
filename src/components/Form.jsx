import { useState } from 'react';

/** A form that shows what went wrong and can't be sent twice. */
export function Form({ button, onSend, children, className = '' }) {
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const send = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setProblem('');
    try {
      await onSend(Object.fromEntries(new FormData(form)), form);
    } catch (error) {
      setProblem(error.message);
    }
    setBusy(false);
  };

  return (
    <form className={`form ${className}`} onSubmit={send}>
      {children}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {button}
      </button>
    </form>
  );
}

export function Field({ label, hint, big, ...input }) {
  return (
    <label className="field">
      <span>{label}</span>
      {big ? <textarea rows={3} {...input} /> : <input {...input} />}
      {hint && <small>{hint}</small>}
    </label>
  );
}
