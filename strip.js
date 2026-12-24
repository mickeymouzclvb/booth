
export const THEMES = [
  ['xmas', 'Christmas Classic'],
  ['xmasGreen', 'Evergreen Noel'],
  ['xmasPlaid', 'Holiday Tartan'],
  ['cream', 'Cream Scrapbook'],
  ['black', 'Midnight Black'],
  ['red', 'Burgundy Romance'],
  ['sepia', 'Vintage Paper'],
  ['web', 'Dark Web'],
  ['pink', 'Coquette Pink'],
  ['blue', 'Midnight Blue'],
  ['green', 'Vintage Green'],
  ['lavender', 'Lavender Dream'],
  ['white', 'Minimal White'],
  ['denim', 'Denim Scrapbook'],
  ['y2k', 'Y2K Chrome'],
  ['botanical', 'Botanical Garden'],
  ['newspaper', 'Newspaper'],
  ['polaroid', 'Polaroid'],
  ['retro', 'Retro Pop']
];

export const FRAMES = [
  ['classic', 'Classic'],
  ['xmas', 'Holiday Garland'],
  ['taped', 'Washi Tape'],
  ['stamped', 'Vintage Stamp'],
  ['film', 'Film Roll'],
  ['stitched', 'Stitched Fabric'],
  ['scrapbook', 'Scrapbook'],
  ['torn', 'Torn Paper'],
  ['polaroid', 'Polaroid Frame']
];

export const FONTS = {
  typewriter: "'American Typewriter', 'Courier New', Georgia, serif",
  serif: 'Georgia, serif',
  script: "'Brush Script MT', 'Segoe Script', 'Apple Chancery', cursive",
  sans: "'Arial', 'Helvetica Neue', sans-serif",
  bold: "'Arial Black', 'Arial', sans-serif"
};

const BG = {
  xmas: '#8B1E24',
  xmasGreen: '#19422B',
  xmasPlaid: '#F4EAD5',
  cream: '#F0E6D2',
  black: '#0E0C0B',
  red: '#762B38',
  sepia: '#B99468',
  web: '#4A0C15',
  pink: '#F4D6E0',
  blue: '#18243B',
  green: '#34483A',
  lavender: '#C7B4DC',
  white: '#F7F7F4',
  denim: '#345879',
  y2k: '#333747',
  botanical: '#DCE5D2',
  newspaper: '#E8E1D0',
  polaroid: '#F5F3EC',
  retro: '#E9A35C'
};

const COLORS = {
  xmas: '#FFF3E0',
  xmasGreen: '#F7EEDB',
  xmasPlaid: '#1E462E',
  cream: '#49372B',
  black: '#F0E6D2',
  red: '#F8E8D8',
  sepia: '#FFF0D8',
  web: '#F0E6D2',
  pink: '#754052',
  blue: '#E7EAF4',
  green: '#E7E8D9',
  lavender: '#453451',
  white: '#272727',
  denim: '#F5E9D5',
  y2k: '#F2E8FF',
  botanical: '#344C36',
  newspaper: '#29251F',
  polaroid: '#292929',
  retro: '#5C3025'
};

// =====================================
// HELPERS
// =====================================

function rand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function roundedRect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);

  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function line(c, x1, y1, x2, y2, color, width = 1) {
  c.beginPath();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.moveTo(x1, y1);
  c.lineTo(x2, y2);
  c.stroke();
}

// =====================================
// DATE FORMAT
// =====================================

export function fmtDate(iso, format) {
  if (!iso) return '';

  const d = new Date(iso + 'T12:00');

  if (Number.isNaN(d.getTime())) return '';

  if (format === 'long') {
    return d.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  if (format === 'dot') {
    const p = n => String(n).padStart(2, '0');

    return `${p(d.getMonth() + 1)}.${p(d.getDate())}.${String(d.getFullYear()).slice(2)}`;
  }

  return d.toLocaleDateString();
}

// =====================================
// TEXTURES
// =====================================

function drawNoise(c, w, h, color, amount = 250) {
  c.save();
  c.fillStyle = color;

  for (let i = 0; i < amount; i++) {
    const x = rand(i + 11) * w;
    const y = rand(i + 77) * h;
    const size = 1 + rand(i + 99) * 2;

    c.globalAlpha = 0.08 + rand(i + 21) * 0.12;
    c.fillRect(x, y, size, size);
  }

  c.restore();
}

function drawDenim(c, w, h) {
  c.fillStyle = '#315778';
  c.fillRect(0, 0, w, h);

  // Denim diagonal weave.
  c.save();

  for (let y = -w; y < h + w; y += 7) {
    line(c, 0, y, w, y + w, 'rgba(255,255,255,.12)', 2);
    line(c, 0, y + 3, w, y + w + 3, 'rgba(8,25,45,.25)', 1);
  }

  for (let x = -h; x < w + h; x += 8) {
    line(c, x, 0, x + h, h, 'rgba(10,28,48,.12)', 1);
  }

  c.restore();

  drawNoise(c, w, h, '#FFFFFF', 500);

  // Outer stitching.
  c.save();
  c.strokeStyle = '#D5B78B';
  c.lineWidth = 3;
  c.setLineDash([5, 5]);

  roundedRect(c, 15, 15, w - 30, h - 30, 12);
  c.stroke();

  c.restore();
}

function drawPaper(c, w, h, base, light) {
  c.fillStyle = base;
  c.fillRect(0, 0, w, h);

  drawNoise(c, w, h, light, 400);

  c.save();
  c.globalAlpha = 0.12;

  for (let y = 0; y < h; y += 38) {
    line(c, 0, y, w, y, '#6C5540', 1);
  }

  c.restore();
}

function drawGrid(c, w, h, color) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 1;
  c.globalAlpha = 0.2;

  for (let x = 0; x < w; x += 24) {
    line(c, x, 0, x, h, color);
  }

  for (let y = 0; y < h; y += 24) {
    line(c, 0, y, w, y, color);
  }

  c.restore();
}

