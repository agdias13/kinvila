import type { ReactNode } from "react";

function Icon({ children, size = 22, filled = false }: { children: ReactNode; size?: number; filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

type P = { size?: number };

export const TodoIcon = (p: P) => (
  <Icon {...p}>
    <path d="M9 11l3 3 8-8" />
    <path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
  </Icon>
);
export const PeopleIcon = (p: P) => (
  <Icon {...p}>
    <circle cx="9" cy="8" r="3.5" />
    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
    <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4" />
    <path d="M18.5 14.5A6.5 6.5 0 0 1 21.5 20" />
  </Icon>
);
export const BellIcon = (p: P) => (
  <Icon {...p}>
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path d="M13.7 21a2 2 0 0 1-3.4 0" />
  </Icon>
);
export const RepeatIcon = (p: P) => (
  <Icon {...p}>
    <path d="M17 2l4 4-4 4" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <path d="M7 22l-4-4 4-4" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </Icon>
);
export const BookIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </Icon>
);
export const GiftIcon = (p: P) => (
  <Icon {...p}>
    <path d="M20 12v9H4v-9" />
    <path d="M2 7h20v5H2z" />
    <path d="M12 21V7" />
    <path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
    <path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
  </Icon>
);
export const CloseIcon = (p: P) => (
  <Icon {...p}>
    <path d="M6 6l12 12" />
    <path d="M18 6L6 18" />
  </Icon>
);
export const PlusIcon = (p: P) => (
  <Icon {...p}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Icon>
);
export const CheckIcon = (p: P) => (
  <Icon {...p}>
    <path d="M5 12l5 5 9-10" />
  </Icon>
);
export const TrashIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M6 6l1 14h10l1-14" />
  </Icon>
);
export const PencilIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4 20l4-1 11-11-3-3L5 16z" />
    <path d="M14 7l3 3" />
  </Icon>
);
/** Energy: what a done thing gives, and what fills a person's bar. */
export const EnergyIcon = ({ size = 16 }: P) => (
  <Icon size={size} filled>
    <path d="M13.5 2 4.5 13.5h6L9.5 22l10-12.5h-6.5z" />
  </Icon>
);
export const StarIcon = ({ size = 16, filled = true }: P & { filled?: boolean }) => (
  <Icon size={size} filled={filled}>
    <path d="M12 2l3 6.5 7 .9-5.2 4.8 1.4 7L12 17.8 5.8 21.2l1.4-7L2 9.4l7-.9z" />
  </Icon>
);
export const CalendarIcon = (p: P) => (
  <Icon {...p}>
    <path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M16 2v4" />
    <path d="M8 2v4" />
    <path d="M3 10h18" />
  </Icon>
);
export const SettingsIcon = (p: P) => (
  <Icon {...p}>
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </Icon>
);

const CLOUD = "M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.1 3.5 3.5 0 0 0 7 18z";
const SMALL_CLOUD = "M7 15h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 8.1 3.5 3.5 0 0 0 7 15z";

/** One small picture per kind of weather; `night` swaps the sun for a moon. */
export function WeatherIcon({ condition, night = false, size = 18 }: { condition: string; night?: boolean; size?: number }) {
  const sun = (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  );
  const moon = <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />;
  switch (condition) {
    case "clear":
      return <Icon size={size}>{night ? moon : sun}</Icon>;
    case "partly-cloudy":
      return (
        <Icon size={size}>
          {night ? <path d="M19 6.5A4.5 4.5 0 0 1 14 2.6 4.5 4.5 0 1 0 19 6.5z" /> : <path d="M17 3v1.5M21.5 8H20M20.2 4.8l-1 1M13.8 4.8l.7.7M14.5 9a3 3 0 1 1 5.2 1.6" />}
          <path d="M5 20h9a3.5 3.5 0 0 0 .5-6.96A5 5 0 0 0 4.9 14 3 3 0 0 0 5 20z" />
        </Icon>
      );
    case "fog":
      return (
        <Icon size={size}>
          <path d="M4 8h16M3 12h14M6 16h15M4 20h12" />
        </Icon>
      );
    case "drizzle":
      return (
        <Icon size={size}>
          <path d={SMALL_CLOUD} />
          <path d="M9 19v1M13 18.5v1M17 19v1" />
        </Icon>
      );
    case "rain":
      return (
        <Icon size={size}>
          <path d={SMALL_CLOUD} />
          <path d="M8.5 18l-1 3.5M12.5 18l-1 3.5M16.5 18l-1 3.5" />
        </Icon>
      );
    case "snow":
      return (
        <Icon size={size}>
          <path d={SMALL_CLOUD} />
          <path d="M8 19h.01M12 21h.01M16 19h.01M12 18h.01" />
        </Icon>
      );
    case "thunderstorm":
      return (
        <Icon size={size}>
          <path d={SMALL_CLOUD} />
          <path d="M13 16l-3 3.5h3.5L11 23" />
        </Icon>
      );
    default:
      return (
        <Icon size={size}>
          <path d={CLOUD} />
        </Icon>
      );
  }
}
