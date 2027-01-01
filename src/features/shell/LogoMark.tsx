// Símbolo de Control Money: tres barras ascendentes sobre un cuadrado negro
export default function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Control Money" className="block shrink-0">
      <rect width="32" height="32" rx="9" fill="#0B0B0C" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" fill="none" stroke="white" strokeOpacity="0.08" />
      <g fill="#C8F169">
        <rect x="8" y="17" width="4" height="7" rx="2" opacity="0.5" />
        <rect x="14" y="12.5" width="4" height="11.5" rx="2" opacity="0.78" />
        <rect x="20" y="8" width="4" height="16" rx="2" />
      </g>
    </svg>
  );
}