// =====================================
// DECORATIVE SHAPES
// =====================================

function drawHeart(c, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.fillStyle = color;

  c.beginPath();
  c.moveTo(0, 0.35);
  c.bezierCurveTo(-1, -0.4, -0.35, -1, 0, -0.4);
  c.bezierCurveTo(0.35, -1, 1, -0.4, 0, 0.35);
  c.fill();

  c.restore();
}

function drawStar(c, x, y, radius, color) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color;
  c.beginPath();

  for (let i = 0; i < 10; i++) {
    const angle = -Math.PI / 2 + i * Math.PI / 5;
    const r = i % 2 === 0 ? radius : radius * 0.42;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;

    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }

  c.closePath();
  c.fill();
  c.restore();
}

function drawFlower(c, x, y, size, color) {
  c.save();
  c.translate(x, y);

  c.fillStyle = color;

  for (let i = 0; i < 5; i++) {
    c.save();
    c.rotate(i * Math.PI * 2 / 5);
    c.beginPath();
    c.ellipse(0, -size * 0.55, size * 0.32, size * 0.55, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  c.fillStyle = '#E6BD69';
  c.beginPath();
  c.arc(0, 0, size * 0.22, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

function drawBow(c, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.fillStyle = color;

  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(-size, -size, -size, -size * 0.15);
  c.quadraticCurveTo(-size, size * 0.7, 0, 0);
  c.fill();

  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(size, -size, size, -size * 0.15);
  c.quadraticCurveTo(size, size * 0.7, 0, 0);
  c.fill();

  c.beginPath();
  c.arc(0, 0, size * 0.16, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

function drawLeaf(c, x, y, size, angle, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);

  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(size, -size, size * 1.5, 0);
  c.quadraticCurveTo(size, size, 0, 0);
  c.fill();

  line(c, 0, 0, size * 1.4, 0, 'rgba(255,255,255,.5)', 1);

  c.restore();
}

function drawWeb(c, x, y, w, h) {
  c.save();

  c.strokeStyle = 'rgba(240,230,210,.28)';
  c.lineWidth = 1;

  const cx = x + w / 2;
  const cy = y + h / 2;
  const radius = Math.max(w, h);

  for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
    line(
      c,
      cx,
      cy,
      cx + Math.cos(a) * radius,
      cy + Math.sin(a) * radius,
      'rgba(240,230,210,.28)'
    );
  }

  for (let r = 20; r < radius; r += 28) {
    c.beginPath();

    for (let a = 0; a <= Math.PI * 2 + 0.01; a += Math.PI / 6) {
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;

      if (a === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }

    c.closePath();
    c.stroke();
  }

  c.restore();
}

// =====================================
// CHRISTMAS & HOLIDAY HELPERS
// =====================================

function drawSnowflake(c, x, y, r, color = 'rgba(255,255,255,.82)') {
  c.save();
  c.translate(x, y);
  c.strokeStyle = color;
  c.lineWidth = Math.max(1, r * 0.14);
  c.lineCap = 'round';

  for (let i = 0; i < 6; i++) {
    c.save();
    c.rotate((i * Math.PI) / 3);
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, -r);
    c.moveTo(0, -r * 0.56);
    c.lineTo(-r * 0.28, -r * 0.78);
    c.moveTo(0, -r * 0.56);
    c.lineTo(r * 0.28, -r * 0.78);
    c.stroke();
    c.restore();
  }

  c.restore();
}

function drawHolly(c, x, y, scale = 1, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);

  const leaf = (dir) => {
    c.save();
    c.rotate(dir * 0.62);
    c.fillStyle = '#1D5E36';
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(dir * 9, -8, dir * 18, -3);
    c.quadraticCurveTo(dir * 13, 2, dir * 20, 7);
    c.quadraticCurveTo(dir * 8, 9, 0, 0);
    c.fill();
    c.strokeStyle = '#388753';
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(dir * 15, 1);
    c.stroke();
    c.restore();
  };

  leaf(-1);
  leaf(1);

  const berries = [
    [0, -2],
    [-4, 3],
    [4, 3]
  ];

  berries.forEach(([bx, by]) => {
    c.fillStyle = '#B8212A';
    c.beginPath();
    c.arc(bx, by, 3.6, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(255,255,255,.55)';
    c.beginPath();
    c.arc(bx - 1.1, by - 1.1, 1.1, 0, Math.PI * 2);
    c.fill();
  });

  c.restore();
}

function drawCandyBorder(c, w, h, thickness = 11) {
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.rect(thickness, thickness, w - thickness * 2, h - thickness * 2);
  c.clip('evenodd');

  c.fillStyle = '#FFF7EA';
  c.fillRect(0, 0, w, h);

  c.fillStyle = '#B52028';
  const step = 28;
  for (let i = -h; i < w + h; i += step) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + 13, 0);
    c.lineTo(i - h + 13, h);
    c.lineTo(i - h, h);
    c.closePath();
    c.fill();
  }

  c.fillStyle = '#1E5B34';
  for (let i = -h + 16; i < w + h; i += step * 2) {
    c.beginPath();
    c.moveTo(i, 0);
    c.lineTo(i + 5, 0);
    c.lineTo(i - h + 5, h);
    c.lineTo(i - h, h);
    c.closePath();
    c.fill();
  }

  c.restore();

  c.save();
  c.strokeStyle = 'rgba(217,178,94,.75)';
  c.lineWidth = 2;
  c.strokeRect(thickness + 1, thickness + 1, w - thickness * 2 - 2, h - thickness * 2 - 2);
  c.restore();
}

function drawPineCorner(c, x, y, flipX = 1) {
  c.save();
  c.translate(x, y);
  c.scale(flipX, 1);

  const needles = [
    [0, 0, 56, 12],
    [0, 2, 46, 28],
    [0, 4, 34, 42]
  ];

  needles.forEach(([x1, y1, x2, y2]) => {
    c.strokeStyle = '#194D2B';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();

    for (let t = 0.2; t <= 0.95; t += 0.18) {
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      c.strokeStyle = '#2A7343';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + 5, py - 9);
      c.moveTo(px, py);
      c.lineTo(px - 6, py + 7);
      c.stroke();
    }
  });

  drawHolly(c, 22, 18, 1.05, 0.25);
  c.restore();
}

function drawStringLights(c, w, yBase = 34, sag = 20) {
  c.save();
  c.strokeStyle = '#163822';
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(12, yBase - 6);
  c.quadraticCurveTo(w / 2, yBase + sag, w - 12, yBase - 6);
  c.stroke();

  const colors = ['#E63946', '#F4C95D', '#2D9E5B', '#FFF5D6'];
  const bulbs = Math.max(7, Math.floor(w / 62));

  for (let i = 1; i <= bulbs; i++) {
    const t = i / (bulbs + 1);
    const x = 12 + (w - 24) * t;
    const y = (1 - t) * (1 - t) * (yBase - 6) + 2 * (1 - t) * t * (yBase + sag) + t * t * (yBase - 6);
    const col = colors[(i - 1) % colors.length];

    const glow = c.createRadialGradient(x, y + 7, 1, x, y + 7, 17);
    glow.addColorStop(0, col);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.globalAlpha = 0.55;
    c.beginPath();
    c.arc(x, y + 7, 17, 0, Math.PI * 2);
    c.fill();

    c.globalAlpha = 1;
    c.fillStyle = '#2A231D';
    c.fillRect(x - 3, y - 1, 6, 5);

    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y + 8, 5, 7, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = 'rgba(255,255,255,.65)';
    c.beginPath();
    c.arc(x - 1.5, y + 6, 1.5, 0, Math.PI * 2);
    c.fill();
  }

  c.restore();
}

function drawOrnament(c, x, y, r, color, stringLen = 20) {
  c.save();
  line(c, x, y - stringLen, x, y - r, '#E6C67A', 1.6);

  c.fillStyle = '#D9B15F';
  c.fillRect(x - 4, y - r - 4, 8, 6);

  const grad = c.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
  grad.addColorStop(0, 'rgba(255,255,255,.55)');
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, '#1A0E0C');
  c.fillStyle = grad;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();

  c.restore();
}

