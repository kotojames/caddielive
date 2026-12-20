import { getCountryFlag, getCountryName } from '../utils/golf';

function renderFlagSvg(code) {
  switch (code) {
    case 'UG':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="2.67" y="0" fill="#111111" />
          <rect width="24" height="2.67" y="2.67" fill="#FCDC04" />
          <rect width="24" height="2.67" y="5.33" fill="#D90000" />
          <rect width="24" height="2.67" y="8" fill="#111111" />
          <rect width="24" height="2.67" y="10.67" fill="#FCDC04" />
          <rect width="24" height="2.67" y="13.33" fill="#D90000" />
          <circle cx="12" cy="8" r="2.7" fill="#FFFFFF" />
          <circle cx="12" cy="8" r="1.2" fill="#374151" />
        </svg>
      );
    case 'KE':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="4.8" y="0" fill="#111111" />
          <rect width="24" height="0.8" y="4.8" fill="#FFFFFF" />
          <rect width="24" height="4.8" y="5.6" fill="#BB0000" />
          <rect width="24" height="0.8" y="10.4" fill="#FFFFFF" />
          <rect width="24" height="4.8" y="11.2" fill="#006600" />
          <ellipse cx="12" cy="8" rx="1.6" ry="3.2" fill="#BB0000" stroke="#FFFFFF" strokeWidth="0.6" />
        </svg>
      );
    case 'TZ':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <polygon points="0,0 24,0 0,16" fill="#1EB53A" />
          <polygon points="24,0 24,16 0,16" fill="#00A3DD" />
          <polygon points="0,13.2 19.8,0 24,0 24,2.8 4.2,16 0,16" fill="#FCD116" />
          <polygon points="0,14.2 21.3,0 24,0 24,1.8 2.7,16 0,16" fill="#111111" />
        </svg>
      );
    case 'RW':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="8" y="0" fill="#00A1DE" />
          <rect width="24" height="4" y="8" fill="#FAD201" />
          <rect width="24" height="4" y="12" fill="#20603D" />
          <circle cx="19" cy="4" r="1.6" fill="#E5BE01" />
        </svg>
      );
    case 'BI':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="16" fill="#1EB53A" />
          <polygon points="0,0 24,0 12,8" fill="#CE1126" />
          <polygon points="0,16 24,16 12,8" fill="#CE1126" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="2.4" />
          <circle cx="12" cy="8" r="3.4" fill="#FFFFFF" />
          <circle cx="12" cy="6.6" r="0.7" fill="#CE1126" />
          <circle cx="10.8" cy="8.9" r="0.7" fill="#CE1126" />
          <circle cx="13.2" cy="8.9" r="0.7" fill="#CE1126" />
        </svg>
      );
    case 'NG':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="8" height="16" x="0" fill="#008751" />
          <rect width="8" height="16" x="8" fill="#FFFFFF" />
          <rect width="8" height="16" x="16" fill="#008751" />
        </svg>
      );
    case 'GH':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="5.33" y="0" fill="#CE1126" />
          <rect width="24" height="5.33" y="5.33" fill="#FCD116" />
          <rect width="24" height="5.34" y="10.66" fill="#006B3F" />
          <polygon points="12,5.8 12.6,7.4 14.3,7.4 12.9,8.4 13.4,10 12,9 10.6,10 11.1,8.4 9.7,7.4 11.4,7.4" fill="#111111" />
        </svg>
      );
    case 'ZA':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="8" y="0" fill="#E03C31" />
          <rect width="24" height="8" y="8" fill="#001489" />
          <path d="M0,0 L10,8 L0,16 Z" fill="#FFB81C" />
          <path d="M0,1.6 L8,8 L0,14.4 Z" fill="#111111" />
          <path d="M0,0 L11,8 L24,8 M0,16 L11,8" stroke="#FFFFFF" strokeWidth="4.4" fill="none" />
          <path d="M0,0 L11,8 L24,8 M0,16 L11,8" stroke="#007749" strokeWidth="2.8" fill="none" />
        </svg>
      );
    case 'ZW':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="2.3" y="0" fill="#006400" />
          <rect width="24" height="2.3" y="2.3" fill="#FFD200" />
          <rect width="24" height="2.3" y="4.6" fill="#D40000" />
          <rect width="24" height="2.3" y="6.9" fill="#111111" />
          <rect width="24" height="2.3" y="9.2" fill="#D40000" />
          <rect width="24" height="2.3" y="11.5" fill="#FFD200" />
          <rect width="24" height="2.2" y="13.8" fill="#006400" />
          <polygon points="0,0 10,8 0,16" fill="#FFFFFF" stroke="#111111" strokeWidth="0.6" />
          <circle cx="3.6" cy="8" r="1.4" fill="#D40000" />
        </svg>
      );
    case 'ZM':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="16" fill="#198A00" />
          <rect width="2" height="8" x="16" y="8" fill="#DE2010" />
          <rect width="2" height="8" x="18" y="8" fill="#111111" />
          <rect width="2" height="8" x="20" y="8" fill="#EF7D00" />
          <rect width="6" height="1.2" x="16" y="5.5" fill="#EF7D00" />
        </svg>
      );
    case 'CM':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="8" height="16" x="0" fill="#007A5E" />
          <rect width="8" height="16" x="8" fill="#CE1126" />
          <rect width="8" height="16" x="16" fill="#FCD116" />
          <polygon points="12,5.8 12.6,7.4 14.3,7.4 12.9,8.4 13.4,10 12,9 10.6,10 11.1,8.4 9.7,7.4 11.4,7.4" fill="#FCD116" />
        </svg>
      );
    case 'GB':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="16" fill="#012169" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M0,0 L24,16 M24,0 L0,16" stroke="#C8102E" strokeWidth="1.6" />
          <path d="M12,0 L12,16 M0,8 L24,8" stroke="#FFFFFF" strokeWidth="4.5" />
          <path d="M12,0 L12,16 M0,8 L24,8" stroke="#C8102E" strokeWidth="2.6" />
        </svg>
      );
    case 'US':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="16" fill="#FFFFFF" />
          <rect width="24" height="2.3" y="0" fill="#B22234" />
          <rect width="24" height="2.3" y="4.6" fill="#B22234" />
          <rect width="24" height="2.3" y="9.2" fill="#B22234" />
          <rect width="24" height="2.2" y="13.8" fill="#B22234" />
          <rect width="11" height="8.8" x="0" y="0" fill="#3C3B6E" />
        </svg>
      );
    case 'IN':
      return (
        <svg viewBox="0 0 24 16" className="w-full h-full block" aria-hidden="true">
          <rect width="24" height="5.33" y="0" fill="#FF9933" />
          <rect width="24" height="5.33" y="5.33" fill="#FFFFFF" />
          <rect width="24" height="5.34" y="10.66" fill="#138808" />
          <circle cx="12" cy="8" r="1.9" fill="none" stroke="#000080" strokeWidth="0.7" />
        </svg>
      );
    default:
      return null;
  }
}

export default function CountryFlag({ code, size = 'sm' }) {
  const clean = (code || 'UG').trim().toUpperCase();
  const countryName = getCountryName(clean);
  const svg = renderFlagSvg(clean);
  const dims = size === 'md' ? 'w-6 h-4' : 'w-[18px] h-3';

  if (svg) {
    return (
      <span
        className={`inline-block ${dims} rounded-[2px] overflow-hidden shadow-sm border border-black/15 shrink-0 align-middle`}
        title={countryName}
        aria-label={countryName}
      >
        {svg}
      </span>
    );
  }

  return (
    <span className="text-sm leading-none shrink-0" title={countryName} aria-label={countryName}>
      {getCountryFlag(clean)}
    </span>
  );
}
