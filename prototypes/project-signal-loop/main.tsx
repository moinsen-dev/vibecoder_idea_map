import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import './prototype.css';
import { GuidedMatchVariant } from './variants/GuidedMatchVariant';
import { OrbitVariant } from './variants/OrbitVariant';
import { SignalDeskVariant } from './variants/SignalDeskVariant';

const variants = [
  { name: 'Orbit', slug: 'orbit', Component: OrbitVariant },
  { name: 'Signal Desk', slug: 'signal-desk', Component: SignalDeskVariant },
  { name: 'Guided Match', slug: 'guided-match', Component: GuidedMatchVariant },
];

function initialVariant(): number {
  const requested = new URLSearchParams(window.location.search).get('v') ?? '1';
  const named = variants.findIndex((variant) => variant.slug === requested.toLowerCase());
  if (named >= 0) return named;
  const value = Number.parseInt(requested, 10) - 1;
  return Number.isInteger(value) && value >= 0 && value < variants.length ? value : 0;
}

function isSessionMode(): boolean {
  return new URLSearchParams(window.location.search).get('mode') === 'session';
}

function PrototypeHarness() {
  const [current, setCurrent] = useState(initialVariant);
  const [replay, setReplay] = useState(0);
  const sessionMode = isSessionMode();
  const pickerRef = useRef<HTMLElement>(null);
  const highlightRef = useRef<HTMLSpanElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ActiveVariant = variants[current].Component;

  const moveHighlight = useCallback(() => {
    const item = itemRefs.current[current];
    const highlight = highlightRef.current;
    if (!item || !highlight) return;
    highlight.style.width = item.offsetWidth + 'px';
    highlight.style.transform = 'translateX(' + item.offsetLeft + 'px)';
  }, [current]);

  const setActive = useCallback((index: number) => {
    if (index < 0 || index >= variants.length) return;
    setCurrent(index);
    setReplay((value) => value + 1);
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(index + 1));
    window.history.replaceState(null, '', url);
  }, []);

  useLayoutEffect(() => {
    moveHighlight();
  }, [moveHighlight]);

  useEffect(() => {
    let secondFrame = 0;
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => pickerRef.current?.setAttribute('data-ready', ''));
    });
    window.addEventListener('resize', moveHighlight);
    return () => {
      window.cancelAnimationFrame(firstFrame);
      window.cancelAnimationFrame(secondFrame);
      window.removeEventListener('resize', moveHighlight);
    };
  }, [moveHighlight]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const number = Number.parseInt(event.key, 10);
      if (event.key === 'r' || event.key === 'R') setReplay((value) => value + 1);
      else if (!sessionMode && number >= 1 && number <= variants.length) setActive(number - 1);
      else if (!sessionMode && event.key === 'ArrowRight') setActive((current + 1) % variants.length);
      else if (!sessionMode && event.key === 'ArrowLeft') setActive((current - 1 + variants.length) % variants.length);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [current, sessionMode, setActive]);

  return (
    <>
      <div id="stage"><ActiveVariant key={current + '-' + replay} /></div>
      {sessionMode ? (
        <aside className="proto-session-boundary" aria-label="Research prototype boundary">
          Local research prototype · no responses are stored
        </aside>
      ) : (
        <nav ref={pickerRef} className="proto-picker" aria-label="Prototype variants">
          <span ref={highlightRef} className="proto-picker-highlight" aria-hidden="true"></span>
          {variants.map((variant, index) => (
            <button
              ref={(element) => { itemRefs.current[index] = element; }}
              className="proto-picker-item"
              data-active={current === index ? '' : undefined}
              aria-current={current === index ? 'true' : undefined}
              type="button"
              key={variant.name}
              onClick={() => setActive(index)}
            >
              {variant.name}
            </button>
          ))}
          <span className="proto-picker-divider" aria-hidden="true"></span>
          <button className="proto-picker-item proto-picker-replay" type="button" aria-label="Replay animation (R)" onClick={() => setReplay((value) => value + 1)}>↻</button>
        </nav>
      )}
    </>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode><PrototypeHarness /></React.StrictMode>,
);
