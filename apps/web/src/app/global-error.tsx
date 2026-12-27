'use client';
/** The layout itself failed: a bare page in both languages, with a way to try again. */
import { type ReactElement, useEffect } from 'react';
import { reportClientError } from '../lib/client-errors';
import './globals.css';

export default function GlobalError(
  { error, reset }: { readonly error: Error; readonly reset: () => void; },
): ReactElement {
  useEffect(() => reportClientError(error), [error]);
  return (
    <html lang='fr'>
      <body>
        <main className='main'>
          <h1 className='h1'>Cette page ne s’est pas chargée</h1>
          <p className='lead'>
            L’erreur a été signalée. Réessaie dans un instant. This page did not load; try again in
            a moment.
          </p>
          <div className='hero'>
            <div className='acts'>
              <button className='btn btn-1' type='button' onClick={reset}>Réessayer</button>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
