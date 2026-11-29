export default function CamporaLogo({ size = 34, variant = "default" }) {
  const isLight = variant === "light";
  const bg = isLight ? "rgba(255, 255, 255, 0.16)" : "linear-gradient(135deg, #0F2744 0%, #1E40AF 100%)";
  const stroke = isLight ? "#FFFFFF" : "#FFFFFF";
  const accent = "#F59E0B";

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        background: bg,
        display: "grid",
        placeItems: "center",
        flexShrink: 0,
        boxShadow: isLight ? "inset 0 0 0 1px rgba(255,255,255,0.22)" : "0 4px 12px rgba(15, 39, 68, 0.24)",
      }}
      aria-hidden="true"
    >
      <svg
        width={Math.round(size * 0.64)}
        height={Math.round(size * 0.64)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Architectural Campus Shield / C-Arch */}
        <path
          d="M12 3L3 7.5L12 12L21 7.5L12 3Z"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6 10.5V16.5C6 18.2 8.7 20 12 20C15.3 20 18 18.2 18 16.5V10.5"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="19" cy="14" r="2.2" fill={accent} />
      </svg>
    </div>
  );
}