function drawTartan(c, w, h) {
  c.fillStyle = '#F4EAD5';
  c.fillRect(0, 0, w, h);

  // Subtle green tartan bands
  c.save();
  for (let y = 0; y < h; y += 92) {
    c.fillStyle = 'rgba(24, 92, 52, 0.16)';
    c.fillRect(0, y, w, 24);
    c.fillStyle = 'rgba(170, 32, 38, 0.16)';
    c.fillRect(0, y + 44, w, 14);
    c.fillStyle = 'rgba(205, 162, 68, 0.25)';
    c.fillRect(0, y + 66, w, 3);
  }

  for (let x = 0; x < w; x += 92) {
    c.fillStyle = 'rgba(24, 92, 52, 0.14)';
    c.fillRect(x, 0, 24, h);
    c.fillStyle = 'rgba(170, 32, 38, 0.14)';
    c.fillRect(x + 44, 0, 14, h);
    c.fillStyle = 'rgba(205, 162, 68, 0.22)';
    c.fillRect(x + 66, 0, 3, h);
  }
  c.restore();

  drawNoise(c, w, h, '#FFFFFF', 260);
}

// =====================================
// THEME DECORATIONS
// =====================================

function drawThemeDecor(c, w, h, theme) {
  if (theme === 'xmas') {
    // Subtle pine-green diagonal weave over crimson
    c.save();
    for (let y = -w; y < h + w; y += 44) {
      line(c, 0, y, w, y + w, 'rgba(24,82,46,.22)', 8);
      line(c, 0, y + 18, w, y + w + 18, 'rgba(224,186,98,.11)', 2);
    }
    c.restore();

    drawCandyBorder(c, w, h, 10);
    drawStringLights(c, w, 32, 22);
    drawPineCorner(c, 16, 16, 1);
    drawPineCorner(c, w - 16, 16, -1);
    drawOrnament(c, 42, 130, 12, '#1F6B3C', 28);
    drawOrnament(c, w - 42, 138, 11, '#E0B04C', 36);

    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 24 : w - 24;
      const y = 180 + i * ((h - 320) / 12);
      drawSnowflake(c, side + (rand(i + 5) - 0.5) * 14, y, 6 + rand(i + 13) * 4, 'rgba(255,248,232,.55)');
    }
  }

  if (theme === 'xmasGreen') {
    drawNoise(c, w, h, '#F5E3B3', 320);

    // Double red-and-gold stitched holiday border
    c.save();
    c.strokeStyle = '#B8252E';
    c.lineWidth = 8;
    c.strokeRect(10, 10, w - 20, h - 20);
    c.strokeStyle = '#E5BE66';
    c.lineWidth = 2;
    c.setLineDash([7, 6]);
    roundedRect(c, 21, 21, w - 42, h - 42, 10);
    c.stroke();
    c.restore();

    drawStringLights(c, w, 34, 18);
    drawBow(c, 52, 54, 17, '#C42B34');
    drawBow(c, w - 52, 54, 17, '#C42B34');

    for (let i = 0; i < 14; i++) {
      const x = i % 2 === 0 ? 26 + rand(i + 4) * 10 : w - 26 - rand(i + 4) * 10;
      const y = 140 + i * ((h - 260) / 14);
      if (i % 3 === 0) {
        drawStar(c, x, y, 6 + rand(i + 8) * 3, '#F2CF78');
      } else {
        drawSnowflake(c, x, y, 6 + rand(i + 17) * 3, 'rgba(255,250,235,.55)');
      }
    }
  }

  if (theme === 'xmasPlaid') {
    drawCandyBorder(c, w, h, 8);
    drawPineCorner(c, 12, 12, 1);
    drawPineCorner(c, w - 12, 12, -1);

    c.save();
    c.fillStyle = '#9E1F26';
    c.font = 'bold 14px Georgia';
    c.textAlign = 'center';
    c.fillText('SEASON’S GREETINGS', w / 2, 46);
    line(c, w / 2 - 96, 56, w / 2 + 96, 56, '#1E5B34', 2);
    c.fillStyle = '#1E5B34';
    c.font = '10px Georgia';
    c.fillText('✦  WINTER EDITION  ✦', w / 2, 72);
    c.restore();

    for (let i = 0; i < 8; i++) {
      const x = i % 2 === 0 ? 24 : w - 24;
      const y = 170 + i * ((h - 320) / 8);
      drawHolly(c, x, y, 0.72, i % 2 ? -0.4 : 0.4);
    }
  }

  if (theme === 'denim') {
    // Fabric patch details.
    c.save();

    c.fillStyle = '#B67C52';
    roundedRect(c, w / 2 - 83, 25, 166, 48, 8);
    c.fill();

    c.strokeStyle = 'rgba(255,230,195,.7)';
    c.setLineDash([4, 4]);
    roundedRect(c, w / 2 - 76, 31, 152, 36, 5);
    c.stroke();

    c.setLineDash([]);
    c.fillStyle = '#472D26';
    c.font = 'bold 17px Georgia';
    c.textAlign = 'center';
    c.fillText('PHOTO CLUB', w / 2, 54);

    // Small fabric buttons.
    for (const x of [36, w - 36]) {
      c.fillStyle = '#C8A56F';
      c.beginPath();
      c.arc(x, 100, 12, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#6A5135';

      for (let i = 0; i < 4; i++) {
        c.beginPath();
        c.arc(x + (i % 2 ? 3 : -3), 97 + (i > 1 ? 5 : -2), 1.5, 0, Math.PI * 2);
        c.fill();
      }
    }

    c.restore();
  }

  if (theme === 'pink') {
    drawBow(c, 42, 52, 19, '#B75E7C');
    drawBow(c, w - 42, 52, 19, '#B75E7C');
    drawHeart(c, 32, 110, 12, '#D58AA4');
    drawHeart(c, w - 32, 110, 12, '#D58AA4');

    c.save();
    c.strokeStyle = 'rgba(255,255,255,.7)';
    c.lineWidth = 2;
    c.setLineDash([2, 5]);
    roundedRect(c, 14, 14, w - 28, h - 28, 14);
    c.stroke();
    c.restore();
  }

  if (theme === 'y2k') {
    drawGrid(c, w, h, '#FFFFFF');

    for (let i = 0; i < 14; i++) {
      drawStar(
        c,
        25 + rand(i + 9) * (w - 50),
        90 + rand(i + 19) * (h - 180),
        5 + rand(i + 29) * 8,
        i % 2 ? '#E9B9FF' : '#B9E9FF'
      );
    }
  }

  if (theme === 'botanical') {
    for (let i = 0; i < 12; i++) {
      const side = i % 2 === 0 ? 0 : w;
      const x = side + (i % 2 === 0 ? 25 : -25);
      const y = 100 + i * ((h - 200) / 12);

      drawLeaf(c, x, y, 20, side === 0 ? -0.6 : 3.7, '#79966D');
    }

    drawFlower(c, 34, 48, 12, '#D08C8C');
    drawFlower(c, w - 34, 48, 12, '#D08C8C');
  }

  if (theme === 'newspaper') {
    c.save();

    c.fillStyle = '#4B4034';
    c.font = 'bold 15px Georgia';
    c.textAlign = 'center';
    c.fillText('THE MEMORY TIMES', w / 2, 44);

    line(c, 24, 56, w - 24, 56, '#66584B', 2);

    c.font = '9px Georgia';
    c.fillText('SPECIAL EDITION  •  GOOD TIMES', w / 2, 70);

    c.restore();
  }

  if (theme === 'polaroid') {
    c.save();
    c.strokeStyle = 'rgba(0,0,0,.16)';
    c.lineWidth = 2;
    roundedRect(c, 12, 12, w - 24, h - 24, 3);
    c.stroke();
    c.restore();
  }

  if (theme === 'retro') {
    c.save();
    c.strokeStyle = 'rgba(92,48,37,.45)';
    c.lineWidth = 5;
    roundedRect(c, 12, 12, w - 24, h - 24, 10);
    c.stroke();

    for (let i = 0; i < 10; i++) {
      drawStar(c, 30 + i * ((w - 60) / 9), 90, 5, '#FFF0C2');
    }

    c.restore();
  }

  if (theme === 'web') {
    drawWeb(c, 0, 0, w, h);
  }

  if (theme === 'lavender') {
    drawFlower(c, 35, 52, 12, '#9C80B5');
    drawFlower(c, w - 35, 52, 12, '#9C80B5');
    drawStar(c, 28, 110, 7, '#F3E5FF');
    drawStar(c, w - 28, 110, 7, '#F3E5FF');
  }
}

