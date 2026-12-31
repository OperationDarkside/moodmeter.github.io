// Pure zero-dependency Google-style HSV/RGB/CMYK/HSL/HEX color utilities & inline picker markup

export function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

export function normalizeHex(hex) {
  if (typeof hex !== "string") return null;
  let cleaned = hex.trim().toLowerCase();
  if (!cleaned.startsWith("#")) cleaned = "#" + cleaned;
  if (/^#[0-9a-f]{3}$/.test(cleaned)) {
    cleaned =
      "#" +
      cleaned[1] +
      cleaned[1] +
      cleaned[2] +
      cleaned[2] +
      cleaned[3] +
      cleaned[3];
  }
  return /^#[0-9a-f]{6}$/.test(cleaned) ? cleaned : null;
}

export function hexToRgb(hex) {
  const clean = (normalizeHex(hex) || "#000000").slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

export function rgbToHex(r, g, b) {
  return (
    "#" +
    [clamp(Math.round(r), 0, 255), clamp(Math.round(g), 0, 255), clamp(Math.round(b), 0, 255)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function mixHex(hexA, hexB, weightB) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const w = clamp(weightB, 0, 1);
  return rgbToHex(
    a.r + (b.r - a.r) * w,
    a.g + (b.g - a.g) * w,
    a.b + (b.b - a.b) * w
  );
}

export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const s = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * s[0] + 0.7152 * s[1] + 0.0722 * s[2];
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function rgbToHsv(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  const v = max;
  return { h: Math.round(h), s: s * 100, v: v * 100 };
}

export function hsvToRgb(h, s, v) {
  const sn = clamp(s, 0, 100) / 100;
  const vn = clamp(v, 0, 100) / 100;
  const hh = ((h % 360) + 360) % 360;
  const c = vn * sn;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = vn - c;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hh < 60) [r, g, b] = [c, x, 0];
  else if (hh < 120) [r, g, b] = [x, c, 0];
  else if (hh < 180) [r, g, b] = [0, c, x];
  else if (hh < 240) [r, g, b] = [0, x, c];
  else if (hh < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255)
  };
}

export function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function rgbToCmyk(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const c = (1 - rn - k) / (1 - k);
  const m = (1 - gn - k) / (1 - k);
  const y = (1 - bn - k) / (1 - k);
  return {
    c: Math.round(c * 100),
    m: Math.round(m * 100),
    y: Math.round(y * 100),
    k: Math.round(k * 100)
  };
}

export function formatColorMetrics(hex) {
  const safeHex = normalizeHex(hex) || "#000000";
  const rgb = hexToRgb(safeHex);
  const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const cmyk = rgbToCmyk(rgb.r, rgb.g, rgb.b);
  return {
    hex: safeHex.toUpperCase(),
    rgb: `${rgb.r}, ${rgb.g}, ${rgb.b}`,
    cmyk: `${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%`,
    hsv: `${hsv.h}°, ${Math.round(hsv.s)}%, ${Math.round(hsv.v)}%`,
    hsl: `${hsl.h}°, ${hsl.s}%, ${hsl.l}%`,
    hue: hsv.h,
    sat: hsv.s,
    val: hsv.v
  };
}

export function renderInlineColorPicker({ target, hex, hsv, copyLabel = "Copy", hexLabel = "HEX" }) {
  const safeHex = normalizeHex(hex) || "#161d17";
  const metrics = formatColorMetrics(safeHex);
  const h = hsv ? hsv.h : metrics.hue;
  const s = hsv ? hsv.s : metrics.sat;
  const v = hsv ? hsv.v : metrics.val;
  const leftPct = clamp(s, 0, 100).toFixed(2);
  const topPct = clamp(100 - v, 0, 100).toFixed(2);
  const huePct = clamp((h / 360) * 100, 0, 100).toFixed(2);

  return `
    <div class="gcp" data-cp-root data-cp-target="${target}" data-cp-hue="${h}" data-cp-sat="${s}" data-cp-val="${v}">
      <div class="gcp-top">
        <div class="gcp-swatch" id="gcp-swatch" style="background:${safeHex}" aria-label="Selected color preview"></div>
        <div
          class="gcp-sv-panel"
          id="gcp-sv-panel"
          data-cp-sv
          role="slider"
          tabindex="0"
          aria-label="Saturation and brightness"
          aria-valuetext="${metrics.hsv}"
          style="background-color:hsl(${Math.round(h)}, 100%, 50%)"
        >
          <div class="gcp-sv-white"></div>
          <div class="gcp-sv-black"></div>
          <div class="gcp-sv-handle" id="gcp-sv-handle" style="left:${leftPct}%;top:${topPct}%"></div>
        </div>
      </div>

      <div class="gcp-hue-wrap" data-cp-hue-track>
        <input
          type="range"
          min="0"
          max="360"
          step="1"
          value="${Math.round(h)}"
          class="gcp-hue-slider"
          id="gcp-hue-slider"
          data-action="cp-hue"
          aria-label="Hue"
          style="--hue-pct:${huePct}%"
        />
      </div>

      <div class="gcp-hex-row">
        <label class="gcp-hex-label" for="gcp-hex-input">${hexLabel}</label>
        <input
          type="text"
          id="gcp-hex-input"
          class="gcp-hex-input"
          data-action="cp-hex"
          value="${metrics.hex}"
          maxlength="7"
          spellcheck="false"
          autocomplete="off"
        />
        <button type="button" class="gcp-copy-btn" data-action="cp-copy" title="${copyLabel}" aria-label="${copyLabel}">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
          </svg>
        </button>
      </div>

      <div class="gcp-metrics">
        <div class="gcp-metric">
          <span class="gcp-metric-label">RGB</span>
          <span class="gcp-metric-val" id="gcp-val-rgb">${metrics.rgb}</span>
        </div>
        <div class="gcp-metric">
          <span class="gcp-metric-label">CMYK</span>
          <span class="gcp-metric-val" id="gcp-val-cmyk">${metrics.cmyk}</span>
        </div>
        <div class="gcp-metric">
          <span class="gcp-metric-label">HSV</span>
          <span class="gcp-metric-val" id="gcp-val-hsv">${metrics.hsv}</span>
        </div>
        <div class="gcp-metric">
          <span class="gcp-metric-label">HSL</span>
          <span class="gcp-metric-val" id="gcp-val-hsl">${metrics.hsl}</span>
        </div>
      </div>
    </div>
  `;
}
