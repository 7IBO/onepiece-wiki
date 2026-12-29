/**
 * The one switch for the images of the work (docs/IMAGES.md, ADR-150).
 * Off, the server sends no image and no address of one, and every page
 * goes back to its coloured tiles. `WORK_IMAGES` in the environment wins
 * over the default: `off` in Vercel and a redeploy take them all down
 * without a line of code.
 */
const DEFAULT = 'off';

export function workImagesShown(): boolean {
  return (process.env['WORK_IMAGES'] ?? DEFAULT) === 'on';
}