// =====================================
// BACKGROUND
// =====================================

function drawBackground(c, w, h, theme) {
  if (theme === 'xmas') {
    const grad = c.createRadialGradient(
      w / 2, h * 0.25, 20,
      w / 2, h * 0.55, h * 0.85
    );
    grad.addColorStop(0, '#A8262E');
    grad.addColorStop(1, '#5F1116');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    drawNoise(c, w, h, '#FFF4E0', 220);
  } else if (theme === 'xmasGreen') {
    const grad = c.createRadialGradient(
      w / 2, h * 0.25, 20,
      w / 2, h * 0.55, h * 0.85
    );
    grad.addColorStop(0, '#245A3B');
    grad.addColorStop(1, '#0F2B1B');
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
  } else if (theme === 'xmasPlaid') {
    drawTartan(c, w, h);
  } else if (theme === 'denim') {
    drawDenim(c, w, h);
  } else if (theme === 'sepia') {
    drawPaper(c, w, h, '#C6A176', '#FFF0D8');
  } else if (theme === 'newspaper') {
    drawPaper(c, w, h, '#E8E1D0', '#FFFFFF');
  } else if (theme === 'web') {
    const gradient = c.createRadialGradient(
      w / 2, h * 0.35, 10,
      w / 2, h * 0.55, h * 0.8
    );

    gradient.addColorStop(0, '#A6303A');
    gradient.addColorStop(1, '#4A0C15');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
  } else if (theme === 'y2k') {
    const gradient = c.createLinearGradient(0, 0, w, h);
    gradient.addColorStop(0, '#30354D');
    gradient.addColorStop(0.5, '#695B84');
    gradient.addColorStop(1, '#252A3D');
    c.fillStyle = gradient;
    c.fillRect(0, 0, w, h);
  } else if (theme === 'retro') {
    c.fillStyle = '#E9A35C';
    c.fillRect(0, 0, w, h);
    drawNoise(c, w, h, '#FFF2C8', 350);
  } else {
    c.fillStyle = BG[theme] || BG.cream;
    c.fillRect(0, 0, w, h);

    if (theme === 'pink') {
      drawNoise(c, w, h, '#FFFFFF', 250);
    }

    if (theme === 'botanical') {
      drawNoise(c, w, h, '#FFFFFF', 350);
    }
  }

  drawThemeDecor(c, w, h, theme);
}

