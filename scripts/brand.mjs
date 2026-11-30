// IdeaVault brand mark — "The Vault Spark"
// A squircle vault face with a dial ring whose keyhole is a lightbulb: storage + ideas.
const S = 1024;

export function markSvg({ mono = false, dark = false, size = S } = {}) {
  const bgTop = mono ? "none" : "url(#iv-bg)";
  const ring = mono ? "currentColor" : "url(#iv-ring)";
  const spark = mono ? "currentColor" : "url(#iv-spark)";
  const face = mono ? "none" : "#FFFFFF";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024" fill="none">
  <defs>
    <linearGradient id="iv-bg" x1="170" y1="96" x2="860" y2="940" gradientUnits="userSpaceOnUse">
      <stop stop-color="#1B2350"/>
      <stop offset="0.55" stop-color="#141B3A"/>
      <stop offset="1" stop-color="#0E1329"/>
    </linearGradient>
    <linearGradient id="iv-ring" x1="252" y1="252" x2="772" y2="772" gradientUnits="userSpaceOnUse">
      <stop stop-color="#7C93FF"/>
      <stop offset="0.5" stop-color="#4F6BFF"/>
      <stop offset="1" stop-color="#3049E8"/>
    </linearGradient>
    <linearGradient id="iv-spark" x1="440" y1="360" x2="600" y2="660" gradientUnits="userSpaceOnUse">
      <stop stop-color="#FFD37A"/>
      <stop offset="1" stop-color="#F5A524"/>
    </linearGradient>
    <radialGradient id="iv-glow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(512 470) scale(340)">
      <stop stop-color="#4F6BFF" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#4F6BFF" stop-opacity="0"/>
    </radialGradient>
  </defs>

  ${mono ? "" : `<rect x="32" y="32" width="960" height="960" rx="236" fill="${bgTop}"/>`}
  ${mono ? "" : `<rect x="32" y="32" width="960" height="960" rx="236" fill="url(#iv-glow)"/>`}

  <!-- Vault dial ring with four bolts -->
  <circle cx="512" cy="512" r="252" stroke="${ring}" stroke-width="66" fill="none" ${mono ? "" : 'opacity="0.96"'}/>
  <g stroke="${mono ? "currentColor" : "#101634"}" stroke-width="40" stroke-linecap="round">
    <path d="M512 205v58"/>
    <path d="M512 761v58"/>
    <path d="M205 512h58"/>
    <path d="M761 512h58"/>
  </g>

  <!-- Lightbulb keyhole: the idea at the centre of the vault -->
  <path d="M512 338c-72.9 0-132 59.1-132 132 0 50.3 28.1 94.1 69.3 116.1 12.4 6.6 19.9 19.4 19.9 33.4v20.9c0 16.2 13.2 29.4 29.4 29.4h26.8c16.2 0 29.4-13.2 29.4-29.4v-20.9c0-14 7.5-26.8 19.9-33.4C616.9 564.1 645 520.3 645 470c0-72.9-59.1-132-133-132Z"
    fill="${face}" ${mono ? 'fill-opacity="0"' : ""} stroke="${mono ? "currentColor" : "none"}" stroke-width="34"/>
  <path d="M512 424c-25.4 0-46 20.6-46 46 0 16.6 8.8 31.1 22 39.2v26.3c0 7.1 5.7 12.9 12.9 12.9h22.2c7.1 0 12.9-5.7 12.9-12.9v-26.3c13.2-8.1 22-22.6 22-39.2 0-25.4-20.6-46-46-46Z"
    fill="${spark}"/>

  <!-- Filament spark above the bulb -->
  <g stroke="${mono ? "currentColor" : "#FFD37A"}" stroke-width="22" stroke-linecap="round" opacity="${mono ? 1 : 0.95}">
    <path d="M512 268v-34"/>
    <path d="M636 322l24-24"/>
    <path d="M388 322l-24-24"/>
  </g>
</svg>`;
}

// Horizontal lockup: mark + wordmark. theme = "light" | "dark"
export function lockupSvg(theme = "dark") {
  const text = theme === "light" ? "#0F1530" : "#FFFFFF";
  const sub = theme === "light" ? "#5A6478" : "#98A2B8";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="320" viewBox="0 0 1320 320" fill="none">
  ${markSvg({ size: 1024 }).replace(/width="1024" height="1024"/, 'width="256" height="256" x="0" y="32"')}
  <text x="316" y="164" fill="${text}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="104" font-weight="600" letter-spacing="-3">Idea<tspan font-weight="700">Vault</tspan></text>
  <text x="320" y="228" fill="${sub}" font-family="Inter, Segoe UI, Arial, sans-serif" font-size="38" font-weight="500" letter-spacing="0.5">Capture ideas. Build possibilities.</text>
</svg>`;
}

export function sidebarLogo() {
  return markSvg({ size: 1024 }).replace(/width="1024" height="1024"/, 'width="32" height="32"');
}
