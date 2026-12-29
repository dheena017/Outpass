import L from 'leaflet';

export interface WardenCheckpoint {
  lat: number;
  lng: number;
  name: string;
  radius: number;
}

export const MAP_STYLES: Record<string, {
  id: string;
  name: string;
  icon: string;
  description: string;
  url: string;
  attribution: string;
  overlayUrl?: string | null;
}> = {
  satellite: {
    id: 'satellite',
    name: 'Satellite',
    icon: '🛰️',
    description: 'High-res photorealistic satellite earth view',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Imagery',
    overlayUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  },
  dark: {
    id: 'dark',
    name: 'Dark Ops',
    icon: '🌙',
    description: 'Sleek nocturnal dark canvas with street grid',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Dark Gray Canvas',
    overlayUrl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
  },
  osm: {
    id: 'osm',
    name: 'Street Map',
    icon: '🌍',
    description: 'Global street map with buildings and campus paths',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    overlayUrl: null,
  },
  streets: {
    id: 'streets',
    name: 'World Streets',
    icon: '🗺️',
    description: 'Crisp vector street cartography',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri World Street Map',
    overlayUrl: null,
  },
  topo: {
    id: 'topo',
    name: 'Terrain',
    icon: '🏔️',
    description: 'Topographic contour and terrain map',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri Topo Map',
    overlayUrl: null,
  },
};

const STUDENT_COLORS = [
  '#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6',
  '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#14b8a6',
];

export const getStudentColor = (index: number) => STUDENT_COLORS[index % STUDENT_COLORS.length];

export function getInitialCenter(): [number, number] {
  try {
    const raw = localStorage.getItem('warden_checkpoint');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return [parsed.lat, parsed.lng];
      }
    }
  } catch {
    // ignore
  }
  return [13.0827, 80.2707];
}

export function createStudentIcon(name: string, color: string, isSelected: boolean, battery: number | null, isOverdue: boolean) {
  const initials = name ? name.split(' ').map((n) => n[0]).join('').toUpperCase().slice(0, 2) : '??';
  const size = isSelected ? 46 : 38;
  const border = isSelected ? 3 : 2;
  const showBatteryWarning = battery !== null && battery <= 20;

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size + 14}" height="${size + 24}" viewBox="0 0 ${size + 14} ${size + 24}">
      <defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2" result="blur" /><feComposite in="SourceGraphic" in2="blur" operator="over" /></filter></defs>
      ${isOverdue ? `<circle cx="${(size + 14) / 2}" cy="${size / 2 + 5}" r="${size / 2 + 4}" fill="none" stroke="#ef4444" stroke-width="2" stroke-dasharray="4 2"><animateTransform attributeName="transform" type="rotate" from="0 ${(size + 14) / 2} ${size / 2 + 5}" to="360 ${(size + 14) / 2} ${size / 2 + 5}" dur="4s" repeatCount="indefinite" /></circle>` : ''}
      <circle cx="${(size + 14) / 2}" cy="${size / 2 + 5}" r="${size / 2}" fill="${color}" stroke="white" stroke-width="${border}" filter="${isSelected ? 'url(#glow)' : ''}"/>
      <text x="${(size + 14) / 2}" y="${size / 2 + 10}" text-anchor="middle" fill="white" font-family="Inter, system-ui, sans-serif" font-size="${isSelected ? 15 : 13}" font-weight="900">${initials}</text>
      <polygon points="${(size + 14) / 2 - 6},${size + 2} ${(size + 14) / 2 + 6},${size + 2} ${(size + 14) / 2},${size + 14}" fill="${color}"/>
      ${showBatteryWarning ? `<g transform="translate(${size + 2}, 5)"><circle r="7" fill="#ef4444" stroke="white" stroke-width="1.5" /><path d="M-1 -3 L-1 1 M-1 2 L-1 3" stroke="white" stroke-width="1.5" stroke-linecap="round" transform="translate(1,0)" /><animate attributeName="opacity" values="1;0.3;1" dur="1.5s" repeatCount="indefinite" /></g>` : ''}
      ${isOverdue ? '<g transform="translate(5, 5)"><circle r="7" fill="#f59e0b" stroke="white" stroke-width="1.5" /><path d="M-2 -2 L2 2 M2 -2 L-2 2" stroke="white" stroke-width="1.2" stroke-linecap="round" /></g>' : ''}
    </svg>`;

  return L.divIcon({
    html: svg,
    className: 'custom-marker-icon',
    iconSize: [size + 14, size + 24],
    iconAnchor: [(size + 14) / 2, size + 14],
    popupAnchor: [0, -(size + 14)],
  });
}

export function createCheckpointIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="48" viewBox="0 0 36 48">
      <defs>
        <filter id="cpt-shadow" x="-40%" y="-20%" width="180%" height="180%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000000" flood-opacity="0.45" /></filter>
        <linearGradient id="cpt-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#06b6d4" /><stop offset="100%" stop-color="#0284c7" /></linearGradient>
      </defs>
      <ellipse cx="18" cy="46.5" rx="3.5" ry="1.5" fill="#000000" opacity="0.3" />
      <path d="M18 2 C9.16 2 2 9.16 2 18 C2 28.2 18 46 18 46 C18 46 34 28.2 34 18 C34 9.16 26.84 2 18 2 Z" fill="url(#cpt-grad)" stroke="#ffffff" stroke-width="2.2" filter="url(#cpt-shadow)" />
      <circle cx="18" cy="18" r="10.5" fill="#ffffff" />
      <path d="M18 11.5 L13 14 V19.2 C13 22.8 18 25.2 18 25.2 C18 25.2 23 22.8 23 19.2 V14 Z" fill="#0284c7" />
    </svg>`;
  return L.divIcon({ html: svg, className: 'custom-checkpoint-pin', iconSize: [36, 48], iconAnchor: [18, 46], popupAnchor: [0, -44] });
}

