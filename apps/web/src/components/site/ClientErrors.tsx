'use client';
/** Sends the site's own uncaught browser errors to the relay, once per page load. */
import { useEffect } from 'react';
import { installClientErrorListeners } from '../../lib/client-errors';

export function ClientErrors(): null {
  useEffect(() => installClientErrorListeners(), []);
  return null;
}
