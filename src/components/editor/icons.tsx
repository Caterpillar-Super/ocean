import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 16, children, ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const PlayIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" stroke="none" />
  </Svg>
);

export const PauseIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="6.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
    <rect x="13.5" y="4.5" width="4" height="15" rx="1" fill="currentColor" stroke="none" />
  </Svg>
);

export const SkipStartIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 5v14" />
    <path d="M18 5.5 9 12l9 6.5z" fill="currentColor" stroke="none" />
  </Svg>
);

export const SkipEndIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M18 5v14" />
    <path d="M6 5.5 15 12l-9 6.5z" fill="currentColor" stroke="none" />
  </Svg>
);

export const StepBackIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M15 6 8 12l7 6" />
    <path d="M8 6v12" />
  </Svg>
);

export const StepForwardIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m9 6 7 6-7 6" />
    <path d="M16 6v12" />
  </Svg>
);

export const ScissorsIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="6" cy="6" r="2.6" />
    <circle cx="6" cy="18" r="2.6" />
    <path d="M8.2 7.7 20 18.5M8.2 16.3 20 5.5" />
  </Svg>
);

export const TrashIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 7h16M9 7V5h6v2M6.5 7l1 12h9l1-12" />
    <path d="M10 11v5M14 11v5" />
  </Svg>
);

export const UndoIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 7 4 12l5 5" />
    <path d="M4 12h9a6 6 0 0 1 6 6v1" />
  </Svg>
);

export const RedoIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m15 7 5 5-5 5" />
    <path d="M20 12h-9a6 6 0 0 0-6 6v1" />
  </Svg>
);

export const UploadIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 16V4M7 9l5-5 5 5" />
    <path d="M4 16v3h16v-3" />
  </Svg>
);

export const PlusIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
);

export const DownloadIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 4v12M7 11l5 5 5-5" />
    <path d="M4 19h16" />
  </Svg>
);

export const VolumeIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="M16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
  </Svg>
);

export const MuteIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 9.5h3l5-4v13l-5-4H4z" />
    <path d="m16 9 5 6M21 9l-5 6" />
  </Svg>
);

export const SendIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 12 20 4l-4 16-5-6-7-2z" />
    <path d="m11 14 9-10" />
  </Svg>
);

export const FilmIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9h18M3 15h18M8 4v16M16 4v16" />
  </Svg>
);

export const SplitIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3v18" />
    <rect x="4" y="7" width="5" height="10" rx="1" />
    <rect x="15" y="7" width="5" height="10" rx="1" />
  </Svg>
);

export const ZoomInIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4M8.5 11h5M11 8.5v5" />
  </Svg>
);

export const ZoomOutIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4M8.5 11h5" />
  </Svg>
);

export const HelpIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M9.5 9.2a2.6 2.6 0 1 1 3.7 2.4c-.8.4-1.2.9-1.2 1.7v.3" />
    <circle cx="12" cy="17" r="0.6" fill="currentColor" stroke="none" />
  </Svg>
);

export const ChevronLeftIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m14 6-6 6 6 6" />
  </Svg>
);

export const SparkleIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3.5 13.6 9 19 10.6 13.6 12.2 12 17.7 10.4 12.2 5 10.6 10.4 9z" />
    <path d="M18.5 15.5 19.2 18l2.5.7-2.5.7-.7 2.5-.7-2.5-2.5-.7 2.5-.7z" />
  </Svg>
);

export const CloseIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m6 6 12 12M18 6 6 18" />
  </Svg>
);

export const CheckIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m5 12.5 4.5 4.5L19 6.5" />
  </Svg>
);

export const LayersIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="m12 3 9 5-9 5-9-5z" />
    <path d="m3 13 9 5 9-5" />
  </Svg>
);
