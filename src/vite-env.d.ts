/// <reference types="vite/client" />

interface Window {
  turnstile?: {
    render: (element: HTMLElement, options: {
      sitekey: string;
      action: string;
      appearance: 'interaction-only';
      theme: 'dark';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    }) => string;
    remove: (widgetId: string) => void;
  };
}

declare module 'world-atlas/countries-110m.json' {
  const value: unknown;
  export default value;
}
