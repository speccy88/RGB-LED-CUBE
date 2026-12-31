// Coordinates are measured from the bottom left rear LED. Time is in seconds.
export const patterns = [
  { name: 'Arc-en-ciel' },
  { name: 'LED unique' },
  { name: 'Secondes' },
  { name: 'Aléatoire' },
  { name: 'Étincelles' },
  { name: 'Strates' },
  { name: 'Rotation' },
  { name: 'Aurore' },
];

const TAU = 2 * Math.PI;
const fraction = n => n - Math.floor(n);
const clamp = n => Math.max(0, Math.min(1, n));
const smooth = n => n * n * (3 - 2 * n);

// Reproducible colors even after a pause or a change in refresh rate.
function noise(n) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function rgb(out, j, r, g, b, intensity) {
  out[j] = r * intensity;
  out[j + 1] = g * intensity;
  out[j + 2] = b * intensity;
  out[j + 3] = 1;
}

function spectrum(out, j, hue, intensity) {
  const h = 6 * fraction(hue);
  rgb(out, j, clamp(Math.abs(h - 3) - 1), clamp(2 - Math.abs(h - 2)),
    clamp(2 - Math.abs(h - 4)), intensity);
}

const layerHue = [0.635, 0.36, 0.022];
const aurora = [
  [0, 1, 0.81], [0, 0.81, 1], [0.1, 0.37, 1], [0.41, 0.19, 1],
  [0.74, 0.11, 1], [1, 0.06, 0.53], [1, 0.26, 0.18], [1, 0.64, 0.09],
];

function auroraWave(out, j, x, y, z, t) {
  const wave = 1.2 * x - 0.57 * z + 0.68 * y - 1.2 * t;
  const bend = 0.68 * Math.sin(wave) + 0.50 * Math.sin(1.48 * y + 0.9 * t + z);
  const p = 1.08 + 1.46 * x + 0.94 * y - 0.92 * z;
  // Keep both ends of the gradient visible as the central bands travel.
  const u = clamp((p + bend * (1 - 0.055 * (p - 3.5) ** 2)) / 7) * 7;
  const i = Math.min(6, Math.floor(u));
  const a = aurora[i], b = aurora[i + 1], f = u - i;
  const light = 0.92 + 0.08 * Math.cos(wave + t * 0.3);
  rgb(out, j, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f, light);
}

// Writes 27 RGBA vectors in sRGB without allocating a new buffer each frame.
export function samplePattern(out, mode, time, address = 0) {
  for (let i = 0; i < 27; i++) {
    const x = i % 3, z = Math.floor(i / 3) % 3, y = Math.floor(i / 9);
    const j = 4 * i;
    switch (mode) {
      case 0:
        spectrum(out, j, 0.105 * x + 0.18 * y + 0.09 * z - time / 9, 1);
        break;
      case 1:
        rgb(out, j, 245 / 255, 159 / 255, 0, i === address ? 1 : 0);
        break;
      case 2:
        spectrum(out, j, time / 60, 0.88 + 0.12 * Math.cos(TAU * time));
        break;
      case 3: {
        const phase = 1.48 * time + noise(i + 1);
        const seed = 31 * Math.floor(phase) + i + 1009;
        const from = noise(seed), to = noise(seed + 31);
        // Interpolate along the shorter arc to preserve saturation.
        const delta = fraction(to - from + 0.5) - 0.5;
        spectrum(out, j, from + delta * smooth(fraction(phase)), 1);
        break;
      }
      case 4: {
        const phase = (0.4 + 0.36 * noise(i + 71)) * time + noise(i + 11);
        const pulse = Math.sin(Math.PI * fraction(phase));
        spectrum(out, j, noise(31 * Math.floor(phase) + i + 137), pulse ** 8);
        break;
      }
      case 5: {
        const strength = (0.5 + 0.5 * Math.cos(TAU * (time / 2 - y / 3))) ** 3;
        spectrum(out, j, layerHue[y], strength);
        break;
      }
      case 6: {
        if (x === 1 && z === 1) {
          rgb(out, j, 0, 0.94, 0.29, 1);
        } else {
          const angle = Math.atan2(z - 1, x - 1) - TAU * time / 4;
          rgb(out, j, 1, 0.035, 0.42, Math.cos(angle) ** 10);
        }
        break;
      }
      default:
        auroraWave(out, j, x, y, z, time);
    }
  }
}
