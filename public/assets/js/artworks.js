/**
 * Bespoke SVG Artwork Library for Elegant Blue Floral Wedding Stationery.
 * Includes:
 * - Hand-drawn style blue cosmos/daisy botanical clusters (matching reference)
 * - Small crown flower for the Wedding Program oval
 * - Organic torn-paper edge dividers (Ivory & Dusty Blue)
 * - Wedding Gown & Groom Tuxedo dress-code illustrations
 */
(function (global) {
  "use strict";

  function createBlueFlowerClusterSVG(variant = "right") {
    const flip = variant === "left" ? 'transform="scale(-1, 1) translate(-180, 0)"' : "";
    return `
      <svg viewBox="0 0 180 220" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <g ${flip}>
          <!-- Stems & slender leaves -->
          <path d="M168 205 C142 162, 128 122, 114 78" stroke="#183F70" stroke-width="1.4" stroke-linecap="round"/>
          <path d="M150 185 C118 164, 92 146, 62 128" stroke="#183F70" stroke-width="1.3" stroke-linecap="round"/>
          <path d="M138 145 C154 128, 165 104, 169 78" stroke="#183F70" stroke-width="1.2" stroke-linecap="round"/>
          <path d="M148 168 C132 168, 119 178, 110 192 C126 190, 140 181, 148 168 Z" fill="#B7D0E7" fill-opacity="0.55" stroke="#183F70" stroke-width="1.1"/>
          <path d="M126 150 C108 140, 94 146, 82 160 C102 161, 118 158, 126 150 Z" fill="#7398B9" fill-opacity="0.35" stroke="#183F70" stroke-width="1.1"/>
          <path d="M144 122 C158 112, 168 114, 174 124 C162 130, 151 129, 144 122 Z" fill="#B7D0E7" fill-opacity="0.5" stroke="#183F70" stroke-width="1"/>

          <!-- Primary cosmos bloom (top center-right) -->
          <g transform="translate(110, 68)">
            <g fill="#B7D0E7" fill-opacity="0.6" stroke="#183F70" stroke-width="1.15" stroke-linejoin="round">
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(0)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(33)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(66)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(99)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(132)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(165)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(198)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(231)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(264)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(297)"/>
              <path d="M0 -8 C-7 -28, -4 -44, 0 -46 C4 -44, 7 -28, 0 -8 Z" transform="rotate(330)"/>
            </g>
            <!-- Delicate petal vein lines -->
            <g stroke="#7398B9" stroke-width="0.7" opacity="0.85">
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(0)"/>
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(66)"/>
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(132)"/>
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(198)"/>
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(264)"/>
              <line x1="0" y1="-10" x2="0" y2="-32" transform="rotate(330)"/>
            </g>
            <circle cx="0" cy="0" r="8.5" fill="#7398B9" stroke="#183F70" stroke-width="1.2"/>
            <circle cx="0" cy="0" r="4.5" fill="#183F70"/>
            <circle cx="-3" cy="-2" r="1" fill="#F7F4EB"/>
            <circle cx="3" cy="-2" r="1" fill="#F7F4EB"/>
            <circle cx="0" cy="3" r="1" fill="#F7F4EB"/>
          </g>

          <!-- Secondary smaller bloom (lower left) -->
          <g transform="translate(56, 122) scale(0.74)">
            <g fill="#DCE8F5" fill-opacity="0.75" stroke="#183F70" stroke-width="1.25" stroke-linejoin="round">
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(0)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(40)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(80)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(120)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(160)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(200)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(240)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(280)"/>
              <path d="M0 -7 C-6 -24, -4 -38, 0 -40 C4 -38, 6 -24, 0 -7 Z" transform="rotate(320)"/>
            </g>
            <circle cx="0" cy="0" r="7.5" fill="#7398B9" stroke="#183F70" stroke-width="1.25"/>
            <circle cx="0" cy="0" r="3.5" fill="#183F70"/>
          </g>

          <!-- Delicate flower bud (top right) -->
          <g transform="translate(168, 70) rotate(12)">
            <path d="M0 12 C-6 4, -5 -8, 0 -14 C5 -8, 6 4, 0 12 Z" fill="#B7D0E7" stroke="#183F70" stroke-width="1.15"/>
            <path d="M-4 10 C-2 14, 2 14, 4 10" stroke="#183F70" stroke-width="1.1"/>
          </g>
        </g>
      </svg>
    `;
  }

  function createOvalCrownFlowerSVG() {
    return `
      <svg viewBox="0 0 120 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M60 72 C60 54, 60 40, 60 28" stroke="#183F70" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M60 56 C46 50, 38 42, 34 32" stroke="#183F70" stroke-width="1.1" stroke-linecap="round"/>
        <path d="M60 58 C74 52, 82 44, 86 35" stroke="#183F70" stroke-width="1.1" stroke-linecap="round"/>
        <path d="M58 60 C48 60, 42 66, 38 72 C47 71, 54 67, 58 60 Z" fill="#B7D0E7" fill-opacity="0.7" stroke="#183F70" stroke-width="1"/>
        <path d="M62 60 C72 60, 78 66, 82 72 C73 71, 66 67, 62 60 Z" fill="#B7D0E7" fill-opacity="0.7" stroke="#183F70" stroke-width="1"/>
        <!-- Main center flower -->
        <g transform="translate(60, 24) scale(0.55)">
          <g fill="#B7D0E7" fill-opacity="0.7" stroke="#183F70" stroke-width="1.6">
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(0)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(45)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(90)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(135)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(180)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(225)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(270)"/>
            <path d="M0 -7 C-6 -24, -4 -36, 0 -38 C4 -36, 6 -24, 0 -7 Z" transform="rotate(315)"/>
          </g>
          <circle cx="0" cy="0" r="7" fill="#7398B9" stroke="#183F70" stroke-width="1.6"/>
          <circle cx="0" cy="0" r="3" fill="#183F70"/>
        </g>
        <!-- Left & right mini buds -->
        <circle cx="33" cy="30" r="4.5" fill="#DCE8F5" stroke="#183F70" stroke-width="1.1"/>
        <circle cx="87" cy="33" r="4" fill="#DCE8F5" stroke="#183F70" stroke-width="1.1"/>
      </svg>
    `;
  }

  function createTornEdgeSVG(fillColor = "#F7F4EB", direction = "down") {
    // Organic irregular hand-torn cotton paper deckle edge
    const pathDown =
      "M0,0 L620,0 L620,15 L608,19 L597,14 L583,22 L571,16 L556,24 L544,15 L529,21 L516,13 L501,25 L488,18 L474,23 L461,14 L446,26 L432,17 L419,21 L404,13 L391,24 L377,16 L363,27 L348,15 L335,22 L321,14 L306,25 L292,17 L279,23 L264,13 L250,24 L236,16 L221,26 L207,15 L193,22 L178,14 L164,25 L151,17 L136,21 L122,13 L107,24 L93,16 L79,26 L65,15 L51,22 L37,14 L23,23 L10,16 L0,19 Z";
    const pathUp =
      "M0,32 L620,32 L620,17 L608,13 L597,18 L583,10 L571,16 L556,8 L544,17 L529,11 L516,19 L501,7 L488,14 L474,9 L461,18 L446,6 L432,15 L419,11 L404,19 L391,8 L377,16 L363,5 L348,17 L335,10 L321,18 L306,7 L292,15 L279,9 L264,19 L250,8 L236,16 L221,6 L207,17 L193,10 L178,18 L164,7 L151,15 L136,11 L122,19 L107,8 L93,16 L79,6 L65,17 L51,10 L37,18 L23,9 L10,16 L0,13 Z";

    const d = direction === "up" ? pathUp : pathDown;
    return `
      <svg class="torn-edge-svg" viewBox="0 0 620 32" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="${d}" fill="${fillColor}"/>
      </svg>
    `;
  }

  function createGownIllustrationSVG() {
    return `
      <svg viewBox="0 0 120 175" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Ilustrasi Gaun Pengantin">
        <!-- Strapless / sweetheart bodice + flowing A-line gown -->
        <path d="M44 26 C49 32, 55 32, 60 28 C65 32, 71 32, 76 26 L73 56 C70 59, 50 59, 47 56 Z" fill="#183F70"/>
        <!-- Thin straps -->
        <path d="M46 26 L44 16 M74 26 L76 16" stroke="#183F70" stroke-width="1.6" stroke-linecap="round"/>
        <!-- Waist sash -->
        <path d="M46 56 Q60 61 74 56 L75 61 Q60 66 45 61 Z" fill="#7398B9"/>
        <!-- Flowing pleated skirt -->
        <path d="M46 60 C38 88, 22 128, 18 156 C35 162, 50 164, 60 162 C72 164, 88 161, 102 155 C95 124, 81 86, 74 60 Z" fill="#183F70"/>
        <!-- Subtle drape folds -->
        <path d="M53 63 C48 96, 38 130, 34 158" stroke="#7398B9" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
        <path d="M60 64 C60 98, 60 132, 61 160" stroke="#7398B9" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
        <path d="M67 63 C72 96, 82 130, 86 157" stroke="#7398B9" stroke-width="1.1" stroke-linecap="round" opacity="0.7"/>
      </svg>
    `;
  }

  function createTuxedoIllustrationSVG() {
    return `
      <svg viewBox="0 0 120 175" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Ilustrasi Jas Pengantin Pria">
        <!-- White shirt collar & placket -->
        <path d="M48 20 L60 56 L72 20 Z" fill="#FFFFFF" stroke="#B7D0E7" stroke-width="0.9"/>
        <!-- Bowtie -->
        <path d="M51 22 L60 26 L51 30 Z M69 22 L60 26 L69 30 Z" fill="#183F70"/>
        <circle cx="60" cy="26" r="2.2" fill="#183F70"/>
        <!-- Jacket shoulders & torso -->
        <path d="M47 20 L27 29 L19 96 L31 98 L35 52 L37 96 L83 96 L85 52 L89 98 L101 96 L93 29 L73 20 L60 58 Z" fill="#183F70"/>
        <!-- Jacket lapels -->
        <path d="M47 20 L58 55 L44 43 Z M73 20 L62 55 L76 43 Z" fill="#234F8A"/>
        <!-- Pocket square -->
        <path d="M71 48 L80 46 L79 51 L71 51 Z" fill="#B7D0E7"/>
        <!-- Buttons -->
        <circle cx="60" cy="64" r="1.8" fill="#B7D0E7"/>
        <circle cx="60" cy="75" r="1.8" fill="#B7D0E7"/>
        <!-- Tailored trousers -->
        <path d="M38 96 L82 96 L85 162 L66 162 L60 118 L54 162 L35 162 Z" fill="#183F70"/>
        <line x1="60" y1="96" x2="60" y2="118" stroke="#7398B9" stroke-width="0.8" opacity="0.6"/>
      </svg>
    `;
  }

  global.WeddingArt = {
    flowerCluster: createBlueFlowerClusterSVG,
    ovalCrownFlower: createOvalCrownFlowerSVG,
    tornEdge: createTornEdgeSVG,
    gownSVG: createGownIllustrationSVG,
    tuxedoSVG: createTuxedoIllustrationSVG,
  };
})(window);