// =====================================
// PHOTO DRAWING
// =====================================

function drawPhoto(c, im, x, y, w, h, theme, frame) {
  if (!im) return;

  const iw = im.naturalWidth || im.width;
  const ih = im.naturalHeight || im.height;

  if (!iw || !ih) return;

  c.save();

  const isPolaroid = theme === 'polaroid' || frame === 'polaroid';
  const border = isPolaroid ? 12 : 7;
  const bottomChin = isPolaroid ? 38 : border;

  c.shadowColor = 'rgba(0,0,0,.32)';
  c.shadowBlur = 14;
  c.shadowOffsetY = 5;

  c.fillStyle =
    theme === 'black' ||
    theme === 'blue' ||
    theme === 'denim' ||
    theme === 'xmas' ||
    theme === 'xmasGreen'
      ? '#FAF5EB'
      : '#FFFFFF';

  roundedRect(
    c,
    x - border,
    y - border,
    w + border * 2,
    h + border + bottomChin,
    frame === 'torn' ? 1 : 4
  );

  c.fill();

  c.shadowColor = 'transparent';
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;

  c.beginPath();
  roundedRect(c, x, y, w, h, 2);
  c.clip();

  // Center crop while preserving image proportions.
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';

  c.drawImage(im, sx, sy, sw, sh, x, y, w, h);

  // Subtle diagonal glossy photobooth print sheen
  const sheen = c.createLinearGradient(x, y, x + w * 0.8, y + h * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,.09)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,.04)');
  c.fillStyle = sheen;
  c.fillRect(x, y, w, h);

  // Subtle inner photographic border
  c.strokeStyle = 'rgba(0,0,0,.18)';
  c.lineWidth = 1.5;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  c.restore();

  if (isPolaroid) {
    c.save();
    c.fillStyle = '#3A332B';
    c.font = 'italic 14px Georgia';
    c.textAlign = 'center';
    c.fillText('a little memory', x + w / 2, y + h + 25);
    c.restore();
  }

  if (frame === 'xmas') {
    drawHolly(c, x + 6, y + 2, 0.72, -0.35);
    drawHolly(c, x + w - 6, y + h - 2, 0.72, 2.75);
  }

  if (frame === 'stitched') {
    c.save();
    c.strokeStyle = theme === 'xmas' || theme === 'xmasGreen' ? '#E9C46A' : '#E8D5B7';
    c.lineWidth = 2;
    c.setLineDash([4, 4]);
    roundedRect(c, x - 4, y - 4, w + 8, h + 8, 4);
    c.stroke();
    c.restore();
  }

  if (frame === 'scrapbook') {
    c.save();

    c.fillStyle = 'rgba(230,205,159,.85)';
    c.translate(x + 32, y - 5);
    c.rotate(-0.16);
    c.fillRect(-26, -9, 52, 19);

    c.restore();
  }
}

// =====================================
// COUPLE SIDE-BY-SIDE PAIRED FRAME
// =====================================

function drawCoverHalf(c, im, dx, dy, dw, dh) {
  if (!im) return;
  const iw = im.naturalWidth || im.width;
  const ih = im.naturalHeight || im.height;
  if (!iw || !ih) return;

  c.save();
  c.beginPath();
  c.rect(dx, dy, dw, dh);
  c.clip();

  const scale = Math.max(dw / iw, dh / ih);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;

  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh);
  c.restore();
}