export function createUserDeviceIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="48" height="54" viewBox="0 0 48 54">
      <defs>
        <filter id="usr-shadow" x="-30%" y="-20%" width="160%" height="160%"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#1e3a8a" flood-opacity="0.45" /></filter>
        <linearGradient id="usr-grad" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#2563eb" /><stop offset="100%" stop-color="#1d4ed8" /></linearGradient>
      </defs>
      <circle cx="24" cy="49" r="5" fill="#3b82f6" opacity="0.65">
        <animate attributeName="r" values="3;13;13" dur="2s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="0.85;0;0" dur="2s" repeatCount="indefinite" />
      </circle>
      <ellipse cx="24" cy="49" rx="4" ry="2" fill="#0f172a" opacity="0.35" />
      <path d="M24 4 C14.05 4 6 12.05 6 22 C6 33.5 24 49 24 49 C24 49 42 33.5 42 22 C42 12.05 33.95 4 24 4 Z" fill="url(#usr-grad)" stroke="#ffffff" stroke-width="2.5" filter="url(#usr-shadow)" />
      <circle cx="24" cy="21" r="11" fill="#ffffff" />
      <circle cx="24" cy="17" r="4.2" fill="#1d4ed8" />
      <path d="M16 27 C16 23.2 19.5 22.5 24 22.5 C28.5 22.5 32 23.2 32 27 Z" fill="#1d4ed8" />
      <rect x="8" y="0" width="32" height="11" rx="5.5" fill="#0f172a" stroke="#ffffff" stroke-width="1.2" />
      <text x="24" y="8" text-anchor="middle" fill="#38bdf8" font-family="Inter, system-ui, sans-serif" font-size="8" font-weight="900" letter-spacing="0.5">YOU</text>
    </svg>`;
  return L.divIcon({ html: svg, className: 'custom-user-device-pin', iconSize: [48, 54], iconAnchor: [24, 49], popupAnchor: [0, -46] });
}
