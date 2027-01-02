/** Zeichnung eines Ausrüstungsteils der Helden in der Farbe seiner Seltenheit. */
export function gearArtSvg(slotKey: string, rarityKey = 'gold'): string {
  const isPurple = rarityKey === 'purple';
  const isBlue = rarityKey === 'blue';
  const isGreen = rarityKey === 'green';
  const metalLight = isPurple ? '#e9d5ff' : isBlue ? '#bfdbfe' : isGreen ? '#bbf7d0' : '#fde68a';
  const metalMid = isPurple ? '#9333ea' : isBlue ? '#2563eb' : isGreen ? '#16a34a' : '#d97706';
  const leatherDark = isPurple ? '#3b1d5e' : isBlue ? '#1e3a8a' : isGreen ? '#14532d' : '#451a03';
  const leatherMid = isPurple ? '#6d28d9' : isBlue ? '#1d4ed8' : isGreen ? '#15803d' : '#92400e';
  const leatherLight = isPurple ? '#a78bfa' : isBlue ? '#60a5fa' : isGreen ? '#4ade80' : '#d97706';
  const glowCol = isPurple ? '#c084fc' : isBlue ? '#38bdf8' : isGreen ? '#4ade80' : '#f97316';

  if (slotKey === 'waffe') {
    return `
      <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <ellipse cx="32" cy="54" rx="19" ry="4.5" fill="rgba(9,18,34,0.38)"/>
        <!-- Urzeit-Stiel aus Eisenholz mit Lederwicklung & Knochenknauf -->
        <path d="M13 51 L46 16" stroke="#451a03" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M13 51 L46 16" stroke="${leatherLight}" stroke-width="3.4" stroke-linecap="round" stroke-dasharray="3.5 4.5"/>
        <circle cx="12.5" cy="51.5" r="4.2" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6"/>
        <!-- Doppelte Obsidian-Streitaxt-Klinge mit glühenden Glutrunen -->
        <path d="M27 12 C35 6 47 8 54 16 C48 24 40 27 33 24 Z" fill="${leatherDark}" stroke="${metalLight}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M40 24 C43 31 40 39 32 45 C24 38 22 26 28 18 Z" fill="${leatherMid}" stroke="${metalLight}" stroke-width="2" stroke-linejoin="round"/>
        <!-- Scharfe glühende Schneide & Runenader -->
        <path d="M29 12 C37 8 46 10 52 16" stroke="${glowCol}" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M39 27 C40 33 38 39 32 43" stroke="${glowCol}" stroke-width="2.5" stroke-linecap="round"/>
        <!-- Bronzene Krallen-Kopfhalterung & Runenkern -->
        <polygon points="36,16 44,18 42,26 34,24" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6" stroke-linejoin="round"/>
        <circle cx="39" cy="21" r="3" fill="${glowCol}" stroke="#ffffff" stroke-width="1.1"/>
        <!-- Urzeit-Hornspitze am Axtkopf -->
        <path d="M45 17 L54 8 L49 21 Z" fill="#fef3c7" stroke="#d97706" stroke-width="1.3" stroke-linejoin="round"/>
      </svg>
    `;
  }
  if (slotKey === 'ruestung') {
    return `
      <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <ellipse cx="32" cy="48" rx="22" ry="6" fill="rgba(9,18,34,0.38)"/>
        <path d="M10 28 C10 20 54 20 54 28 L52 40 C52 47 12 47 12 40 Z" fill="${leatherDark}" stroke="#1e1b18" stroke-width="2.4"/>
        <path d="M12 27 C12 21 52 21 52 27 C52 33 12 33 12 27 Z" fill="${leatherMid}" stroke="${leatherLight}" stroke-width="1.5"/>
        <rect x="23" y="27" width="18" height="17" rx="3.5" fill="${metalMid}" stroke="${metalLight}" stroke-width="2"/>
        <rect x="27" y="31" width="10" height="9" rx="1.8" fill="${glowCol}" stroke="#fff" stroke-width="1.1"/>
        <path d="M30 31v9M34 31v9" stroke="#1e1b18" stroke-width="1.4"/>
        <circle cx="17" cy="35" r="2.2" fill="${metalLight}"/>
        <circle cx="47" cy="35" r="2.2" fill="${metalLight}"/>
      </svg>
    `;
  }
  if (slotKey === 'helm') {
    return `
      <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <ellipse cx="32" cy="48" rx="22" ry="6" fill="rgba(9,18,34,0.38)"/>
        <path d="M11 33 C11 22 24 17 32 17 C40 17 53 22 53 33 C53 41 44 45 32 45 C20 45 11 41 11 33 Z" fill="${leatherDark}" stroke="#1e1b18" stroke-width="2.3"/>
        <path d="M14 31 C16 23 25 20 32 20 C39 20 48 23 50 31" fill="${leatherMid}"/>
        <rect x="13" y="25" width="16" height="13" rx="4" fill="#1e293b" stroke="${metalLight}" stroke-width="2.2"/>
        <rect x="35" y="25" width="16" height="13" rx="4" fill="#1e293b" stroke="${metalLight}" stroke-width="2.2"/>
        <rect x="15.5" y="27.5" width="11" height="8" rx="2.2" fill="${isPurple ? '#4ade80' : '#38bdf8'}" fill-opacity="0.78"/>
        <rect x="37.5" y="27.5" width="11" height="8" rx="2.2" fill="${isPurple ? '#4ade80' : '#38bdf8'}" fill-opacity="0.78"/>
        <path d="M17 29h5M39 29h5" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>
        <path d="M29 30h6" stroke="${metalLight}" stroke-width="2.6" stroke-linecap="round"/>
      </svg>
    `;
  }
  // Echtes Urzeit-Amulett (Halskette mit Knochenperlen, Raptorkrallen-Fassung & leuchtendem Edelstein-Medaillon)
  return `
    <svg class="rk-gear-art-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <ellipse cx="32" cy="54" rx="18" ry="4.5" fill="rgba(9,18,34,0.36)"/>
      <!-- Geflochtene Halsketten-Kordel -->
      <path d="M14 10 C14 23 22 30 32 31 C42 30 50 23 50 10" stroke="#78350f" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M14 10 C14 23 22 30 32 31 C42 30 50 23 50 10" stroke="${metalLight}" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="2.5 3.5"/>
      <!-- Knochenperlen & seitliche Reißzähne an der Kette -->
      <circle cx="16.5" cy="18" r="2.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.2"/>
      <circle cx="47.5" cy="18" r="2.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.2"/>
      <path d="M21 25 L17 34 L24 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M43 25 L47 34 L40 28 Z" fill="#fef3c7" stroke="#b45309" stroke-width="1.2" stroke-linejoin="round"/>
      <!-- Gold/Bronze-Öse des Medaillons -->
      <circle cx="32" cy="28.5" r="3.6" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.6"/>
      <!-- Äußere Amulett-Fassung mit Urzeit-Krallen -->
      <polygon points="32,29 45,39 32,53 19,39" fill="${leatherDark}" stroke="${metalLight}" stroke-width="2.2" stroke-linejoin="round"/>
      <polygon points="32,32 42,39 32,50 22,39" fill="${metalMid}" stroke="${metalLight}" stroke-width="1.4" stroke-linejoin="round"/>
      <!-- Facettierter leuchtender Amulett-Edelstein im Zentrum -->
      <polygon points="32,34 39.5,39.5 32,47.5 24.5,39.5" fill="${glowCol}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
      <polygon points="32,34 39.5,39.5 32,40.5 24.5,39.5" fill="#ffffff" fill-opacity="0.48"/>
      <circle cx="30" cy="38.2" r="1.4" fill="#ffffff"/>
    </svg>
  `;
}
