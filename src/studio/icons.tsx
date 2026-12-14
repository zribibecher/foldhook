import type { JSX } from 'preact';

type P = JSX.SVGAttributes<SVGSVGElement> & { size?: number };

const base = (size = 16): JSX.SVGAttributes<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.8,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': 'true'
});

const make = (d: string | string[]) => ({ size, ...rest }: P) => (
  <svg {...base(size)} {...rest}>
    {(Array.isArray(d) ? d : [d]).map((p) => <path d={p} />)}
  </svg>
);

export const IconPlus = make(['M12 5v14', 'M5 12h14']);
export const IconSearch = make(['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'm20 20-4-4']);
export const IconCopy = make(['M9 9h10v10H9z', 'M5 15V5h10']);
export const IconCommand = make('M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z');
export const IconSparkles = make(['M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z', 'M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z']);
export const IconWand = make(['M15 4V2M15 10V8M11 6h2M17 6h2', 'M3 21 14 10', 'M13 9l2 2']);
export const IconList = make(['M9 6h11M9 12h11M9 18h11', 'M4 6h.01M4 12h.01M4 18h.01']);
export const IconListOrdered = make(['M10 6h10M10 12h10M10 18h10', 'M4 6h1v4', 'M4 10h2', 'M6 18H4c0-1 2-2 2-3s-1-1.5-2-1']);
export const IconEraser = make(['m7 21-4-4 10-10 7 7-7 7z', 'M22 21H7', 'm5 11 9 9']);
export const IconFile = make(['M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z', 'M14 3v5h5']);
export const IconBook = make(['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5']);
export const IconTrash = make(['M3 6h18', 'M8 6V4h8v2', 'M6 6l1 14h10l1-14']);
export const IconPin = make(['M12 17v5', 'M9 3h6l-1 6 3 3H7l3-3z']);
export const IconPhone = make(['M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z', 'M11 18h2']);
export const IconMonitor = make(['M3 4h18v12H3z', 'M8 20h8M12 16v4']);
export const IconEar = make(['M6 8.5a6 6 0 1 1 12 0c0 3-2 4.5-3 5.5s-1 2.5-1 3a3 3 0 0 1-6 0', 'M9.5 8.5a2.5 2.5 0 0 1 5 0c0 1.5-1.5 2-1.5 3']);
export const IconGauge = make(['M12 14l4-4', 'M3.3 19a10 10 0 1 1 17.4 0']);
export const IconSettings = make(['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z']);
export const IconX = make(['M18 6 6 18', 'M6 6l12 12']);
export const IconCheck = make('M20 6 9 17l-5-5');
export const IconChevron = make('m9 6 6 6-6 6');
export const IconPen = make(['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z']);
export const IconAlert = make(['M12 9v4', 'M12 17h.01', 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z']);
export const IconDownload = make(['M12 3v12', 'm7 10 5 5 5-5', 'M5 21h14']);
export const IconUpload = make(['M12 21V9', 'm7 14 5-5 5 5', 'M5 3h14']);
export const IconGithub = make('M9 19c-5 1.5-5-2.5-7-3m14 6v-3.9a3.4 3.4 0 0 0-.9-2.6c3.1-.4 6.4-1.5 6.4-6.9A5.4 5.4 0 0 0 20 4.8 5 5 0 0 0 19.9 1S18.7.6 16 2.5a13.4 13.4 0 0 0-7 0C6.3.6 5.1 1 5.1 1A5 5 0 0 0 5 4.8a5.4 5.4 0 0 0-1.5 3.7c0 5.4 3.3 6.5 6.4 6.9a3.4 3.4 0 0 0-.9 2.6V22');
