import React from 'react';
import { Svg, G, Path, Circle, Rect, Line } from 'react-native-svg';
import { colors } from '../styles/colors';

interface IconProps {
  name: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
  className?: string;
}

const shapes: Record<string, React.ReactElement> = {
  grid: (
    <>
      <Rect x="3" y="3" width="7" height="7" rx="1" />
      <Rect x="14" y="3" width="7" height="7" rx="1" />
      <Rect x="3" y="14" width="7" height="7" rx="1" />
      <Rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  clipboard: (
    <>
      <Rect x="5" y="4" width="14" height="17" rx="2" />
      <Path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3" />
    </>
  ),
  checkSquare: (
    <>
      <Rect x="4" y="4" width="16" height="16" rx="3" />
      <Path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  users: (
    <>
      <Path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <Circle cx="10" cy="7" r="3" />
      <Path d="M17 11a3 3 0 0 0 0-6M20 20v-1.5a3.5 3.5 0 0 0-2.4-3.3" />
    </>
  ),
  chart: (
    <>
      <Path d="M4 19V5M4 19h17" />
      <Path d="m7 15 3-4 3 2 5-7" />
      <Circle cx="18" cy="6" r="1" />
    </>
  ),
  bell: (
    <>
      <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
    </>
  ),
  search: (
    <>
      <Circle cx="10.8" cy="10.8" r="6.8" />
      <Path d="m16 16 5 5" />
    </>
  ),
  plus: (
    <>
      <Path d="M12 5v14M5 12h14" />
    </>
  ),
  arrowUpRight: (
    <>
      <Path d="M5 19 19 5M9 5h10v10" />
    </>
  ),
  clock: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="M12 7v5l3 2" />
    </>
  ),
  checkCircle: (
    <>
      <Circle cx="12" cy="12" r="9" />
      <Path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  warning: (
    <>
      <Path d="m12 3 9 17H3L12 3Z" />
      <Path d="M12 9v4M12 16h.01" />
    </>
  ),
  menu: (
    <>
      <Path d="M4 7h16M4 12h16M4 17h16" />
    </>
  ),
  close: (
    <>
      <Path d="m6 6 12 12M18 6 6 18" />
    </>
  ),
  chevronRight: <Path d="m9 18 6-6-6-6" />,
  chevronDown: <Path d="m6 9 6 6 6-6" />,
  filter: (
    <>
      <Path d="M4 5h16M7 12h10M10 19h4" />
    </>
  ),
  download: (
    <>
      <Path d="M12 3v12M7 10l5 5 5-5M5 21h14" />
    </>
  ),
  more: (
    <>
      <Circle cx="5" cy="12" r="1" />
      <Circle cx="12" cy="12" r="1" />
      <Circle cx="19" cy="12" r="1" />
    </>
  ),
  calendar: (
    <>
      <Rect x="3" y="4" width="18" height="17" rx="2" />
      <Path d="M16 2v4M8 2v4M3 9h18" />
    </>
  ),
  user: (
    <>
      <Circle cx="12" cy="8" r="3" />
      <Path d="M5 21a7 7 0 0 1 14 0" />
    </>
  ),
  logout: (
    <>
      <Path d="M10 17l5-5-5-5M15 12H3M21 19V5a2 2 0 0 0-2-2h-5" />
    </>
  ),
  paperclip: <Path d="m20.5 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.5 3.5 0 0 1 5 5l-8.6 8.6a2 2 0 0 1-2.8-2.8l7.6-7.6" />,
  message: (
    <>
      <Path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.8 8.8 0 0 1-3-.5L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z" />
      <Path d="M8 12h.01M12 12h.01M16 12h.01" />
    </>
  ),
  activity: <Path d="M3 12h4l2-7 4 14 2-7h6" />,
  shield: (
    <>
      <Path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" />
      <Path d="m9 12 2 2 4-4" />
    </>
  ),
  sparkles: (
    <>
      <Path d="m12 3 1.2 4.8L18 9l-4.8 1.2L12 15l-1.2-4.8L6 9l4.8-1.2L12 3ZM19 15l.6 2.4L22 18l-2.4.6L19 21l-.6-2.4L16 18l2.4-.6L19 15Z" />
    </>
  ),
  briefcase: (
    <>
      <Rect x="3" y="6" width="18" height="13" rx="2" />
      <Path d="M8 6V4h8v2M3 11h18M10 11v2h4v-2" />
    </>
  ),
  check: <Path d="m5 12 4 4L19 6" />,
  edit: (
    <>
      <Path d="m4 16-.8 4.8L8 20l11-11a2.8 2.8 0 0 0-4-4L4 16Z" />
      <Path d="m13.5 6.5 4 4" />
    </>
  ),
  mail: (
    <>
      <Rect x="3" y="5" width="18" height="14" rx="2" />
      <Path d="m3 7 9 6 9-6" />
    </>
  ),
  lock: (
    <>
      <Rect x="4" y="10" width="16" height="11" rx="2" />
      <Path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  trend: (
    <>
      <Path d="M4 17 9 12l3 3 7-8" />
      <Path d="M15 7h4v4" />
    </>
  ),
  upload: (
    <>
      <Path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
    </>
  ),
  list: (
    <>
      <Path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" />
    </>
  ),
  inbox: (
    <>
      <Path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" />
      <Path d="M4 10h16" />
      <Path d="M12 14v4" />
      <Path d="M10 16h4" />
    </>
  ),
  arrowRight: <Path d="M5 12h14M12 5l7 7-7 7" />,
  arrowLeft: <Path d="M19 12H5M12 5l-7 7 7 7" />,
  eye: (
    <>
      <Path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <Circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <Path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <Line x1="1" y1="1" x2="23" y2="23" />
    </>
  ),
  home: (
    <>
      <Path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <Path d="M9 22V12h6v10" />
    </>
  ),
  settings: (
    <>
      <Circle cx="12" cy="12" r="3" />
      <Path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  layoutDashboard: (
    <>
      <Rect x="3" y="3" width="7" height="7" rx="1" />
      <Rect x="14" y="3" width="7" height="7" rx="1" />
      <Rect x="3" y="14" width="7" height="7" rx="1" />
      <Rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  clipboardCheck: (
    <>
      <Rect x="5" y="4" width="14" height="17" rx="2" />
      <Path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3" />
      <Path d="m8 12 2.5 2.5L16 9" />
    </>
  ),
  users2: (
    <>
      <Path d="M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20" />
      <Circle cx="10" cy="7" r="3" />
      <Path d="M17 11a3 3 0 0 0 0-6M20 20v-1.5a3.5 3.5 0 0 0-2.4-3.3" />
    </>
  ),
  fileText: (
    <>
      <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <Path d="M14 2v6h6" />
      <Path d="M16 13H8" />
      <Path d="M16 17H8" />
      <Path d="M10 9H8" />
    </>
  ),
  bellRing: (
    <>
      <Path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      <Path d="M6 8a6 6 0 0 1 12 0" />
    </>
  ),
  shieldCheck: (
    <>
      <Path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" />
      <Path d="m9 12 2 2 4-4" />
    </>
  ),
  arrowDown: <Path d="m12 5 7 7-7 7" />,
  arrowUp: <Path d="m12 19-7-7 7-7" />,
  x: <Path d="M18 6 6 18M6 6l12 12" />,
  minus: <Path d="M5 12h14" />,
  plusCircle: (
    <>
      <Circle cx="12" cy="12" r="10" />
      <Path d="M12 8v8M8 12h8" />
    </>
  ),
  refreshCw: <Path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />,
  logOut: (
    <>
      <Path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <Path d="M16 17l5-5-5-5" />
      <Path d="M21 12H9" />
    </>
  ),
};

const commonProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function Icon({ name, size = 20, strokeWidth = 2, color, className }: IconProps) {
  const shape = shapes[name] || shapes.grid;
  // RN has no CSS currentColor, so an uncoloured icon would be invisible
  const strokeColor = color || colors.foreground;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      style={className ? {} : undefined}
    >
      {/* Shapes are fragments, which drop props; G passes stroke and fill: none down to every path. */}
      <G {...commonProps} strokeWidth={strokeWidth} stroke={strokeColor}>
        {shape}
      </G>
    </Svg>
  );
}

export default Icon;