function drawDuoPhoto(c, imA, imB, x, y, w, h, theme, frame, showHeart = false) {
  if (!imA && !imB) return;

  c.save();

  const isPolaroid = theme === 'polaroid' || frame === 'polaroid';
  const border = isPolaroid ? 12 : 8;
  const bottomChin = isPolaroid ? 38 : border;

  c.shadowColor = 'rgba(0,0,0,.32)';
  c.shadowBlur = 14;
  c.shadowOffsetY = 5;

  c.fillStyle =
    theme === 'black' ||
    theme === 'blue' ||
    theme === 'denim' ||
    theme === 'xmas' ||
    theme === 'xmasGreen'
      ? '#FAF5EB'
      : '#FFFFFF';

  roundedRect(
    c,
    x - border,
    y - border,
    w + border * 2,
    h + border + bottomChin,
    frame === 'torn' ? 1 : 4
  );
  c.fill();

  c.shadowColor = 'transparent';
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;

  c.beginPath();
  roundedRect(c, x, y, w, h, 2);
  c.clip();

  const half = Math.floor(w / 2);
  drawCoverHalf(c, imA, x, y, half, h);
  drawCoverHalf(c, imB, x + half, y, w - half, h);

  // Subtle center seam where both cameras meet
  c.strokeStyle = 'rgba(255,255,255,.5)';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x + half, y);
  c.lineTo(x + half, y + h);
  c.stroke();

  // Subtle glossy print sheen
  const sheen = c.createLinearGradient(x, y, x + w * 0.75, y + h * 0.65);
  sheen.addColorStop(0, 'rgba(255,255,255,.08)');
  sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,.04)');
  c.fillStyle = sheen;
  c.fillRect(x, y, w, h);

  // Thin photographic inner border
  c.strokeStyle = 'rgba(0,0,0,.18)';
  c.lineWidth = 1.5;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  c.restore();

  if (showHeart) {
    drawHeart(
      c,
      x + w / 2,
      y + h - 14,
      9,
      theme === 'xmas' || theme === 'xmasGreen' ? '#F2CF78' : '#E63946'
    );
  }

  if (isPolaroid) {
    c.save();
    c.fillStyle = '#3A332B';
    c.font = 'italic 14px Georgia';
    c.textAlign = 'center';
    c.fillText('a little memory', x + w / 2, y + h + 25);
    c.restore();
  }

  if (frame === 'xmas') {
    drawHolly(c, x + 6, y + 2, 0.74, -0.35);
    drawHolly(c, x + w - 6, y + h - 2, 0.74, 2.75);
  }

  if (frame === 'stitched') {
    c.save();
    c.strokeStyle = theme === 'xmas' || theme === 'xmasGreen' ? '#E9C46A' : '#E8D5B7';
    c.lineWidth = 2;
    c.setLineDash([4, 4]);
    roundedRect(c, x - 4, y - 4, w + 8, h + 8, 4);
    c.stroke();
    c.restore();
  }

  if (frame === 'scrapbook') {
    c.save();
    c.fillStyle = 'rgba(230,205,159,.85)';
    c.translate(x + 34, y - 5);
    c.rotate(-0.16);
    c.fillRect(-26, -9, 52, 19);
    c.restore();
  }
}

// =====================================
// FRAME DECORATIONS
// =====================================

function drawTape(c, x, y, angle, color = 'rgba(226,191,132,.8)') {
  c.save();
  c.translate(x, y);
  c.rotate(angle);

  c.fillStyle = color;
  c.fillRect(-38, -11, 76, 22);

  c.strokeStyle = 'rgba(255,255,255,.25)';
  c.strokeRect(-38, -11, 76, 22);

  c.restore();
}

function drawStamp(c, cx, cy, r, subtitle) {
  c.save();

  c.strokeStyle = 'rgba(166,48,58,.8)';
  c.lineWidth = 3;
  c.setLineDash([4, 5]);

  c.beginPath();
  c.arc(cx, cy, r, 0, Math.PI * 2);
  c.stroke();

  c.setLineDash([]);
  c.fillStyle = '#A6303A';
  c.textAlign = 'center';
  c.font = 'bold 13px Georgia';
  c.fillText('MEMORIES', cx, cy - 4);

  c.font = '10px Georgia';
  c.fillText(subtitle || 'KEEPSAKE', cx, cy + 13);

  c.restore();
}

function drawFilmFrame(c, w, h, pad) {
  c.save();

  c.fillStyle = 'rgba(0,0,0,.65)';
  c.fillRect(0, 0, pad - 7, h);
  c.fillRect(w - pad + 7, 0, pad - 7, h);

  c.fillStyle = '#F4E8D2';

  for (let y = 14; y < h - 20; y += 46) {
    c.fillRect(9, y, 14, 20);
    c.fillRect(w - 23, y, 14, 20);
  }

  c.restore();
}

function drawStitchedBorder(c, w, h) {
  c.save();

  c.strokeStyle = '#E7C99D';
  c.lineWidth = 3;
  c.setLineDash([5, 5]);

  roundedRect(c, 14, 14, w - 28, h - 28, 12);
  c.stroke();

  c.restore();
}

function drawTornBorder(c, w, h) {
  c.save();

  c.strokeStyle = 'rgba(255,255,255,.85)';
  c.lineWidth = 5;
  c.setLineDash([3, 4]);

  c.strokeRect(10, 10, w - 20, h - 20);

  c.restore();
}

// =====================================
// TEXT FITTING
// =====================================

function fitText(c, text, maxWidth, originalSize, font) {
  let size = originalSize;

  while (size > 10) {
    c.font = `${size}px ${font}`;

    if (c.measureText(text).width <= maxWidth) break;

    size -= 2;
  }

  return size;
}

// =====================================
// MAIN STRIP RENDERER
// =====================================

/*
  imgs: selected photo canvases or image objects.

  Options:
  {
    theme,
    frame,
    caption,
    date,
    dateFmt,
    font,
    hearts,
    photoWidth,
    photoHeight,
    photoGap,
    stripWidth
  }
*/

