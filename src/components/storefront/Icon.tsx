const paths = {
  home: (
    <>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9v12h14V9" />
      <path d="M10 21v-6h4v6" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>
  ),
  profile: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-2a8 8 0 0 1 16 0v2" />
    </>
  ),
  heart: (
    <path d="M20.5 4.5a5 5 0 0 0-7.1 0L12 5.9l-1.4-1.4a5 5 0 0 0-7.1 7.1L12 20l8.5-8.4a5 5 0 0 0 0-7.1Z" />
  ),
  cart: (
    <>
      <path d="M2 3h3l3 13h11l3-10H6M8 16l-1 3h12" />
      <circle cx="9" cy="21" r="1" />
      <circle cx="18" cy="21" r="1" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
  bag: <path d="M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3" />,
  check: <path d="m5 12 4 4L19 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  gift: (
    <path d="M3 8h18v5H3zM5 13v8h14v-8M12 8v13m0-13H8a2.5 2.5 0 1 1 2.2-3.7L12 8Zm0 0h4a2.5 2.5 0 1 0-2.2-3.7L12 8Z" />
  ),
  leaf: <path d="M5 20c4-5 5-7 11-11M6 16C1 8 10 4 21 3c0 11-5 18-13 15" />,
  pin: (
    <>
      <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
      <circle cx="12" cy="10" r="2" />
    </>
  ),
  shield: (
    <path d="m12 22 3-2a11 11 0 0 0 5-9V6l-8-4-8 4v5a11 11 0 0 0 5 9l3 2Zm-3-10 2 2 4-4" />
  ),
  trash: <path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7" />,
  truck: (
    <>
      <path d="M7 17H3V5h12v12H9m6-9h3l3 4v5h-2m-4 0h1" />
      <circle cx="8" cy="17" r="2" />
      <circle cx="18" cy="17" r="2" />
    </>
  ),
}

export type IconName = keyof typeof paths

export function Icon({
  name,
  className,
}: {
  name: IconName
  className?: string
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  )
}
