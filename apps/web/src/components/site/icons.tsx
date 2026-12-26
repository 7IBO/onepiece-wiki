/** The few line icons the site draws: 16 px, 1.5 px stroke, current colour. */
import type { ReactElement } from 'react';

type IconProps = { readonly size?: number; };

function frame(size: number, path: ReactElement): ReactElement {
  return (
    <svg
      aria-hidden='true'
      width={size}
      height={size}
      viewBox='0 0 16 16'
      fill='none'
      stroke='currentColor'
      strokeWidth='1.5'
      strokeLinecap='round'
      strokeLinejoin='round'
    >
      {path}
    </svg>
  );
}

export function SearchIcon({ size = 16 }: IconProps): ReactElement {
  return frame(
    size,
    <path d='M7 12.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11ZM14.5 14.5l-3.6-3.6' />,
  );
}

export function MenuIcon({ size = 18 }: IconProps): ReactElement {
  return frame(size, <path d='M2 4.5h12M2 8h12M2 11.5h12' />);
}

export function CloseIcon({ size = 18 }: IconProps): ReactElement {
  return frame(size, <path d='M3.5 3.5l9 9M12.5 3.5l-9 9' />);
}

export function ChevronIcon({ size = 14 }: IconProps): ReactElement {
  return frame(size, <path d='M6 4l4 4-4 4' />);
}

export function ChevronDownIcon({ size = 14 }: IconProps): ReactElement {
  return frame(size, <path d='M4 6l4 4 4-4' />);
}

export function InfoIcon({ size = 14 }: IconProps): ReactElement {
  return frame(size, <path d='M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM8 7.5v4M8 5h.01' />);
}
