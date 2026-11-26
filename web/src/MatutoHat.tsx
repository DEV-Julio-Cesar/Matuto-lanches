export function MatutoHat({ size = 48 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size * 0.75}
      viewBox="0 0 96 72"
      fill="none"
      role="img"
      aria-label="Chapéu de couro nordestino"
    >
      <path
        d="M22 48C20 31 27 13 48 13S76 31 74 48"
        fill="#BA824B"
        stroke="#633B25"
        strokeWidth="2.5"
      />
      <path
        d="M29 40C28 27 35 20 48 20S68 27 67 40"
        stroke="#EBCD98"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      <path d="M22 40Q48 34 74 40L74 48Q48 43 22 48Z" fill="#75462D" />
      <path
        d="M8 28Q15 50 48 50Q81 50 88 28L89 42Q80 64 48 64Q16 64 7 42Z"
        fill="#A96C3C"
        stroke="#633B25"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M12 38Q22 58 48 58Q74 58 84 38"
        stroke="#EBCD98"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      <path d="M48 22L50 28L56 30L50 32L48 38L46 32L40 30L46 28Z" fill="#F4DBAA" />
      <circle cx="25" cy="48" r="2" fill="#EBCD98" />
      <circle cx="71" cy="48" r="2" fill="#EBCD98" />
    </svg>
  );
}