export function renderStrip(cv, imgs, o = {}) {
  if (!cv || !Array.isArray(imgs) || imgs.length === 0) {
    throw new Error('No photos available to render.');
  }

  const theme = BG[o.theme] ? o.theme : 'cream';
  const validFrames = FRAMES.map(item => item[0]);
  const frame = validFrames.includes(o.frame) ? o.frame : 'classic';
  const isPolaroid = theme === 'polaroid' || frame === 'polaroid';

  const names = Array.isArray(o.names)
    ? o.names.map(n => String(n || '').trim())
    : [];
  const hasTwoNames = names.length >= 2 && (names[0] || names[1]);

  let layout = o.layout || (imgs.length === 8 ? 'duo' : 'vertical');
  if (layout !== 'grid' && layout !== 'woven' && layout !== 'vertical' && layout !== 'duo') {
    layout = 'vertical';
  }
  if (layout === 'grid' && imgs.length < 2) {
    layout = 'vertical';
  }
  if (layout === 'duo' && imgs.length !== 8) {
    layout = imgs.length >= 2 ? 'grid' : 'vertical';
  }

  // Ordered photos for woven 1x8 interleaving
  let orderedImgs = imgs;
  if (layout === 'woven' && imgs.length === 8) {
    orderedImgs = [];
    for (let i = 0; i < 4; i++) {
      orderedImgs.push(imgs[i], imgs[i + 4]);
    }
  }

  const hasHeader =
    [
      'xmas',
      'xmasGreen',
      'xmasPlaid',
      'denim',
      'newspaper',
      'pink',
      'lavender',
      'retro',
      'botanical'
    ].includes(theme) ||
    frame === 'xmas' ||
    frame === 'taped';

  const isDuo = layout === 'duo';
  const cols = layout === 'grid' ? 2 : 1;
  const rows = isDuo ? 4 : Math.ceil(orderedImgs.length / cols);

  const w = layout === 'grid'
    ? Math.max(480, Number(o.stripWidth) || 760)
    : isDuo
      ? Math.max(520, Number(o.stripWidth) || 680)
      : Math.max(320, Number(o.stripWidth) || 544);

  const pad = (layout === 'grid' || isDuo) ? 44 : 48;
  const colGap = 28;
  const pw = layout === 'grid'
    ? Math.floor((w - pad * 2 - colGap) / 2)
    : isDuo
      ? w - pad * 2
      : Math.min(Number(o.photoWidth) || 448, w - pad * 2);
  const ph = layout === 'grid'
    ? (Number(o.photoHeight) || Math.round(pw * 0.85))
    : isDuo
      ? (Number(o.photoHeight) || 320)
      : (Number(o.photoHeight) || Math.round(pw * 0.78));

  const baseGap = Number(o.photoGap) || (layout === 'grid' ? 22 : isDuo ? 26 : 24);
  const gap = isPolaroid ? Math.max(baseGap, isDuo ? 58 : 56) : baseGap;

  let topPad = hasHeader ? 108 : 52;
  if ((layout === 'grid' || isDuo) && hasTwoNames) {
    topPad += 28;
  }

  const bottomPad = isPolaroid ? 50 : 28;
  const foot = hasTwoNames ? 210 : 190;

  const h =
    topPad +
    rows * ph +
    (rows - 1) * gap +
    bottomPad +
    foot;

  cv.width = w;
  cv.height = h;

  const c = cv.getContext('2d');

  if (!c) {
    throw new Error('Canvas context unavailable.');
  }

  c.clearRect(0, 0, w, h);
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';

  // Background.
  drawBackground(c, w, h, theme);

  // Subtle photographic paper grain across the whole strip
  drawNoise(c, w, h, 'rgba(255,255,255,.35)', layout === 'grid' ? 260 : 180);

  // Main frame.
  if (frame === 'xmas' && theme !== 'xmas' && theme !== 'xmasPlaid') {
    drawCandyBorder(c, w, h, 10);
    drawStringLights(c, w, 32, 20);
  } else if (frame === 'xmas') {
    drawStringLights(c, w, 32, 20);
  }

  if (frame === 'film') {
    drawFilmFrame(c, w, h, pad);
  }

  if (frame === 'stitched') {
    drawStitchedBorder(c, w, h);
  }

  if (frame === 'torn') {
    drawTornBorder(c, w, h);
  }

  // Partner column headers for 2x4 grid and duo side-by-side layouts
  const textColor = COLORS[theme] || COLORS.cream;
  if ((layout === 'grid' || isDuo) && hasTwoNames) {
    c.save();
    c.font = `italic bold 16px ${FONTS.serif}`;
    c.fillStyle = textColor;
    c.textAlign = 'center';
    c.globalAlpha = 0.92;
    const labelY = topPad - 18;
    const leftCX = isDuo ? pad + pw / 4 : pad + pw / 2;
    const rightCX = isDuo ? pad + (pw * 3) / 4 : pad + pw + colGap + pw / 2;
    c.fillText(names[0] || 'Partner 1', leftCX, labelY);
    c.fillText(names[1] || 'Partner 2', rightCX, labelY);
    drawHeart(c, w / 2, labelY - 4, 8, theme === 'xmas' || theme === 'xmasGreen' ? '#F2CF78' : '#A6303A');
    c.restore();
  }

  // Photos.
  const singleX = (w - pw) / 2;

  if (isDuo) {
    for (let row = 0; row < 4; row++) {
      const py = topPad + row * (ph + gap);
      drawDuoPhoto(c, imgs[row], imgs[row + 4], singleX, py, pw, ph, theme, frame, Boolean(o.hearts));

      if (frame === 'film') {
        c.save();
        c.fillStyle = '#F4E8D2';
        c.font = 'bold 13px Georgia';
        c.textAlign = 'center';
        c.fillText(String(row + 1).padStart(2, '0'), pad / 2, py + 30);
        c.restore();
      }

      if (frame === 'scrapbook') {
        drawTape(c, singleX + 34, py - 3, -0.2);
        drawTape(c, singleX + pw - 34, py - 3, 0.2);
      }
    }
  } else {
    orderedImgs.forEach((im, index) => {
      const col = layout === 'grid'
        ? (orderedImgs.length === 8 ? (index < 4 ? 0 : 1) : index % 2)
        : 0;
      const row = layout === 'grid'
        ? (orderedImgs.length === 8 ? index % 4 : Math.floor(index / 2))
        : index;

      const px = layout === 'grid' ? pad + col * (pw + colGap) : singleX;
      const py = topPad + row * (ph + gap);

      drawPhoto(c, im, px, py, pw, ph, theme, frame);

      if (frame === 'film' && col === 0) {
        c.save();
        c.fillStyle = '#F4E8D2';
        c.font = 'bold 13px Georgia';
        c.textAlign = 'center';
        c.fillText(String(row + 1).padStart(2, '0'), pad / 2, py + 30);
        c.restore();
      }

      if (frame === 'scrapbook') {
        drawTape(c, px + 34, py - 3, -0.2);
        drawTape(c, px + pw - 34, py - 3, 0.2);
      }
    });
  }

  // Top tape anchored cleanly above first row
  if (frame === 'taped') {
    const tx = layout === 'grid' ? pad : singleX;
    const tw = layout === 'grid' ? w - pad * 2 : pw;
    drawTape(c, tx + 35, topPad - 10, -0.45);
    drawTape(c, tx + tw - 35, topPad - 10, 0.45);
  }

  // Footer.
  const footerY = h - foot;
  const font = FONTS[o.font] || FONTS.typewriter;

  const date = fmtDate(o.date, o.dateFmt);
  const caption = String(o.caption || '').trim();

  if (frame === 'stamped') {
    drawStamp(
      c,
      w - 100,
      footerY + 110,
      45,
      date
    );
  }

  // Footer title.
  c.save();

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.fillStyle = textColor;

  let title = 'PHOTO MEMORIES';

  if (theme === 'xmas') title = 'MERRY CHRISTMAS';
  if (theme === 'xmasGreen') title = 'COZY CHRISTMAS';
  if (theme === 'xmasPlaid') title = 'WARMEST WISHES';
  if (theme === 'denim') title = 'LITTLE MOMENTS';
  if (theme === 'pink') title = 'SWEET MEMORIES';
  if (theme === 'y2k') title = 'GOOD TIMES';
  if (theme === 'botanical') title = 'GROWING MEMORIES';
  if (theme === 'newspaper') title = 'SPECIAL EDITION';
  if (theme === 'polaroid') title = 'CAPTURED MOMENTS';
  if (theme === 'retro') title = 'THE GOOD OLD DAYS';

  const titleFont = theme === 'y2k'
    ? FONTS.bold
    : FONTS.typewriter;

  c.font = `bold 27px ${titleFont}`;
  c.fillText(title, w / 2, footerY + 46);

  let cursorY = footerY + 84;

  // Couple names line in footer
  if (hasTwoNames) {
    const label = `${names[0] || 'You'}  ♥  ${names[1] || 'Partner'}`;
    const nSize = fitText(c, label, w - 96, 20, FONTS.serif);
    c.font = `italic bold ${nSize}px ${FONTS.serif}`;
    c.fillStyle = theme === 'xmas' || theme === 'xmasGreen' ? '#F3D283' : textColor;
    c.fillText(label, w / 2, cursorY, w - 80);
    cursorY += 32;
  }

  // Caption.
  const subtitle = caption || date;

  if (subtitle) {
    const fontSize = fitText(
      c,
      subtitle,
      w - 100,
      hasTwoNames ? 22 : 25,
      font
    );

    c.font = `italic ${fontSize}px ${font}`;
    c.fillStyle = textColor;

    c.fillText(
      subtitle,
      w / 2,
      cursorY,
      w - 80
    );
    cursorY += 30;
  }

  // Date.
  if (caption && date && frame !== 'stamped') {
    c.font = `15px ${FONTS.serif}`;
    c.fillStyle = textColor;
    c.globalAlpha = 0.78;

    c.fillText(
      date,
      w / 2,
      cursorY
    );
  }

  c.globalAlpha = 1;

  // Theme-specific footer decoration.
  const ornamentY = h - 32;
  if (theme === 'xmas' || theme === 'xmasPlaid') {
    drawHolly(c, w / 2, ornamentY - 2, 1.05, 0);
  } else if (theme === 'xmasGreen') {
    drawStar(c, w / 2 - 44, ornamentY - 3, 7, '#F2CF78');
    drawHolly(c, w / 2, ornamentY - 2, 0.95, 0);
    drawStar(c, w / 2 + 44, ornamentY - 3, 7, '#F2CF78');
  } else if (theme === 'denim') {
    c.fillStyle = '#E5C89D';
    c.font = 'bold 12px Georgia';
    c.fillText('✦  EST. GOOD TIMES  ✦', w / 2, ornamentY);
  } else if (theme === 'pink') {
    drawBow(c, w / 2, ornamentY - 6, 14, '#B75E7C');
  } else if (theme === 'botanical') {
    drawLeaf(c, w / 2 - 35, ornamentY - 4, 18, -0.3, '#79966D');
    drawLeaf(c, w / 2 + 10, ornamentY - 4, 18, 3.3, '#79966D');
  } else if (theme === 'y2k') {
    drawStar(c, w / 2, ornamentY - 4, 10, '#DCC4FF');
  } else {
    c.font = '12px Georgia';
    c.globalAlpha = 0.65;
    c.fillText('KEEP THIS MEMORY', w / 2, ornamentY);
  }

  c.restore();

  // Optional snowflakes & holly overlay (works on ANY theme!)
  if (o.snow) {
    const lightBg = ['cream', 'white', 'polaroid', 'pink', 'botanical', 'newspaper', 'xmasPlaid', 'lavender'].includes(theme);
    const flakeColor = lightBg ? 'rgba(166,48,58,.42)' : 'rgba(255,252,240,.78)';
    const flakes = layout === 'grid' ? 22 : 16;

    for (let i = 0; i < flakes; i++) {
      const side = i % 2 === 0 ? 18 + rand(i + 31) * 20 : w - 18 - rand(i + 31) * 20;
      const fy = 40 + rand(i + 57) * (h - 80);
      drawSnowflake(c, side, fy, 6 + rand(i + 73) * 5, flakeColor);
    }

    drawHolly(c, 34, footerY + 34, 0.85, -0.25);
    drawHolly(c, w - 34, footerY + 34, 0.85, 0.25);
  }

  // Optional hearts.
  if (o.hearts) {
    const color =
      theme === 'cream' ||
      theme === 'white' ||
      theme === 'polaroid' ||
      theme === 'xmasPlaid'
        ? '#A6303A'
        : '#F2CF78';

    drawHeart(c, pad + 20, footerY + 40, 14, color);
    drawHeart(c, w - pad - 20, footerY + 40, 14, color);
  }

  return cv;
}
