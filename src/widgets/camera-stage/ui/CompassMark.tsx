export function CompassMark() {
  return (
    <svg className="compass-mark" viewBox="0 0 240 240" aria-hidden="true">
      <circle cx="120" cy="120" r="91" className="compass-orbit" /><circle cx="120" cy="120" r="65" className="compass-inner" />
      <g className="compass-spokes">
        {Array.from({ length: 6 }, (_, index) => (
          <g key={index} transform={`rotate(${index * 60} 120 120)`}>
            <path d="M120 120V34m0 25-12-12m12 12 12-12m-12 34-19-17m19 17 19-17" />
            <path d="m120 24 5 9-5 9-5-9Z" className="compass-tip" />
          </g>
        ))}
      </g>
      <path d="m120 100 17 10v20l-17 10-17-10v-20Z" className="compass-core" /><circle cx="120" cy="120" r="4" className="compass-center" />
    </svg>
  );
}
