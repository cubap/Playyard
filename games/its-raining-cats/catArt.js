// Articulated 2.5D/3D-yaw kawaii "Cat Game"-style renderer for all 24 cats + matching parachutes!
// Features:
// - Open-seam U-shaped limbs that connect organically into the torso (no detached oval seams)
// - Open head-to-neck blend on walking pose so the head flows cleanly into the chest
// - Continuous 3D horizontal yaw (-1..+1) wrapping eyes, face, ears, belly, stripes & tail
// - Unified stroke weight shared evenly across cats, harness strings, and scalloped parachutes

const INK = '#3B2118';

// Split-the-difference ink ratio between previous thick cat strokes (0.082) & thin raster chutes (0.042)
export function getUnifiedInkWidth(radius) {
  return Math.max(1.8, radius * 0.062);
}

// Safe rounded-rectangle path helper (compatible with older Kindle Fire Silk WebViews)
function rrect(ctx, x, y, w, h, rad) {
  const r = Math.min(rad, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Visual palette & accessory blueprint for each of the 24 cat breeds
export const CAT_PALETTES = {
  tabby:    { fur: '#F7A24C', shade: '#DE7F2B', belly: '#FFF2D6', earInner: '#FFA9B5', eye: '#6B3E26', pattern: 'tabby', stripe: '#C9661E' },
  tuxedo:   { fur: '#3A363D', shade: '#242128', belly: '#FFFFFF', paw: '#FFFFFF', earInner: '#F59CAE', eye: '#D99B26', pattern: 'tuxedo' },
  calico:   { fur: '#FFF7EC', shade: '#EFE0CB', belly: '#FFFFFF', earInner: '#FFA9B5', eye: '#5C371E', pattern: 'calico', patchA: '#F59B42', patchB: '#5B392A' },
  persian:  { fur: '#FFF8F2', shade: '#EEDFD5', belly: '#FFFFFF', earInner: '#FFB3C1', eye: '#4EA8DE', fluffy: true, accessory: 'pinkBow' },

  mochi:    { fur: '#FAF0DE', shade: '#E7D5B9', belly: '#FFF9EE', paw: '#5E3D2E', earTip: '#5E3D2E', earInner: '#E8A2A8', eye: '#3B82C4', pattern: 'siamese', mask: '#5E3D2E' },
  smokey:   { fur: '#8E9DB2', shade: '#6E7D94', belly: '#B8C5D6', earInner: '#F2A2B0', eye: '#E5A324', accessory: 'scarf' },
  oreo:     { fur: '#FFFFFF', shade: '#E6E2DC', belly: '#FFFFFF', earInner: '#FFA8B6', eye: '#4D3222', pattern: 'cow', patchA: '#2E2B33' },
  cinnamon: { fur: '#E69F63', shade: '#C97F43', belly: '#FDE8CC', earInner: '#FFB0BA', eye: '#5E341B', pattern: 'tabby', stripe: '#A85C28', curledEars: true, accessory: 'bellCollar' },

  peaches:  { fur: '#FFD2B5', shade: '#F2B28D', belly: '#FFF3E6', earInner: '#FF9BAE', eye: '#5C3420', accessory: 'blossom' },
  boba:     { fur: '#DFBE9B', shade: '#C49F7A', belly: '#F5E1C8', earInner: '#F5A3AE', eye: '#4A2B18', pattern: 'boba', accessory: 'straw' },
  berry:    { fur: '#F9A1B2', shade: '#E57A90', belly: '#FFD6DF', earInner: '#FF7C98', eye: '#542B22', pattern: 'strawberry', accessory: 'yellowBow' },
  pancake:  { fur: '#F2BA6D', shade: '#D99B48', belly: '#FCE4B8', earInner: '#F7A49A', eye: '#4D2B18', accessory: 'pancakeButter' },

  duchess:  { fur: '#E4D4F4', shade: '#C8B2DE', belly: '#F7F0FF', earInner: '#FFB5C8', eye: '#5D3566', fluffy: true, accessory: 'crownPearls' },
  whiskers: { fur: '#C4C8D0', shade: '#9FA5B2', belly: '#EAECEF', earInner: '#F2A2B0', eye: '#D99926', pattern: 'tabby', stripe: '#7E8594', accessory: 'topHat' },
  bella:    { fur: '#FFF4E6', shade: '#EBD9C3', belly: '#FFFFFF', earInner: '#FFADC0', eye: '#5E3824', fluffy: true, accessory: 'ballet' },
  noodle:   { fur: '#FFFFFF', shade: '#E8DFD5', belly: '#FFFFFF', earInner: '#FFA9B5', eye: '#52301C', pattern: 'orangeSpots', patchA: '#F59D45', accessory: 'chef' },

  pirate:   { fur: '#F4A050', shade: '#D67B2B', belly: '#FFEED4', earInner: '#FFA4B0', eye: '#6B3D1A', pattern: 'tabby', stripe: '#BE5C1C', accessory: 'pirate' },
  astro:    { fur: '#F7FBFF', shade: '#D9E6F2', belly: '#FFFFFF', earInner: '#FFAEC0', eye: '#2E77B8', accessory: 'astro' },
  ninja:    { fur: '#333038', shade: '#1E1C22', belly: '#47434E', earInner: '#D67C8B', eye: '#F2B830', accessory: 'ninja' },
  sherlock: { fur: '#B88D66', shade: '#966C48', belly: '#E6CEB5', earInner: '#E89EA6', eye: '#4D2C16', pattern: 'tabby', stripe: '#7A5030', accessory: 'detective' },

  merlin:   { fur: '#846FB3', shade: '#645094', belly: '#B3A1DB', earInner: '#EAA0BA', eye: '#F2B632', accessory: 'wizard' },
  sunny:    { fur: '#FFD175', shade: '#E8B04B', belly: '#FFF2CC', earInner: '#FFA8AD', eye: '#5E3418', pattern: 'tabby', stripe: '#D98C2B', accessory: 'lionMane' },
  angel:    { fur: '#FFFFFF', shade: '#E6ECF5', belly: '#FFFFFF', earInner: '#FFB6C6', eye: '#5C3A21', fluffy: true, accessory: 'angel' },
  galaxy:   { fur: '#53458A', shade: '#332763', belly: '#7566B5', earInner: '#C98BB8', eye: '#F7C143', pattern: 'galaxy', accessory: 'moonMark' },

  // Level 1 — Sunlit Meadow rewards
  daisy:     { fur: '#FFF4C8', shade: '#ECD691', belly: '#FFFFFF', earInner: '#FFB3C1', eye: '#5C3A1E', accessory: 'daisyFlower' },
  clover:    { fur: '#C8EDD1', shade: '#9DD1AA', belly: '#F2FFF5', earInner: '#FFA8B6', eye: '#2E6B3E', pattern: 'tabby', stripe: '#69AD7A', accessory: 'meadowBandana' },
  honeybee:  { fur: '#FFD84D', shade: '#E0B424', belly: '#FFF6C8', earInner: '#FFA49E', eye: '#3B2118', pattern: 'tabby', stripe: '#3B2118' },
  pippin:    { fur: '#E87A3E', shade: '#C45B24', belly: '#FFF6E8', paw: '#4A2B1D', earTip: '#4A2B1D', earInner: '#FFB0B5', eye: '#5C3216', pattern: 'tuxedo' },

  // Level 2 — Breezy Beach rewards
  'coral-cat': { fur: '#FF8A80', shade: '#DF645C', belly: '#FFEBE8', earInner: '#FFC2CC', eye: '#2A7A8C', accessory: 'hibiscus' },
  splash:      { fur: '#68D2F5', shade: '#41B0D9', belly: '#E6FAFF', earInner: '#FFB0C4', eye: '#1D4E78', accessory: 'sunglasses' },
  sandy:       { fur: '#F5D69E', shade: '#D9B472', belly: '#FFF7E6', earInner: '#FFA8B4', eye: '#3B78A8', accessory: 'sailorCap' },
  coco:        { fur: '#8C5E3C', shade: '#6B4226', belly: '#FFF6EB', earInner: '#F0A1A8', eye: '#3D2212', pattern: 'tuxedo', accessory: 'shellCollar' },

  // Level 3 — Autumn Rooftops rewards
  maple:    { fur: '#E06834', shade: '#BA4B1E', belly: '#FFE9D2', earInner: '#FFA69E', eye: '#592B14', pattern: 'tabby', stripe: '#9C3210', accessory: 'maplePin' },
  acorn:    { fur: '#A8764B', shade: '#855832', belly: '#F2DEC8', earInner: '#E89FA6', eye: '#472814', accessory: 'beret' },
  soot:     { fur: '#44404A', shade: '#2A2730', belly: '#635E6B', earInner: '#D6899A', eye: '#FFB830', fluffy: true, accessory: 'scarf' },
  pumpkin:  { fur: '#FF8C2B', shade: '#D96B14', belly: '#FFE2B5', earInner: '#FFA594', eye: '#4D2812', pattern: 'tabby', stripe: '#C9540E', accessory: 'pumpkinStem' },

  // Level 4 — Rainy Neon Alley rewards
  puddle:   { fur: '#85B8F2', shade: '#5D93D4', belly: '#EBF5FF', earInner: '#FFB0C4', eye: '#2C4D7A', accessory: 'rainHat' },
  neon:     { fur: '#232645', shade: '#15172E', belly: '#3B4275', earInner: '#FF5CA8', eye: '#4DF7FF', accessory: 'neonCollar' },
  lantern:  { fur: '#F25C4A', shade: '#CC3E2E', belly: '#FFE599', earInner: '#FFAD99', eye: '#FFE066', accessory: 'bellCollar' },
  stormy:   { fur: '#8A84B8', shade: '#666094', belly: '#D8D4F2', earInner: '#E6A0C4', eye: '#FFD84D', accessory: 'lightningMark' },

  // Level 5 — Starry Cloud Kingdom rewards
  nebula:   { fur: '#C46EC9', shade: '#9948A1', belly: '#FBD6FF', earInner: '#FFB3DC', eye: '#FFE066', pattern: 'galaxy' },
  comet:    { fur: '#7CE4F5', shade: '#4EC2D9', belly: '#EBFCFF', earInner: '#FFB8D2', eye: '#2D5894', accessory: 'starCrown' },
  luna:     { fur: '#EAEAF5', shade: '#C9CBE0', belly: '#FFFFFF', earInner: '#FFB8D2', eye: '#5E4B9E', fluffy: true, accessory: 'moonMark' },
  nova:     { fur: '#FFD460', shade: '#E0A82E', belly: '#FFF8D6', earInner: '#FFA8BE', eye: '#6C3FC5', fluffy: true, accessory: 'angel' }
};

function getPalette(breedId) {
  return CAT_PALETTES[breedId] || CAT_PALETTES.tabby;
}

// =========================================================================
// OPEN-SEAM CONNECTED LIMB (U-shaped stroke leaving shoulder/hip open!)
// Flows organically out of the torso instead of looking like a closed oval!
// =========================================================================
function drawConnectedLimb(ctx, x, y, angle, len, width, fillColor, inkW, showBeans = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const hw = width * 0.5;
  const rootOverlap = len * 0.14; // extends slightly into torso so fill never gaps
  const straightEnd = Math.max(len * 0.48, len - hw);

  // 1. Fill full closed U-pill (including subtle root overlap inside torso)
  ctx.fillStyle = fillColor;
  ctx.beginPath();
  ctx.moveTo(-hw, -rootOverlap);
  ctx.lineTo(-hw, straightEnd);
  ctx.quadraticCurveTo(-hw, len, 0, len);
  ctx.quadraticCurveTo(hw, len, hw, straightEnd);
  ctx.lineTo(hw, -rootOverlap);
  ctx.closePath();
  ctx.fill();

  // 2. Stroke ONLY the open U-contour (left edge -> rounded paw tip -> right edge)
  // Leaving the top open so the limb connects seamlessly into the body!
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-hw, len * 0.06);
  ctx.lineTo(-hw, straightEnd);
  ctx.quadraticCurveTo(-hw, len, 0, len);
  ctx.quadraticCurveTo(hw, len, hw, straightEnd);
  ctx.lineTo(hw, len * 0.06);
  ctx.stroke();

  if (showBeans) {
    ctx.fillStyle = '#FFA4B6';
    ctx.beginPath();
    ctx.ellipse(0, len * 0.72, hw * 0.44, hw * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * hw * 0.38, len * 0.48 - Math.abs(i) * 1.1, hw * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// =========================================================================
// EXPRESSIVE CURVED CAT TAIL (supports left/right flip for 3D yaw!)
// =========================================================================
function drawTail(ctx, x, y, r, sway, pal, inkW, dir = 1, puff = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);

  const thick = (pal.fluffy || puff ? 0.30 : 0.21) * r;
  const len = r * 0.90;
  const tipX = len * 0.76 + Math.sin(sway) * r * 0.16;
  const tipY = -len * 0.66 + Math.cos(sway) * r * 0.12;
  const cpX = len * 0.70;
  const cpY = len * 0.08;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = thick + inkW * 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
  ctx.stroke();

  ctx.strokeStyle = pal.fur;
  ctx.lineWidth = thick;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(cpX, cpY, tipX, tipY);
  ctx.stroke();

  if (pal.pattern === 'siamese') {
    ctx.strokeStyle = pal.mask;
    ctx.lineWidth = thick * 0.96;
    ctx.beginPath();
    ctx.moveTo(tipX * 0.72, tipY * 0.65);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
  } else if (pal.pattern === 'tabby' && pal.stripe) {
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = Math.max(1.8, r * 0.075);
    ctx.beginPath();
    ctx.moveTo(cpX * 0.54, cpY * 0.20);
    ctx.lineTo(cpX * 0.76, -r * 0.06);
    ctx.moveTo(tipX * 0.74, tipY * 0.50);
    ctx.lineTo(tipX * 0.94, tipY * 0.72);
    ctx.stroke();
  } else if (pal.pattern === 'galaxy') {
    ctx.fillStyle = '#FFE47A';
    ctx.beginPath();
    ctx.arc(tipX * 0.84, tipY * 0.72, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// =========================================================================
// 3D-YAW EXPRESSIVE HEAD (with optional open neck gap for walking!)
// yaw: -1 (turned strongly left) .. 0 (front) .. +1 (turned strongly right)
// =========================================================================
function drawHead(ctx, hx, hy, r, pal, inkW, expr, nowSec, catSeed = 0, { yaw = 0, openNeck = false } = {}) {
  ctx.save();
  ctx.translate(hx, hy);

  const clampedYaw = Math.max(-0.92, Math.min(0.92, yaw));
  const absYaw = Math.abs(clampedYaw);
  const cosYaw = Math.cos(clampedYaw * 1.18);
  const headRx = r * (0.72 - absYaw * 0.05);
  const headRy = r * 0.60;
  const faceShiftX = clampedYaw * headRx * 0.68;

  // Lion mane behind head for Sunny
  if (pal.accessory === 'lionMane') {
    ctx.save();
    ctx.fillStyle = '#F28F3B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW;
    const petals = 12;
    ctx.beginPath();
    for (let i = 0; i < petals; i++) {
      const a0 = (i / petals) * Math.PI * 2;
      const aMid = ((i + 0.5) / petals) * Math.PI * 2;
      const a1 = ((i + 1) / petals) * Math.PI * 2;
      const rx0 = headRx * 1.15;
      const ry0 = headRy * 1.18;
      const rxPeak = headRx * 1.38;
      const ryPeak = headRy * 1.42;
      if (i === 0) ctx.moveTo(Math.cos(a0) * rx0, Math.sin(a0) * ry0);
      ctx.quadraticCurveTo(Math.cos(aMid) * rxPeak, Math.sin(aMid) * ryPeak, Math.cos(a1) * rx0, Math.sin(a1) * ry0);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Halo floating above head for Angel
  if (pal.accessory === 'angel') {
    ctx.save();
    const bob = Math.sin(nowSec * 4 + catSeed) * r * 0.04;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 2.1;
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 1.48 + bob, headRx * 0.48, headRy * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#FFE46B';
    ctx.lineWidth = inkW * 1.2;
    ctx.stroke();
    ctx.restore();
  }

  // Ears positioned around the 3D sphere of the head!
  const drawEar = (side) => {
    // Project ear around top of head using yaw
    const baseAngle = side * 0.62;
    const projX = Math.sin(baseAngle + clampedYaw * 0.95) * headRx * 0.88;
    const depth = Math.cos(baseAngle + clampedYaw * 0.95);
    const earScale = 0.72 + 0.28 * Math.max(0.2, depth);
    const tipLean = side * (pal.curledEars ? 0.16 : 0.28) + clampedYaw * 0.22;

    ctx.save();
    ctx.translate(projX, -headRy * 0.72);
    ctx.scale(earScale, earScale);

    const earFill =
      pal.earTip ||
      (pal.pattern === 'calico' && side < 0
        ? pal.patchA
        : pal.pattern === 'calico' && side > 0
          ? pal.patchB
          : pal.pattern === 'cow' && side > 0
            ? pal.patchA
            : pal.fur);

    ctx.fillStyle = earFill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW / earScale;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.24, headRy * 0.16);
    ctx.quadraticCurveTo(tipLean * headRx, -headRy * (pal.curledEars ? 0.50 : 0.64), headRx * 0.24, headRy * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft pink inner ear (fades naturally when ear turns into rear profile)
    if (depth > 0.15) {
      ctx.fillStyle = pal.earInner || '#FFA9B5';
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.12, headRy * 0.14);
      ctx.quadraticCurveTo(tipLean * headRx * 0.85, -headRy * 0.36, headRx * 0.12, headRy * 0.18);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  };

  // Draw far ear first, near ear second
  if (clampedYaw < 0) {
    drawEar(-1);
    drawEar(1);
  } else {
    drawEar(1);
    drawEar(-1);
  }

  // Main head fill + clipped markings & wrapped face
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.fur;
  ctx.fill();

  ctx.save();
  ctx.clip();

  // Cel-shaded shadow crescent shifting slightly opposite yaw
  ctx.fillStyle = pal.shade;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.ellipse(headRx * (0.14 - clampedYaw * 0.18), headRy * 0.26, headRx * 0.96, headRy * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pal.fur;
  ctx.beginPath();
  ctx.ellipse(headRx * (-0.04 - clampedYaw * 0.10), -headRy * 0.08, headRx * 0.94, headRy * 0.86, 0, 0, Math.PI * 2);
  ctx.fill();

  // Head coat patterns wrapped horizontally by faceShiftX!
  if (pal.pattern === 'tuxedo') {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(faceShiftX, -headRy * 0.18);
    ctx.quadraticCurveTo(faceShiftX - headRx * 0.72 * cosYaw, headRy * 0.25, faceShiftX - headRx * 0.65 * cosYaw, headRy * 1.05);
    ctx.lineTo(faceShiftX + headRx * 0.65 * cosYaw, headRy * 1.05);
    ctx.quadraticCurveTo(faceShiftX + headRx * 0.72 * cosYaw, headRy * 0.25, faceShiftX, -headRy * 0.18);
    ctx.fill();
  } else if (pal.pattern === 'calico') {
    ctx.fillStyle = pal.patchA;
    ctx.beginPath();
    ctx.arc(faceShiftX - headRx * 0.58 * cosYaw, -headRy * 0.35, headRx * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.patchB;
    ctx.beginPath();
    ctx.arc(faceShiftX + headRx * 0.58 * cosYaw, -headRy * 0.42, headRx * 0.46, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.pattern === 'cow') {
    ctx.fillStyle = pal.patchA;
    ctx.beginPath();
    ctx.arc(faceShiftX + headRx * 0.56 * cosYaw, -headRy * 0.38, headRx * 0.52, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.pattern === 'orangeSpots') {
    ctx.fillStyle = pal.patchA;
    ctx.beginPath();
    ctx.arc(faceShiftX - headRx * 0.55 * cosYaw, -headRy * 0.42, headRx * 0.48, 0, Math.PI * 2);
    ctx.arc(faceShiftX + headRx * 0.55 * cosYaw, -headRy * 0.42, headRx * 0.44, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.pattern === 'siamese') {
    const maskGrad = ctx.createRadialGradient(faceShiftX, headRy * 0.08, headRx * 0.08, faceShiftX, headRy * 0.08, headRx * 0.62);
    maskGrad.addColorStop(0, pal.mask);
    maskGrad.addColorStop(0.7, pal.mask);
    maskGrad.addColorStop(1, 'rgba(94, 61, 46, 0)');
    ctx.fillStyle = maskGrad;
    ctx.beginPath();
    ctx.ellipse(faceShiftX, headRy * 0.08, headRx * 0.62 * Math.max(0.55, cosYaw), headRy * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (pal.pattern === 'tabby' && pal.stripe) {
    ctx.fillStyle = pal.stripe;
    for (let s = -1; s <= 1; s++) {
      ctx.beginPath();
      ctx.ellipse(
        faceShiftX * 0.72 + s * headRx * 0.22 * Math.max(0.55, cosYaw),
        -headRy * 0.74,
        headRx * 0.075,
        headRy * 0.26,
        s * 0.2 + clampedYaw * 0.25,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  } else if (pal.pattern === 'strawberry') {
    ctx.fillStyle = '#FFF4D2';
    const seeds = [[-0.45, -0.35], [0.45, -0.35], [-0.58, 0.08], [0.58, 0.08], [0, -0.58]];
    for (const [sx, sy] of seeds) {
      ctx.beginPath();
      ctx.ellipse(faceShiftX * 0.5 + sx * headRx, sy * headRy, r * 0.032, r * 0.052, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pal.pattern === 'galaxy') {
    const gGrad = ctx.createLinearGradient(0, -headRy, 0, headRy);
    gGrad.addColorStop(0, '#2F2563');
    gGrad.addColorStop(0.55, '#594696');
    gGrad.addColorStop(1, '#7D5BA6');
    ctx.fillStyle = gGrad;
    ctx.fillRect(-headRx, -headRy, headRx * 2, headRy * 2);
    ctx.fillStyle = '#FFE97D';
    const stars = [[-0.5, -0.45, 2.2], [0.52, -0.32, 2.6], [-0.35, 0.42, 1.8], [0.42, 0.35, 2.0]];
    for (const [sx, sy, sz] of stars) {
      ctx.beginPath();
      ctx.arc(faceShiftX * 0.4 + sx * headRx, sy * headRy, sz, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (pal.accessory === 'pancakeButter') {
    ctx.fillStyle = '#C96A1B';
    ctx.beginPath();
    ctx.moveTo(-headRx, -headRy);
    ctx.lineTo(headRx, -headRy);
    ctx.lineTo(headRx, -headRy * 0.35);
    ctx.quadraticCurveTo(headRx * 0.65, -headRy * 0.05, headRx * 0.38, -headRy * 0.42);
    ctx.quadraticCurveTo(0, -headRy * 0.02, -headRx * 0.35, -headRy * 0.40);
    ctx.quadraticCurveTo(-headRx * 0.68, -headRy * 0.08, -headRx, -headRy * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.7;
    ctx.stroke();
  }

  if (pal.accessory === 'pirate') {
    ctx.fillStyle = '#E63946';
    ctx.fillRect(-headRx, -headRy, headRx * 2, headRy * 0.62);
    ctx.fillStyle = '#FFF8F0';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(-headRx, -headRy * 0.92 + i * headRy * 0.24, headRx * 2, headRy * 0.09);
    }
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.85;
    ctx.beginPath();
    ctx.moveTo(-headRx, -headRy * 0.38);
    ctx.quadraticCurveTo(0, -headRy * 0.26, headRx, -headRy * 0.38);
    ctx.stroke();
  }

  if (pal.accessory === 'ninja') {
    ctx.fillStyle = '#E63946';
    ctx.fillRect(-headRx, -headRy * 0.62, headRx * 2, headRy * 0.28);
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.75;
    ctx.beginPath();
    ctx.moveTo(-headRx, -headRy * 0.62);
    ctx.lineTo(headRx, -headRy * 0.62);
    ctx.moveTo(-headRx, -headRy * 0.34);
    ctx.lineTo(headRx, -headRy * 0.34);
    ctx.stroke();
  }

  // Glossy top-left sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.ellipse(-headRx * 0.22, -headRy * 0.46, headRx * 0.34, headRy * 0.16, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // ---- WRAPPED KAWAII FACE (inside head clip so 3D yaw turns naturally!) ----
  const eyeSpread = headRx * 0.36 * Math.max(0.45, cosYaw);
  const eyeY = headRy * 0.04;
  const eyeR = r * (expr === 'surprised' ? 0.165 : 0.145);

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 130, 155, 0.45)';
  ctx.beginPath();
  ctx.ellipse(faceShiftX - headRx * 0.56 * Math.max(0.48, cosYaw), headRy * 0.26, headRx * 0.16 * Math.max(0.5, cosYaw), headRy * 0.11, 0, 0, Math.PI * 2);
  ctx.ellipse(faceShiftX + headRx * 0.56 * Math.max(0.48, cosYaw), headRy * 0.26, headRx * 0.16 * Math.max(0.5, cosYaw), headRy * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();

  if (expr === 'grumpy') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(2.0, inkW * 0.95);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const lx = faceShiftX - eyeSpread;
    const rx = faceShiftX + eyeSpread;
    ctx.beginPath();
    ctx.moveTo(lx - eyeR * 0.8, eyeY - eyeR * 0.65);
    ctx.lineTo(lx + eyeR * 0.5, eyeY);
    ctx.lineTo(lx - eyeR * 0.8, eyeY + eyeR * 0.65);
    ctx.moveTo(rx + eyeR * 0.8, eyeY - eyeR * 0.65);
    ctx.lineTo(rx - eyeR * 0.5, eyeY);
    ctx.lineTo(rx + eyeR * 0.8, eyeY + eyeR * 0.65);
    ctx.stroke();
  } else {
    for (const side of [-1, 1]) {
      const ex = faceShiftX + side * eyeSpread;
      // Foreshorten eye width as it wraps toward the head's far side
      const edgeProximity = Math.min(1, Math.abs(ex) / headRx);
      const squashEyeX = Math.max(0.42, 1 - edgeProximity * 0.45);
      const erx = eyeR * squashEyeX;
      const ery = eyeR * 1.06;

      if (pal.accessory === 'pirate' && side === -1) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = inkW * 0.85;
        ctx.beginPath();
        ctx.moveTo(-headRx * 0.95, -headRy * 0.12);
        ctx.lineTo(headRx * 0.45, -headRy * 0.46);
        ctx.stroke();
        ctx.fillStyle = '#2B2228';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx * 1.35, ery * 1.12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        continue;
      }

      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, erx, ery, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.eye || '#6B3E26';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + ery * 0.18, erx * 0.72, ery * 0.65, 0, 0, Math.PI);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(ex - erx * 0.26, eyeY - ery * 0.26, erx * 0.34, ery * 0.32, 0, 0, Math.PI * 2);
      ctx.ellipse(ex + erx * 0.24, eyeY + ery * 0.28, erx * 0.15, ery * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      if (pal.accessory === 'detective' && side === 1) {
        ctx.strokeStyle = '#F2B830';
        ctx.lineWidth = Math.max(1.8, inkW * 0.78);
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, erx * 1.48, ery * 1.42, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  // Cute tiny pink nose
  const noseY = headRy * 0.20;
  const noseW = r * 0.065 * Math.max(0.55, cosYaw);
  ctx.fillStyle = '#FF8FA3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.55);
  ctx.beginPath();
  ctx.moveTo(faceShiftX - noseW, noseY - r * 0.03);
  ctx.lineTo(faceShiftX + noseW, noseY - r * 0.03);
  ctx.lineTo(faceShiftX, noseY + r * 0.045);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dynamic mouth: surprised ':o' while falling, grumpy frown, or ':3' smile!
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.6, inkW * 0.68);
  ctx.lineCap = 'round';
  const mouthScale = Math.max(0.52, cosYaw);
  if (expr === 'surprised') {
    ctx.fillStyle = '#E85D75';
    ctx.beginPath();
    ctx.ellipse(faceShiftX, noseY + r * 0.15, r * 0.082 * mouthScale, r * 0.112, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'grumpy') {
    ctx.beginPath();
    ctx.arc(faceShiftX, noseY + r * 0.22, r * 0.11 * mouthScale, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    const mw = r * 0.08 * mouthScale;
    ctx.beginPath();
    ctx.arc(faceShiftX - mw, noseY + r * 0.09, mw, 0.15, Math.PI - 0.1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(faceShiftX + mw, noseY + r * 0.09, mw, 0.1, Math.PI - 0.15);
    ctx.stroke();
  }

  // Crescent moon mark on Galaxy/Luna forehead (wrapped cleanly with yaw)
  if (pal.accessory === 'moonMark') {
    ctx.fillStyle = '#FFE46B';
    ctx.beginPath();
    ctx.arc(faceShiftX * 0.75, -headRy * 0.48, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = pal.fur;
    ctx.beginPath();
    ctx.arc(faceShiftX * 0.75 + r * 0.045, -headRy * 0.51, r * 0.10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lightning bolt forehead mark on Stormy
  if (pal.accessory === 'lightningMark') {
    ctx.fillStyle = '#FFE45E';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.2, inkW * 0.45);
    const lx = faceShiftX * 0.72;
    const ly = -headRy * 0.54;
    ctx.beginPath();
    ctx.moveTo(lx + r * 0.04, ly - r * 0.14);
    ctx.lineTo(lx - r * 0.08, ly + r * 0.02);
    ctx.lineTo(lx + r * 0.01, ly + r * 0.02);
    ctx.lineTo(lx - r * 0.05, ly + r * 0.16);
    ctx.lineTo(lx + r * 0.09, ly - r * 0.02);
    ctx.lineTo(lx, ly - r * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Cool dark sunglasses on Splash!
  if (pal.accessory === 'sunglasses') {
    const sgSpread = headRx * 0.36 * Math.max(0.45, cosYaw);
    const sgW = r * 0.24 * Math.max(0.55, cosYaw);
    const sgH = r * 0.15;
    ctx.fillStyle = '#25283D';
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(1.6, inkW * 0.7);
    rrect(ctx, faceShiftX - sgSpread - sgW * 0.5, eyeY - sgH * 0.55, sgW, sgH, 4);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, faceShiftX + sgSpread - sgW * 0.5, eyeY - sgH * 0.55, sgW, sgH, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(faceShiftX - sgSpread + sgW * 0.5, eyeY - sgH * 0.15);
    ctx.lineTo(faceShiftX + sgSpread - sgW * 0.5, eyeY - sgH * 0.15);
    ctx.stroke();
  }

  ctx.restore(); // end head clip

  // ---- HEAD OUTER INK OUTLINE (OPEN AT NECK WHEN WALKING!) ----
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (openNeck) {
    // Open lower-right neck arc (~18° to 76°) so head flows seamlessly into the chest/torso!
    ctx.ellipse(0, 0, headRx, headRy, 0, 0.44 * Math.PI, 2.08 * Math.PI);
  } else {
    ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.restore();

  // Flowing ninja / pirate headband ribbon tails on trailing side
  if (pal.accessory === 'ninja' || pal.accessory === 'pirate') {
    const wave = Math.sin(nowSec * 10 + catSeed) * r * 0.1;
    const ribbonSide = clampedYaw > 0.25 ? -1 : 1;
    ctx.save();
    ctx.scale(ribbonSide, 1);
    ctx.fillStyle = '#E63946';
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.85;
    ctx.beginPath();
    ctx.moveTo(headRx * 0.88, -headRy * 0.46);
    ctx.quadraticCurveTo(headRx * 1.28, -headRy * 0.56 + wave, headRx * 1.48, -headRy * 0.36 + wave);
    ctx.lineTo(headRx * 1.32, -headRy * 0.18 + wave);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Whiskers wrapping naturally with yaw!
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.58);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    const wx = faceShiftX + side * headRx * 0.74 * Math.max(0.45, cosYaw);
    // Keep whiskers visible when on front or cheek edge
    const lenScale = side * clampedYaw > 0 ? 0.78 : 1.0;
    ctx.beginPath();
    ctx.moveTo(wx, headRy * 0.12);
    ctx.lineTo(wx + side * headRx * 0.34 * lenScale, headRy * 0.05);
    ctx.moveTo(wx, headRy * 0.28);
    ctx.lineTo(wx + side * headRx * 0.32 * lenScale, headRy * 0.34);
    ctx.stroke();
  }
  ctx.restore();

  // Head accessories on top
  drawHeadAccessory(ctx, headRx, headRy, r, pal, inkW, clampedYaw);

  ctx.restore();
}

function drawHeadAccessory(ctx, headRx, headRy, r, pal, inkW, yaw = 0) {
  const acc = pal.accessory;
  if (!acc) return;

  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.92;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const shiftX = yaw * headRx * 0.32;

  if (acc === 'pinkBow' || acc === 'yellowBow' || acc === 'ballet') {
    const bx = (acc === 'yellowBow' ? 0 : headRx * 0.34) + shiftX * 0.8;
    const by = acc === 'yellowBow' ? -headRy * 0.94 : -headRy * 0.88;
    const color = acc === 'yellowBow' ? '#FFE066' : '#FF8FAB';
    if (acc === 'ballet') {
      ctx.strokeStyle = '#FF9EB8';
      ctx.lineWidth = r * 0.12;
      ctx.beginPath();
      ctx.arc(0, 0, headRx * 0.92, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = inkW * 0.85;
    }
    ctx.translate(bx, by);
    ctx.rotate(acc === 'yellowBow' ? 0 : 0.28);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, 0, r * 0.16, r * 0.11, -0.2, 0, Math.PI * 2);
    ctx.ellipse(r * 0.15, 0, r * 0.16, r * 0.11, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.075, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'blossom' || acc === 'daisyFlower' || acc === 'hibiscus' || acc === 'maplePin') {
    ctx.translate(headRx * 0.36 + shiftX * 0.8, -headRy * 0.82);
    ctx.fillStyle = acc === 'daisyFlower' ? '#FFFFFF' : acc === 'hibiscus' ? '#FF5D7E' : acc === 'maplePin' ? '#E84D1C' : '#FFB3C6';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * 0.13, Math.sin(a) * r * 0.13, r * 0.10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.08, 0, Math.PI * 2);
    ctx.fill();
  } else if (acc === 'sailorCap') {
    ctx.translate(shiftX * 0.35, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.96, r * 0.36, r * 0.22, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3A86FF';
    rrect(ctx, -r * 0.36, -headRy * 1.00, r * 0.72, r * 0.14, 4);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'beret') {
    ctx.translate(shiftX * 0.35, 0);
    ctx.fillStyle = '#7A4B2A';
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -headRy * 0.98, r * 0.44, r * 0.20, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r * 0.04, -headRy * 1.16);
    ctx.lineTo(r * 0.10, -headRy * 1.32);
    ctx.stroke();
  } else if (acc === 'pumpkinStem') {
    ctx.translate(shiftX * 0.3, 0);
    ctx.fillStyle = '#52B758';
    ctx.beginPath();
    ctx.moveTo(-r * 0.09, -headRy * 0.92);
    ctx.quadraticCurveTo(-r * 0.04, -headRy * 1.36, r * 0.14, -headRy * 1.32);
    ctx.quadraticCurveTo(r * 0.08, -headRy * 1.12, r * 0.09, -headRy * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'rainHat') {
    ctx.translate(shiftX * 0.3, 0);
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.86, headRx * 0.95, headRy * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.88, headRx * 0.62, headRy * 0.44, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'starCrown') {
    ctx.translate(shiftX * 0.35, -headRy * 1.12);
    ctx.fillStyle = '#FFE45E';
    const spikes = 5;
    let rot = (Math.PI / 2) * 3;
    ctx.beginPath();
    for (let i = 0; i < spikes; i++) {
      ctx.lineTo(Math.cos(rot) * r * 0.28, Math.sin(rot) * r * 0.28);
      rot += Math.PI / spikes;
      ctx.lineTo(Math.cos(rot) * r * 0.13, Math.sin(rot) * r * 0.13);
      rot += Math.PI / spikes;
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'straw') {
    ctx.translate(headRx * 0.28 + shiftX * 0.7, -headRy * 0.92);
    ctx.rotate(0.28);
    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, -r * 0.08, -r * 0.38, r * 0.16, r * 0.42, 4);
    ctx.fill();
    ctx.strokeStyle = '#FF7B9C';
    ctx.lineWidth = r * 0.06;
    ctx.beginPath();
    ctx.moveTo(-r * 0.06, -r * 0.28);
    ctx.lineTo(r * 0.06, -r * 0.18);
    ctx.moveTo(-r * 0.06, -r * 0.10);
    ctx.lineTo(r * 0.06, 0);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.85;
    rrect(ctx, -r * 0.08, -r * 0.38, r * 0.16, r * 0.42, 4);
    ctx.stroke();
  } else if (acc === 'pancakeButter') {
    ctx.fillStyle = '#FFF07C';
    rrect(ctx, -r * 0.22 + shiftX * 0.4, -headRy * 1.18, r * 0.44, r * 0.26, 5);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'crownPearls') {
    ctx.translate(shiftX * 0.4, 0);
    ctx.fillStyle = '#FFD447';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -headRy * 0.86);
    ctx.lineTo(-r * 0.32, -headRy * 1.38);
    ctx.lineTo(-r * 0.12, -headRy * 1.12);
    ctx.lineTo(0, -headRy * 1.48);
    ctx.lineTo(r * 0.12, -headRy * 1.12);
    ctx.lineTo(r * 0.32, -headRy * 1.38);
    ctx.lineTo(r * 0.28, -headRy * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FF5D8F';
    ctx.beginPath();
    ctx.arc(0, -headRy * 1.05, r * 0.075, 0, Math.PI * 2);
    ctx.fill();
  } else if (acc === 'topHat') {
    ctx.translate(shiftX * 0.4, 0);
    ctx.fillStyle = '#383642';
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.92, r * 0.42, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, -r * 0.26, -headRy * 1.62, r * 0.52, r * 0.46, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E63946';
    ctx.fillRect(-r * 0.25, -headRy * 1.08, r * 0.50, r * 0.11);
  } else if (acc === 'chef') {
    ctx.translate(shiftX * 0.35, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-r * 0.20, -headRy * 1.38, r * 0.22, 0, Math.PI * 2);
    ctx.arc(0, -headRy * 1.50, r * 0.25, 0, Math.PI * 2);
    ctx.arc(r * 0.20, -headRy * 1.38, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, -r * 0.30, -headRy * 1.24, r * 0.60, r * 0.28, 5);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'detective') {
    ctx.translate(shiftX * 0.3, 0);
    ctx.fillStyle = '#C9A276';
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.88, headRx * 0.72, headRy * 0.44, 0, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#7D5432';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.3, -headRy * 1.24);
    ctx.lineTo(-headRx * 0.3, -headRy * 0.88);
    ctx.moveTo(headRx * 0.3, -headRy * 1.24);
    ctx.lineTo(headRx * 0.3, -headRy * 0.88);
    ctx.stroke();
    ctx.fillStyle = '#B5895A';
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW * 0.9;
    ctx.beginPath();
    ctx.ellipse(-headRx * 0.32 + shiftX * 0.6, -headRy * 0.86, r * 0.36, r * 0.10, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'wizard') {
    ctx.translate(shiftX * 0.3, 0);
    ctx.fillStyle = '#3B4B96';
    ctx.beginPath();
    ctx.ellipse(0, -headRy * 0.86, headRx * 1.05, headRy * 0.24, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.64, -headRy * 0.88);
    ctx.quadraticCurveTo(-headRx * 0.12, -headRy * 2.05, headRx * 0.34, -headRy * 2.15);
    ctx.quadraticCurveTo(headRx * 0.16, -headRy * 1.45, headRx * 0.62, -headRy * 0.88);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(-r * 0.12, -headRy * 1.28, r * 0.08, 0, Math.PI * 2);
    ctx.arc(r * 0.14, -headRy * 1.56, r * 0.065, 0, Math.PI * 2);
    ctx.fill();
  } else if (acc === 'astro') {
    ctx.fillStyle = 'rgba(175, 232, 255, 0.22)';
    ctx.strokeStyle = '#7FD3F7';
    ctx.lineWidth = inkW * 1.05;
    ctx.beginPath();
    ctx.arc(0, -headRy * 0.14, headRx * 1.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.lineWidth = Math.max(2.2, r * 0.085);
    ctx.beginPath();
    ctx.arc(0, -headRy * 0.14, headRx * 1.15, Math.PI * 1.12, Math.PI * 1.48);
    ctx.stroke();
    ctx.fillStyle = '#FFE46B';
    ctx.beginPath();
    ctx.arc(headRx * 0.88, -headRy * 0.72, r * 0.07, 0, Math.PI * 2);
    ctx.arc(-headRx * 0.96, -headRy * 0.56, r * 0.055, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawBodyAccessory(ctx, bx, by, r, pal, inkW, isWalking = false, yaw = 0) {
  const acc = pal.accessory;
  if (!acc) return;

  ctx.save();
  ctx.translate(bx, by);
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.88;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const neckX = isWalking ? -r * 0.34 : yaw * r * 0.26;
  const neckY = isWalking ? -r * 0.26 : -r * 0.28;

  if (acc === 'scarf') {
    ctx.fillStyle = '#E63946';
    rrect(ctx, neckX - r * 0.44, neckY - r * 0.12, r * 0.88, r * 0.26, 8);
    ctx.fill();
    ctx.stroke();
    rrect(ctx, neckX + r * 0.12, neckY + r * 0.05, r * 0.24, r * 0.42, 5);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'bellCollar' || acc === 'astro' || acc === 'shellCollar' || acc === 'neonCollar') {
    ctx.fillStyle = acc === 'astro' ? '#58B4E8' : acc === 'shellCollar' ? '#FF8A80' : acc === 'neonCollar' ? '#FF47A3' : '#E63946';
    rrect(ctx, neckX - r * 0.42, neckY - r * 0.09, r * 0.84, r * 0.19, 6);
    ctx.fill();
    ctx.stroke();
    if (acc === 'bellCollar' || acc === 'shellCollar' || acc === 'neonCollar') {
      ctx.fillStyle = acc === 'neonCollar' ? '#4DF7FF' : acc === 'shellCollar' ? '#FFE8A3' : '#FFD447';
      ctx.beginPath();
      ctx.arc(neckX, neckY + r * 0.12, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (acc === 'astro') {
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(neckX, neckY + r * 0.30, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (acc === 'meadowBandana') {
    ctx.fillStyle = '#52C462';
    ctx.beginPath();
    ctx.moveTo(neckX - r * 0.38, neckY);
    ctx.lineTo(neckX + r * 0.38, neckY);
    ctx.lineTo(neckX, neckY + r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'topHat') {
    ctx.translate(neckX, neckY + r * 0.06);
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.ellipse(-r * 0.15, 0, r * 0.16, r * 0.11, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.15, 0, r * 0.16, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'crownPearls') {
    ctx.fillStyle = '#FFFFFF';
    for (let i = -3; i <= 3; i++) {
      const px = neckX + i * r * 0.13;
      const py = neckY + r * 0.04 + Math.cos((i / 3) * 1.2) * r * 0.08;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.075, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (acc === 'ballet') {
    ctx.fillStyle = '#FFB3C9';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.24, r * 0.82, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'wizard') {
    ctx.fillStyle = '#3B4B96';
    ctx.beginPath();
    ctx.moveTo(neckX - r * 0.44, neckY);
    ctx.quadraticCurveTo(0, neckY + r * 0.45, neckX + r * 0.48, neckY);
    ctx.lineTo(neckX + r * 0.62, neckY + r * 0.36);
    ctx.quadraticCurveTo(0, neckY + r * 0.56, neckX - r * 0.56, neckY + r * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFE066';
    ctx.beginPath();
    ctx.arc(neckX, neckY + r * 0.16, r * 0.10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (acc === 'chef') {
    ctx.fillStyle = '#E63946';
    ctx.beginPath();
    ctx.moveTo(neckX - r * 0.38, neckY);
    ctx.lineTo(neckX + r * 0.38, neckY);
    ctx.lineTo(neckX, neckY + r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawAngelWings(ctx, bx, by, r, inkW, flap = 0) {
  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW * 0.9;
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * r * 0.42, -r * 0.08);
    ctx.rotate(side * (0.25 + flap));
    ctx.beginPath();
    ctx.ellipse(side * r * 0.36, -r * 0.06, r * 0.42, r * 0.22, side * -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawTorsoPattern(ctx, rx, ry, r, pal, yaw = 0) {
  ctx.save();
  const bellyShiftX = yaw * rx * 0.52;
  const cosYaw = Math.max(0.45, Math.cos(yaw * 1.15));

  if (pal.pattern === 'galaxy') {
    const g = ctx.createLinearGradient(0, -ry, 0, ry);
    g.addColorStop(0, '#3C2F75');
    g.addColorStop(1, '#6C56A8');
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
    ctx.fillStyle = '#FFE875';
    for (const [sx, sy, sz] of [[-0.35, 0.1, 2.5], [0.28, -0.15, 2.0], [0.08, 0.32, 2.2]]) {
      ctx.beginPath();
      ctx.arc(bellyShiftX * 0.4 + sx * rx, sy * ry, sz, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = pal.belly || '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(bellyShiftX, ry * 0.16, rx * 0.58 * cosYaw, ry * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    if (pal.pattern === 'boba') {
      ctx.fillStyle = '#4B2C1B';
      const pearls = [[-0.45, 0.28], [-0.15, 0.42], [0.18, 0.36], [0.46, 0.24], [-0.30, 0.06], [0.05, 0.12], [0.32, 0.05]];
      for (const [px, py] of pearls) {
        ctx.beginPath();
        ctx.arc(bellyShiftX * 0.6 + px * rx, py * ry, r * 0.085, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pal.pattern === 'cow') {
      ctx.fillStyle = pal.patchA;
      ctx.beginPath();
      ctx.arc(bellyShiftX * 0.5 + rx * 0.48, ry * 0.15, rx * 0.36, 0, Math.PI * 2);
      ctx.arc(bellyShiftX * 0.5 - rx * 0.52, ry * 0.38, rx * 0.24, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.pattern === 'calico') {
      ctx.fillStyle = pal.patchA;
      ctx.beginPath();
      ctx.arc(bellyShiftX * 0.5 + rx * 0.52, ry * 0.1, rx * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.patchB;
      ctx.beginPath();
      ctx.arc(bellyShiftX * 0.5 - rx * 0.48, ry * 0.32, rx * 0.26, 0, Math.PI * 2);
      ctx.fill();
    } else if (pal.pattern === 'tabby' && pal.stripe) {
      ctx.fillStyle = pal.stripe;
      for (const side of [-1, 1]) {
        const sx = side * rx * 0.72 + bellyShiftX * 0.45;
        ctx.beginPath();
        ctx.ellipse(sx, -ry * 0.05, rx * 0.26, ry * 0.10, side * 0.2, 0, Math.PI * 2);
        ctx.ellipse(sx, ry * 0.24, rx * 0.24, ry * 0.09, side * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pal.pattern === 'strawberry') {
      ctx.fillStyle = '#FFF4D2';
      for (const [sx, sy] of [[-0.4, 0], [0.4, 0], [-0.25, 0.35], [0.25, 0.35], [0, 0.12]]) {
        ctx.beginPath();
        ctx.ellipse(bellyShiftX * 0.4 + sx * rx, sy * ry, r * 0.032, r * 0.052, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// =========================================================================
// MAIN ARTICULATED CAT DRAW ENTRYPOINT (WITH OPEN SEAMS & 3D YAW!)
// =========================================================================
export function drawArticulatedCat(ctx, {
  breedId,
  radius,
  mode = 'portrait', // 'falling' | 'parachuting' | 'walking' | 'portrait'
  flailPhase = 0,
  walkPhase = 0,
  rightingProgress = 0,
  yaw = 0,
  grumpy = false,
  nowSec = 0,
  catSeed = 0
}) {
  const pal = getPalette(breedId);
  const r = radius;
  const inkW = getUnifiedInkWidth(r);
  const pawColor = pal.paw || pal.fur;

  if (mode === 'walking') {
    // ---- TRUE 4-LEGGED SIDE-3/4 WALK CYCLE WITH OPEN-SEAM LEGS & CONNECTED NECK ----
    const stride = Math.sin(walkPhase);
    const cosS = Math.cos(walkPhase);
    const bob = Math.abs(stride) * r * (grumpy ? 0.13 : 0.09);
    const bodyRx = r * 0.76;
    const bodyRy = r * 0.50;
    const bodyX = r * 0.14;
    const bodyY = r * 0.14 - bob;
    const legLen = r * 0.44;
    const legW = r * 0.24;

    // 1. Tail swishing behind on RIGHT (+x)
    drawTail(ctx, bodyX + bodyRx * 0.72, bodyY - bodyRy * 0.10, r * 0.92, Math.sin(walkPhase) * 0.65, pal, inkW, 1, grumpy);

    // 2. Angel wings behind body
    if (pal.accessory === 'angel') {
      drawAngelWings(ctx, bodyX + r * 0.05, bodyY - bodyRy * 0.3, r * 0.85, inkW, Math.sin(walkPhase) * 0.18);
    }

    // 3. Far-side legs (behind torso, slightly shaded)
    const farFrontAng = -stride * 0.52;
    const farFrontLift = Math.max(0, -cosS) * r * 0.11;
    const farBackAng = stride * 0.52;
    const farBackLift = Math.max(0, cosS) * r * 0.11;
    drawConnectedLimb(ctx, bodyX - bodyRx * 0.38, bodyY + bodyRy * 0.44 - farFrontLift, farFrontAng, legLen, legW, pal.shade, inkW);
    drawConnectedLimb(ctx, bodyX + bodyRx * 0.42, bodyY + bodyRy * 0.44 - farBackLift, farBackAng, legLen, legW, pal.shade, inkW);

    // 4. Rounded walking torso
    ctx.save();
    ctx.translate(bodyX, bodyY);
    ctx.rotate(-0.03 + stride * 0.035);
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = pal.fur;
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawTorsoPattern(ctx, bodyRx, bodyRy, r, pal, -0.18);
    ctx.restore();
    ctx.strokeStyle = INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.ellipse(0, 0, bodyRx, bodyRy, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 5. Near-side legs (open-top U-curves connecting seamlessly into the body!)
    const nearFrontAng = stride * 0.54;
    const nearFrontLift = Math.max(0, cosS) * r * 0.13;
    const nearBackAng = -stride * 0.54;
    const nearBackLift = Math.max(0, -cosS) * r * 0.13;
    drawConnectedLimb(ctx, bodyX - bodyRx * 0.50, bodyY + bodyRy * 0.42 - nearFrontLift, nearFrontAng, legLen, legW, pawColor, inkW);
    drawConnectedLimb(ctx, bodyX + bodyRx * 0.30, bodyY + bodyRy * 0.42 - nearBackLift, nearBackAng, legLen, legW, pawColor, inkW);

    // 6. Body accessory
    drawBodyAccessory(ctx, bodyX, bodyY, r * 0.92, pal, inkW, true);

    // 7. Expressive head on FRONT-LEFT with open neck blend flowing into chest!
    const headBob = Math.sin(walkPhase * 2) * r * 0.045;
    drawHead(
      ctx,
      bodyX - bodyRx * 0.62,
      bodyY - bodyRy * 0.50 + headBob,
      r * 0.88,
      pal,
      inkW,
      grumpy ? 'grumpy' : 'happy',
      nowSec,
      catSeed,
      { yaw: -0.14, openNeck: true }
    );
    return;
  }

  // ---- FRONT / 3D-YAW MODES: 'falling', 'parachuting', 'portrait' ----
  const isFalling = mode === 'falling';
  const isParachuting = mode === 'parachuting';
  const flailAmt = isFalling ? Math.max(0, 1 - rightingProgress) : 0;
  const clampedYaw = Math.max(-0.92, Math.min(0.92, yaw));
  const cosYaw = Math.max(0.45, Math.cos(clampedYaw * 1.15));

  const bodyRx = r * (0.64 - Math.abs(clampedYaw) * 0.05);
  const bodyRy = r * 0.58;
  const bodyY = r * 0.24;
  const pawLen = r * 0.42;
  const pawW = r * 0.25;

  // Tail naturally moves to the back-opposite side of the facing yaw (just like the Illustrator turntable!)
  const tailDir = clampedYaw > 0.32 ? -1 : 1;
  const tailAnchorX = tailDir * bodyRx * (0.64 - Math.abs(clampedYaw) * 0.16);
  const tailSway = isFalling ? Math.sin(flailPhase * 1.1) * 0.95 : Math.sin(nowSec * 3.2 + catSeed) * 0.35;
  drawTail(ctx, tailAnchorX, bodyY + bodyRy * 0.16, r, tailSway, pal, inkW, tailDir);

  if (pal.accessory === 'angel') {
    const flap = isFalling ? Math.sin(flailPhase * 1.8) * 0.42 : Math.sin(nowSec * 5 + catSeed) * 0.18;
    drawAngelWings(ctx, -clampedYaw * r * 0.18, bodyY - r * 0.05, r, inkW, flap);
  }

  // Hind paws behind lower torso (shifting slightly with 3D yaw)
  const pawShiftX = clampedYaw * bodyRx * 0.32;
  if (isFalling) {
    const kickL = (0.62 + Math.sin(flailPhase * 1.45) * 0.48) * flailAmt;
    const kickR = (-0.62 + Math.sin(flailPhase * 1.45 + Math.PI) * 0.48) * flailAmt;
    drawConnectedLimb(ctx, pawShiftX - bodyRx * 0.48 * cosYaw, bodyY + bodyRy * 0.56, kickL, pawLen, pawW, pawColor, inkW, flailAmt > 0.35);
    drawConnectedLimb(ctx, pawShiftX + bodyRx * 0.48 * cosYaw, bodyY + bodyRy * 0.56, kickR, pawLen, pawW, pawColor, inkW, flailAmt > 0.35);
  } else if (isParachuting) {
    const dangle = Math.sin(nowSec * 4 + catSeed) * 0.14;
    drawConnectedLimb(ctx, pawShiftX - bodyRx * 0.44 * cosYaw, bodyY + bodyRy * 0.56, 0.16 + dangle, pawLen * 0.90, pawW, pal.shade, inkW);
    drawConnectedLimb(ctx, pawShiftX + bodyRx * 0.44 * cosYaw, bodyY + bodyRy * 0.56, -0.16 + dangle, pawLen * 0.90, pawW, pal.shade, inkW);
  } else {
    drawConnectedLimb(ctx, pawShiftX - bodyRx * 0.50 * cosYaw, bodyY + bodyRy * 0.54, 0.22, pawLen * 0.80, pawW * 0.95, pal.shade, inkW);
    drawConnectedLimb(ctx, pawShiftX + bodyRx * 0.50 * cosYaw, bodyY + bodyRy * 0.54, -0.22, pawLen * 0.80, pawW * 0.95, pal.shade, inkW);
  }

  // Plump rounded torso with 3D-wrapped belly & stripes
  ctx.save();
  ctx.translate(0, bodyY);
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyRx, bodyRy, 0, 0, Math.PI * 2);
  ctx.fillStyle = pal.fur;
  ctx.fill();
  ctx.save();
  ctx.clip();
  drawTorsoPattern(ctx, bodyRx, bodyRy, r, pal, clampedYaw);
  ctx.restore();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.ellipse(0, 0, bodyRx, bodyRy, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Open-seam Front Paws connecting organically into the torso!
  if (isFalling) {
    const waveL = (2.10 + Math.sin(flailPhase * 1.7) * 0.62) * flailAmt + 0.10 * (1 - flailAmt);
    const waveR = (-2.10 + Math.sin(flailPhase * 1.7 + Math.PI) * 0.62) * flailAmt - 0.10 * (1 - flailAmt);
    const shoulderY = bodyY - bodyRy * (0.18 * flailAmt - 0.24 * (1 - flailAmt));
    const shoulderSpread = bodyRx * (0.64 * flailAmt + 0.30 * (1 - flailAmt)) * Math.max(0.55, cosYaw);
    drawConnectedLimb(ctx, pawShiftX - shoulderSpread, shoulderY, waveL, pawLen * 1.02, pawW, pawColor, inkW, flailAmt > 0.3);
    drawConnectedLimb(ctx, pawShiftX + shoulderSpread, shoulderY, waveR, pawLen * 1.02, pawW, pawColor, inkW, flailAmt > 0.3);

    if (flailAmt > 0.32) {
      ctx.save();
      ctx.strokeStyle = `rgba(156, 202, 232, ${(0.88 * flailAmt).toFixed(3)})`;
      ctx.lineWidth = Math.max(2.0, inkW * 0.85);
      ctx.lineCap = 'round';
      const arcWiggle = Math.sin(flailPhase * 1.7) * r * 0.12;
      ctx.beginPath();
      ctx.arc(-bodyRx * 1.28, bodyY - bodyRy * 0.42 + arcWiggle, r * 0.27, Math.PI * 0.72, Math.PI * 1.32);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bodyRx * 1.28, bodyY - bodyRy * 0.42 - arcWiggle, r * 0.27, -Math.PI * 0.32, Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();
    }
  } else if (isParachuting) {
    // Open-top seated front paws tucked neatly in front, shifting with 3D yaw!
    const spread = bodyRx * 0.28 * cosYaw;
    drawConnectedLimb(ctx, pawShiftX - spread, bodyY + bodyRy * 0.10, 0.12, pawLen * 0.84, pawW * 0.92, pawColor, inkW);
    drawConnectedLimb(ctx, pawShiftX + spread, bodyY + bodyRy * 0.10, -0.12, pawLen * 0.84, pawW * 0.92, pawColor, inkW);
  } else {
    const spread = bodyRx * 0.26 * cosYaw;
    drawConnectedLimb(ctx, pawShiftX - spread, bodyY + bodyRy * 0.14, 0.06, pawLen * 0.88, pawW * 0.94, pawColor, inkW);
    drawConnectedLimb(ctx, pawShiftX + spread, bodyY + bodyRy * 0.14, -0.06, pawLen * 0.88, pawW * 0.94, pawColor, inkW);
  }

  // Body accessories
  drawBodyAccessory(ctx, 0, bodyY, r, pal, inkW, false, clampedYaw);

  // Big expressive 3D-yaw head
  const expr = isFalling && flailAmt > 0.35 ? 'surprised' : 'happy';
  drawHead(ctx, clampedYaw * r * 0.12, -r * 0.28, r, pal, inkW, expr, nowSec, catSeed, {
    yaw: clampedYaw,
    openNeck: false
  });
}

// =========================================================================
// UNIFIED-STROKE CEL-SHADED PARACHUTE CANOPY
// Exact same ink weight as the cats — crisp glossy Cat Game aesthetic!
// =========================================================================
const PARACHUTE_PALETTES = {
  'parachute-coral':        { stripes: ['#FF6678', '#FFF6E3', '#FF6678', '#FFF6E3', '#FF6678'], inner: ['#C94558', '#E0D2B8', '#C94558', '#E0D2B8', '#C94558'] },
  'parachute-sky':          { stripes: ['#40A9FF', '#FFD94A', '#40A9FF', '#FFD94A', '#40A9FF'], inner: ['#267BC4', '#D9AE26', '#267BC4', '#D9AE26', '#267BC4'] },
  'parachute-rainbow':      { stripes: ['#FF6B8B', '#FFA94D', '#FFE066', '#69DB7C', '#5AD5FF'], inner: ['#D64768', '#D98229', '#D9B838', '#44B558', '#2CA4D9'] },
  'parachute-cotton-candy': { stripes: ['#FFA8CC', '#9AE2FF', '#FFA8CC', '#9AE2FF', '#FFA8CC'], inner: ['#D97BA2', '#6DBCE0', '#D97BA2', '#6DBCE0', '#D97BA2'] },
  'parachute-mint-chip':    { stripes: ['#7BE3B8', '#FFF3DE', '#7BE3B8', '#FFF3DE', '#7BE3B8'], inner: ['#4EBA8E', '#DECBA8', '#4EBA8E', '#DECBA8', '#4EBA8E'] },
  'parachute-lavender':     { stripes: ['#C79DF5', '#FFF2B8', '#C79DF5', '#FFF2B8', '#C79DF5'], inner: ['#9D70CE', '#DFCE88', '#9D70CE', '#DFCE88', '#9D70CE'] },
  'parachute-sunset':       { stripes: ['#FF7B54', '#FFB26B', '#FFD56F', '#FFB26B', '#FF7B54'], inner: ['#D65632', '#D98A42', '#D9AF4A', '#D98A42', '#D65632'] },
  'parachute-berry-jam':    { stripes: ['#E84A7F', '#9D4EDD', '#FF85A1', '#9D4EDD', '#E84A7F'], inner: ['#BD2D5E', '#752FB0', '#D45C7A', '#752FB0', '#BD2D5E'] },
  'parachute-lemonade':     { stripes: ['#FFE45E', '#FF85A1', '#FFE45E', '#FF85A1', '#FFE45E'], inner: ['#D9BC34', '#D65D7A', '#D9BC34', '#D65D7A', '#D9BC34'] },
  'parachute-ocean':        { stripes: ['#2B8CBE', '#63D2FF', '#E8FAFF', '#63D2FF', '#2B8CBE'], inner: ['#1C6791', '#3EA8D6', '#BDD8E0', '#3EA8D6', '#1C6791'] },
  'parachute-forest':       { stripes: ['#4CC36B', '#B6E872', '#FFF8E2', '#B6E872', '#4CC36B'], inner: ['#30994B', '#8BC248', '#DFD5B8', '#8BC248', '#30994B'] },
  'parachute-sakura':       { stripes: ['#FFD1DC', '#FF99B4', '#FFFFFF', '#FF99B4', '#FFD1DC'], inner: ['#DBA5B3', '#D9728E', '#DED6D8', '#D9728E', '#DBA5B3'] },
  'parachute-creamsicle':   { stripes: ['#FF9642', '#FFF6E6', '#FF9642', '#FFF6E6', '#FF9642'], inner: ['#D97020', '#E0D2BC', '#D97020', '#E0D2BC', '#D97020'] },
  'parachute-royal':        { stripes: ['#6C3FC5', '#FFD447', '#6C3FC5', '#FFD447', '#6C3FC5'], inner: ['#4B2599', '#D6AB24', '#4B2599', '#D6AB24', '#4B2599'] },
  'parachute-midnight':     { stripes: ['#2D3B78', '#5265B8', '#FFE46B', '#5265B8', '#2D3B78'], inner: ['#1D2754', '#38488E', '#D6BA42', '#38488E', '#1D2754'] },
  'parachute-bubblegum':    { stripes: ['#FF5CA8', '#4BE0D0', '#FFE066', '#4BE0D0', '#FF5CA8'], inner: ['#D63882', '#2BB8A9', '#D9B83E', '#2BB8A9', '#D63882'] },
  'parachute-gold':         { stripes: ['#FFD447', '#FFF5C2', '#F5A623', '#FFF5C2', '#FFD447'], inner: ['#D6AB24', '#DED198', '#C9800E', '#DED198', '#D6AB24'] }
};

export function drawParachuteCanopy(ctx, { spriteKey = 'parachute-coral', radius = 36, inkW = null }) {
  const pal = PARACHUTE_PALETTES[spriteKey] || PARACHUTE_PALETTES['parachute-coral'];
  const w = radius * 2.55;
  const h = w * 0.58;
  const halfW = w * 0.5;
  const strokeW = inkW || getUnifiedInkWidth(radius);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW;

  const topY = -h * 0.50;
  const rimY = h * 0.20;
  const backRimY = h * 0.42;
  const panels = 5;
  const panelW = w / panels;

  // 1. Clean shadowed underside bowl (tucked smoothly underneath the front dome — ZERO protruding corners!)
  const backHalfW = halfW * 0.90;
  const undersidePath = () => {
    ctx.beginPath();
    ctx.moveTo(-backHalfW, rimY);
    ctx.quadraticCurveTo(0, backRimY + h * 0.12, backHalfW, rimY);
    ctx.lineTo(backHalfW * 0.72, rimY - h * 0.06);
    ctx.lineTo(-backHalfW * 0.72, rimY - h * 0.06);
    ctx.closePath();
  };

  ctx.save();
  undersidePath();
  ctx.fillStyle = pal.inner[0];
  ctx.fill();
  ctx.clip();
  for (let i = 0; i < panels; i++) {
    const x0 = -halfW + i * panelW;
    ctx.fillStyle = pal.inner[i % pal.inner.length];
    ctx.fillRect(x0, rimY - h * 0.12, panelW + 1, h * 0.65);
  }
  // Subtle underside panel divider lines
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW * 0.75;
  for (let i = 1; i < panels; i++) {
    const sx = -halfW + i * panelW;
    ctx.beginPath();
    ctx.moveTo(sx, rimY - h * 0.04);
    ctx.lineTo(sx * 0.86, backRimY + h * 0.14);
    ctx.stroke();
  }
  ctx.restore();

  // Stroke only the smooth curved bottom lip of the underside bowl
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW;
  ctx.beginPath();
  ctx.moveTo(-backHalfW, rimY);
  ctx.quadraticCurveTo(0, backRimY + h * 0.12, backHalfW, rimY);
  ctx.stroke();

  // 2. Main domed front canopy silhouette
  const domePath = () => {
    ctx.beginPath();
    ctx.moveTo(-halfW, rimY);
    ctx.bezierCurveTo(-halfW, topY - h * 0.10, halfW, topY - h * 0.10, halfW, rimY);
    // 5 cheerful curved scallops along the front rim
    for (let i = panels - 1; i >= 0; i--) {
      const x1 = -halfW + (i + 1) * panelW;
      const x0 = -halfW + i * panelW;
      const dip = i === 2 ? h * 0.13 : i === 1 || i === 3 ? h * 0.10 : h * 0.065;
      ctx.quadraticCurveTo((x0 + x1) * 0.5, rimY + dip, x0, rimY);
    }
    ctx.closePath();
  };

  ctx.save();
  domePath();
  // Base solid fill guarantees 100% edge-to-edge coverage with ZERO gaps at bottom-left/right!
  ctx.fillStyle = pal.stripes[0];
  ctx.fill();
  ctx.clip();

  // Draw the 5 radiating dome panels cleanly inside the clip
  const seamControlX = (xRim) => xRim * 0.62;
  for (let i = 0; i < panels; i++) {
    const x0 = -halfW + i * panelW;
    const x1 = x0 + panelW;
    ctx.fillStyle = pal.stripes[i % pal.stripes.length];
    ctx.beginPath();
    if (i === 0) {
      // Leftmost panel extends generously past left clip edge so it fills flush to the dome rim
      ctx.moveTo(0, topY - h * 0.15);
      ctx.lineTo(-halfW * 1.3, topY - h * 0.15);
      ctx.lineTo(-halfW * 1.3, rimY + h * 0.30);
      ctx.lineTo(x1, rimY + h * 0.30);
      ctx.quadraticCurveTo(seamControlX(x1), topY + h * 0.14, 0, topY - h * 0.15);
    } else if (i === panels - 1) {
      // Rightmost panel extends generously past right clip edge so it fills flush to the dome rim
      ctx.moveTo(0, topY - h * 0.15);
      ctx.quadraticCurveTo(seamControlX(x0), topY + h * 0.14, x0, rimY + h * 0.30);
      ctx.lineTo(halfW * 1.3, rimY + h * 0.30);
      ctx.lineTo(halfW * 1.3, topY - h * 0.15);
    } else {
      ctx.moveTo(0, topY - h * 0.15);
      ctx.quadraticCurveTo(seamControlX(x0), topY + h * 0.14, x0, rimY + h * 0.30);
      ctx.lineTo(x1, rimY + h * 0.30);
      ctx.quadraticCurveTo(seamControlX(x1), topY + h * 0.14, 0, topY - h * 0.15);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Glossy specular highlight sweeps on upper-left dome
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.beginPath();
  ctx.ellipse(-halfW * 0.42, topY + h * 0.30, w * 0.14, h * 0.085, -0.56, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-halfW * 0.08, topY + h * 0.22, w * 0.085, h * 0.055, -0.24, 0, Math.PI * 2);
  ctx.fill();

  // Inner curved panel seam lines (matching exact unified stroke weight!)
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW * 0.88;
  for (let i = 1; i < panels; i++) {
    const xRim = -halfW + i * panelW;
    ctx.beginPath();
    ctx.moveTo(0, topY - h * 0.02);
    ctx.quadraticCurveTo(seamControlX(xRim), topY + h * 0.14, xRim, rimY + h * 0.02);
    ctx.stroke();
  }

  ctx.restore(); // end dome clip

  // 3. Outer crisp dome & scalloped rim ink outline (identical inkW to cat!)
  ctx.strokeStyle = INK;
  ctx.lineWidth = strokeW;
  domePath();
  ctx.stroke();

  ctx.restore();
}

// Crisp portrait data-URL generator for Cat Shop cards
const portraitCache = new Map();
export function getCatPortraitDataUrl(breedId, size = 140) {
  const key = `${breedId}:${size}`;
  if (portraitCache.has(key)) return portraitCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size * 0.5, size * 0.58);
  drawArticulatedCat(ctx, {
    breedId,
    radius: size * 0.31,
    mode: 'portrait',
    yaw: -0.22, // charming slight 3/4 portrait turn!
    nowSec: 0,
    catSeed: 0
  });
  const url = canvas.toDataURL('image/png');
  portraitCache.set(key, url);
  return url;
}

// Crisp parachute preview data-URL generator for Cat Shop Parachutes tab
const chutePreviewCache = new Map();
export function getParachutePreviewDataUrl(spriteKey, size = 110) {
  const key = `${spriteKey}:${size}`;
  if (chutePreviewCache.has(key)) return chutePreviewCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.translate(size * 0.5, size * 0.54);
  drawParachuteCanopy(ctx, { spriteKey, radius: size * 0.33 });
  const url = canvas.toDataURL('image/png');
  chutePreviewCache.set(key, url);
  return url;
}
