import { useEffect, useState } from 'react';

const PHRASES = ['Pensando', 'Conectando ideias', 'Montando a resposta', 'Quase lá'];

export function ThinkingIndicator() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, []);
  const phrase = PHRASES[Math.min(PHRASES.length - 1, Math.floor(seconds / 3))];

  return (
    <div className="loid-think" role="status" aria-label="Processando resposta">
      <div className="loid-think-head">
        <span aria-hidden="true" className="loid-think-orb">
          <i />
          <i />
          <b />
        </span>
        <span key={phrase} className="loid-think-text">{phrase}…</span>
        <span aria-hidden="true" className="loid-think-time">{seconds}s</span>
      </div>
      <div aria-hidden="true" className="loid-think-lines">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
