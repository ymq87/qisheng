// 生成演示用原创合成声景（不依赖任何第三方录音或音乐素材）。
// 运行：npm run generate:demo
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Mp3Encoder } from "@breezystack/lamejs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audioDir = path.join(root, "public", "demo", "audio");
const coverDir = path.join(root, "public", "demo", "covers");
const SR = 44100;
const TAU = Math.PI * 2;

function rng(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function envelope(localTime, dur, attack = 0.04, release = 0.3) {
  const a = Math.min(1, Math.max(0, localTime / attack));
  const r = Math.min(1, Math.max(0, (dur - localTime) / release));
  return Math.min(a, r);
}

function addTone(L, R, start, dur, freq, amp, opts = {}) {
  const {
    pan = 0,
    attack = 0.04,
    release = 0.35,
    partials = [[1, 1]],
    decay = 0,
    attackCurve = 1,
    vibrato = 0,
  } = opts;
  const i0 = Math.max(0, Math.floor(start * SR));
  const i1 = Math.min(L.length, Math.floor((start + dur) * SR));
  const lg = Math.sqrt((1 - pan) / 2);
  const rg = Math.sqrt((1 + pan) / 2);
  for (let i = i0; i < i1; i += 1) {
    const t = (i - i0) / SR;
    const env = Math.pow(envelope(t, dur, attack, release), attackCurve) * Math.exp(-decay * t);
    let s = 0;
    const vib = vibrato ? 1 + vibrato * Math.sin(TAU * 4.7 * t) : 1;
    for (const [mult, weight] of partials) {
      s += weight * Math.sin(TAU * freq * mult * vib * t);
    }
    const v = s * amp * env;
    L[i] += v * lg;
    R[i] += v * rg;
  }
}

function addChirp(L, R, start, dur, f0, f1, amp, pan = 0) {
  const i0 = Math.max(0, Math.floor(start * SR));
  const i1 = Math.min(L.length, Math.floor((start + dur) * SR));
  const lg = Math.sqrt((1 - pan) / 2);
  const rg = Math.sqrt((1 + pan) / 2);
  for (let i = i0; i < i1; i += 1) {
    const t = (i - i0) / SR;
    const env = Math.sin(Math.PI * (t / dur)) ** 1.4;
    const phase = TAU * (f0 * t + ((f1 - f0) * t * t) / (2 * dur));
    const v = Math.sin(phase) * amp * env;
    L[i] += v * lg;
    R[i] += v * rg;
  }
}

function addBurst(L, R, start, dur, amp, pan, random, opts = {}) {
  const { lowpass = 0.25, decay = 18, attack = 0.01, highpass = 0 } = opts;
  const i0 = Math.max(0, Math.floor(start * SR));
  const i1 = Math.min(L.length, Math.floor((start + dur) * SR));
  let lp = 0;
  let hp = 0;
  const lg = Math.sqrt((1 - pan) / 2);
  const rg = Math.sqrt((1 + pan) / 2);
  for (let i = i0; i < i1; i += 1) {
    const t = (i - i0) / SR;
    const n = random() * 2 - 1;
    lp += lowpass * (n - lp);
    hp += 0.03 * (n - hp);
    const signal = lowpass < 0.5 ? lp : n - hp;
    const env = Math.min(1, t / attack) * Math.exp(-decay * t);
    const v = signal * amp * env;
    L[i] += v * lg;
    R[i] += v * rg;
  }
}

function fadeAndNormalize(L, R, fadeIn = 0.8, fadeOut = 1.2) {
  const n = L.length;
  let peak = 0;
  for (let i = 0; i < n; i += 1) {
    const fi = Math.min(1, i / (fadeIn * SR));
    const fo = Math.min(1, (n - 1 - i) / (fadeOut * SR));
    const env = Math.min(fi, fo) ** 0.6;
    L[i] *= env;
    R[i] *= env;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = peak > 0 ? 0.78 / peak : 1;
  for (let i = 0; i < n; i += 1) {
    L[i] *= gain;
    R[i] *= gain;
  }
}

function noiseBed(L, R, seed, setup) {
  const rL = rng(seed);
  const rR = rng(seed ^ 0x9e3779b9);
  const stateL = {};
  const stateR = {};
  for (let i = 0; i < L.length; i += 1) {
    const t = i / SR;
    L[i] += setup(t, rL() * 2 - 1, stateL, 0);
    R[i] += setup(t, rR() * 2 - 1, stateR, 1);
  }
}

function synthTrack(kind, duration, seed, variant) {
  const n = Math.round(duration * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const r = rng(seed);

  if (kind === "rain") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.28 * (white - (s.lp ?? 0));
      s.hp = (s.hp ?? 0) + 0.035 * (s.lp - (s.hp ?? 0));
      const rain = s.lp - s.hp;
      const swell = 0.7 + 0.3 * Math.sin(TAU * 0.11 * t + variant);
      return rain * 0.42 * swell;
    });
    noiseBed(L, R, seed + 71, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.018 * (white - (s.lp ?? 0));
      return s.lp * (0.8 + 0.4 * Math.sin(TAU * 0.18 * t)) * 0.85;
    });
    addTone(L, R, 0, duration, 52 + variant * 4, 0.05, {
      attack: 2,
      release: 2,
      partials: [[1, 1], [2, 0.22], [3, 0.08]],
    });
    addTone(L, R, 0, duration, 110, 0.021, {
      attack: 2.4,
      release: 2.4,
      partials: [[1, 1], [1.5, 0.5]],
    });
    const clacks = variant === 1 ? [2.8, 3.1, 7.5, 7.85, 12.3, 12.65, 17.2, 17.55, 22.4, 22.75, 27.6] : [2.2, 2.5, 5.2, 5.5, 8.2, 8.5, 11.2, 11.5, 15.2, 15.5, 19.2, 19.5, 24.2];
    for (const at of clacks) {
      if (at < duration - 1) {
        addBurst(L, R, at, 0.25, 0.28, -0.18, r, { lowpass: 0.045, decay: 22 });
        addBurst(L, R, at + 0.12, 0.3, 0.2, 0.22, r, { lowpass: 0.05, decay: 18 });
      }
    }
    for (let k = 0; k < 36; k += 1) {
      addBurst(L, R, r() * (duration - 0.5), 0.05, 0.05 + r() * 0.06, r() * 1.2 - 0.6, r, {
        lowpass: 0.8,
        decay: 60,
        attack: 0.002,
      });
    }
  } else if (kind === "tide") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.045 * (white - (s.lp ?? 0));
      s.lp2 = (s.lp2 ?? 0) + 0.12 * (s.lp - (s.lp2 ?? 0));
      const wave = 0.2 + 0.8 * Math.pow(0.5 + 0.5 * Math.sin(TAU * 0.115 * t + variant * 0.9 + (s.ch === 0 ? 0 : 0.4)), 2.4);
      return s.lp2 * wave * 1.35;
    });
    noiseBed(L, R, seed + 113, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.012 * (white - (s.lp ?? 0));
      return s.lp * (0.75 + 0.25 * Math.sin(TAU * 0.07 * t + 1)) * 0.95;
    });
    addTone(L, R, 0, duration, 73.42, 0.048, { attack: 2.5, release: 2.5, partials: [[1, 1], [1.5, 0.6], [2, 0.25]] });
    addTone(L, R, 0, duration, 146.83, 0.025, { attack: 2.5, release: 2.5, partials: [[1, 1], [2, 0.25], [3, 0.08]] });
    const bell = variant === 1 ? [2.2, 13.4] : [5.8, 19.2, 29.4];
    for (const at of bell) {
      if (at < duration - 2) {
        addTone(L, R, at, 4.5, 392, 0.055, {
          pan: 0.38,
          attack: 0.006,
          release: 1.8,
          decay: 0.7,
          partials: [[1, 1], [2.01, 0.42], [2.76, 0.28], [5.4, 0.1]],
        });
      }
    }
  } else if (kind === "bookshop") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.08 * (white - (s.lp ?? 0));
      s.lp2 = (s.lp2 ?? 0) + 0.02 * (s.lp - (s.lp2 ?? 0));
      return s.lp2 * (0.7 + 0.3 * Math.sin(TAU * 0.09 * t + variant)) * 0.9;
    });
    addTone(L, R, 0, duration, 130.81, 0.025, { attack: 2, release: 2, partials: [[1, 1], [2, 0.28], [3, 0.09]] });
    addTone(L, R, 0, duration, 196, 0.022, { attack: 2, release: 2, partials: [[1, 1], [1.5, 0.3]] });
    addTone(L, R, 0, duration, 246.94, 0.018, { attack: 2, release: 2, partials: [[1, 1], [2, 0.2]] });
    const chimes = variant === 1 ? [2.4, 8.6, 16.9, 24.1] : [1.7, 7.4, 12.1, 19.7];
    for (const at of chimes) {
      if (at < duration - 2) {
        for (let k = 0; k < 3; k += 1) {
          addTone(L, R, at + k * 0.16, 2.6, [880, 1174.66, 1318.51][k], 0.035, {
            pan: 0.35 - k * 0.2,
            attack: 0.004,
            release: 1.4,
            decay: 2.4,
            partials: [[1, 1], [2.76, 0.24], [5.4, 0.1]],
          });
        }
      }
    }
    for (let k = 0; k < 3; k += 1) {
      addBurst(L, R, 3.2 + k * 9.3 + variant * 1.2, 0.46, 0.16, k % 2 ? 0.3 : -0.25, r, {
        lowpass: 0.85,
        highpass: 0.01,
        decay: 8,
        attack: 0.06,
      });
    }
  } else if (kind === "hearth") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.035 * (white - (s.lp ?? 0));
      return s.lp * (0.85 + 0.15 * Math.sin(TAU * 0.23 * t)) * 0.8;
    });
    noiseBed(L, R, seed + 23, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.008 * (white - (s.lp ?? 0));
      return s.lp * (0.65 + 0.35 * Math.sin(TAU * 0.075 * t + variant * 1.3)) * 0.75;
    });
    addTone(L, R, 0, duration, 73.42, 0.038, { attack: 2.2, release: 2.2, partials: [[1, 1], [1.5, 0.45], [2, 0.22]] });
    addTone(L, R, 0, duration, 146.83, 0.018, { attack: 2.2, release: 2.2, partials: [[1, 1], [2, 0.18]] });
    let at = 0.9;
    while (at < duration - 1.2) {
      const amp = 0.06 + r() * 0.2;
      addBurst(L, R, at, 0.09 + r() * 0.12, amp, r() * 1.1 - 0.55, r, {
        lowpass: 0.4,
        highpass: 0.02,
        decay: 38 + r() * 40,
        attack: 0.002,
      });
      if (r() > 0.72) {
        addBurst(L, R, at + 0.02, 0.18, amp * 0.65, r() - 0.5, r, {
          lowpass: 0.12,
          decay: 25,
          attack: 0.004,
        });
      }
      at += 0.09 + r() * 0.42;
    }
  } else if (kind === "bakery") {
    const chords = variant === 1
      ? [[174.61, 220, 261.63, 329.63], [146.83, 196, 246.94, 293.66], [130.81, 164.81, 196, 246.94], [146.83, 174.61, 220, 261.63]]
      : [[164.81, 196, 246.94, 329.63], [130.81, 164.81, 196, 246.94], [146.83, 174.61, 220, 293.66], [130.81, 164.81, 220, 261.63]];
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.07 * (white - (s.lp ?? 0));
      return s.lp * 0.25;
    });
    const bar = 3.2;
    for (let b = 0; b * bar < duration - 0.5; b += 1) {
      const notes = chords[b % chords.length];
      notes.forEach((freq, idx) => {
        addTone(L, R, b * bar + idx * 0.14, bar * 1.55, freq, 0.06, {
          pan: idx % 2 ? 0.22 : -0.22,
          attack: 0.025,
          release: 0.4,
          decay: 1.7,
          partials: [[1, 1], [2, 0.28], [3, 0.08]],
        });
      });
      addBurst(L, R, b * bar + 1.6, 0.07, 0.035, 0.12, r, { lowpass: 0.8, decay: 50, attack: 0.002 });
    }
    for (const at of variant === 1 ? [4.7, 18.2] : [8.9, 21.6]) {
      if (at < duration - 2) {
        addTone(L, R, at, 1.2, 1318.5, 0.045, {
          pan: 0.4,
          attack: 0.002,
          release: 0.9,
          decay: 7,
          partials: [[1, 1], [2.01, 0.4], [3.9, 0.16]],
        });
      }
    }
  } else if (kind === "mountain") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.06 * (white - (s.lp ?? 0));
      s.lp2 = (s.lp2 ?? 0) + 0.055 * (s.lp - (s.lp2 ?? 0));
      const gust = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(TAU * 0.08 * t + variant + (s.ch === 0 ? 0 : 0.8)), 1.6);
      return s.lp2 * gust * 1.15;
    });
    addTone(L, R, 0, duration, 98, 0.032, { attack: 2.5, release: 2.5, partials: [[1, 1], [1.5, 0.46], [2, 0.2]] });
    addTone(L, R, 0, duration, 146.83, 0.02, { attack: 2.5, release: 2.5, partials: [[1, 1], [2, 0.24]] });
    const chirps = variant === 1 ? [2.1, 3.0, 9.2, 15.4, 17.2, 24.8] : [1.6, 5.8, 11.2, 18.5, 22.9];
    for (const at of chirps) {
      const pan = r() * 1.2 - 0.6;
      const base = 2300 + r() * 500;
      addChirp(L, R, at, 0.14, base, base + 650, 0.038, pan);
      addChirp(L, R, at + 0.18, 0.12, base + 250, base + 950, 0.028, pan);
      if (r() > 0.5) addChirp(L, R, at + 0.35, 0.1, base + 100, base + 500, 0.022, pan);
    }
    addBurst(L, R, 12.6, 0.55, 0.07, 0.15, r, { lowpass: 0.55, decay: 6, attack: 0.2 });
  } else if (kind === "library") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.05 * (white - (s.lp ?? 0));
      s.lp2 = (s.lp2 ?? 0) + 0.03 * (s.lp - (s.lp2 ?? 0));
      return s.lp2 * 0.95;
    });
    addTone(L, R, 0, duration, 65.41, 0.038, { attack: 2.4, release: 2.4, partials: [[1, 1], [2, 0.3], [3, 0.08]] });
    addTone(L, R, 0, duration, 130.81, 0.026, { attack: 2.4, release: 2.4, partials: [[1, 1], [1.5, 0.32]] });
    addTone(L, R, 0, duration, 196, 0.014, { attack: 2.4, release: 2.4, partials: [[1, 1], [2, 0.16]] });
    for (let at = 0.9; at < duration - 1; at += 1.6) {
      addTone(L, R, at, 0.045, 1720, 0.028, { pan: 0.25, attack: 0.001, release: 0.035, decay: 75, partials: [[1, 1], [2.02, 0.3]] });
    }
    for (const [start, length] of [[3.1, 1.4], [9.8, 1.2], [16.4, 1.6], [23.1, 1.1]]) {
      if (start + length > duration - 1) continue;
      const i0 = Math.floor(start * SR);
      const i1 = Math.floor((start + length) * SR);
      const pan = r() * 0.6 - 0.3;
      const lg = Math.sqrt((1 - pan) / 2);
      const rg = Math.sqrt((1 + pan) / 2);
      for (let i = i0; i < i1; i += 1) {
        const t = (i - i0) / SR;
        const stroke = Math.max(0, Math.sin(t * 7.2 + variant)) ** 3 * Math.max(0, Math.sin(t * TAU * 0.62));
        const n = r() * 2 - 1;
        const v = n * stroke * 0.028;
        L[i] += v * lg;
        R[i] += v * rg;
      }
    }
    for (const at of [4.9, 15.7, 25.2]) {
      if (at < duration - 1.2) {
        addBurst(L, R, at, 0.42, 0.14, -0.2, r, { lowpass: 0.8, highpass: 0.01, decay: 8, attack: 0.08 });
      }
    }
  } else if (kind === "store") {
    noiseBed(L, R, seed, (t, white, s) => {
      s.lp = (s.lp ?? 0) + 0.025 * (white - (s.lp ?? 0));
      return s.lp * (0.75 + 0.25 * Math.sin(TAU * 0.22 * t)) * 1.05;
    });
    addTone(L, R, 0, duration, 60, 0.03, { attack: 1.4, release: 1.4, partials: [[1, 1], [2, 0.35], [3, 0.12]] });
    addTone(L, R, 0, duration, 120, 0.016, { attack: 1.4, release: 1.4, partials: [[1, 1], [2, 0.2]] });
    if (variant === 2) {
      addTone(L, R, 0, duration, 180, 0.009, { attack: 1.4, release: 1.4, partials: [[1, 1], [1.4, 0.15]], vibrato: 0.001 });
    }
    const chords = variant === 1
      ? [[130.81, 164.81, 196, 246.94], [146.83, 174.61, 220, 261.63]]
      : [[110, 138.59, 164.81, 220], [98, 123.47, 146.83, 196]];
    for (let b = 0; b * 4.8 < duration - 1; b += 1) {
      const chord = chords[b % chords.length];
      chord.forEach((freq, idx) => {
        addTone(L, R, b * 4.8 + idx * 0.3, 5.4, freq, 0.042, {
          pan: idx % 2 ? 0.3 : -0.3,
          attack: 0.7,
          release: 1.6,
          decay: 0.1,
          partials: [[1, 1], [2, 0.2], [3, 0.06]],
        });
      });
    }
    const chimeTimes = variant === 1 ? [7.1, 20.3] : [1.5, 15.2];
    for (const at of chimeTimes) {
      if (at < duration - 2) {
        addTone(L, R, at, 1.9, 783.99, 0.075, { pan: 0.28, attack: 0.003, release: 0.9, decay: 2.5, partials: [[1, 1], [2, 0.28], [3, 0.12]] });
        addTone(L, R, at + 0.42, 2.1, 1046.5, 0.065, { pan: 0.28, attack: 0.003, release: 1.1, decay: 2.1, partials: [[1, 1], [2, 0.25], [3.1, 0.1]] });
      }
    }
    for (let k = 0; k < 4; k += 1) {
      const at = 3.4 + k * 6.3 + variant * 0.4;
      if (at < duration - 1) {
        addBurst(L, R, at, 0.35, 0.05, k % 2 ? 0.4 : -0.4, r, { lowpass: 0.15, decay: 7, attack: 0.08 });
      }
    }
  }

  fadeAndNormalize(L, R);
  return { L, R };
}

function encodeMp3(L, R, bitrate = 80) {
  const encoder = new Mp3Encoder(2, SR, bitrate);
  const block = 1152;
  const chunks = [];
  for (let i = 0; i < L.length; i += block) {
    const len = Math.min(block, L.length - i);
    const left = new Int16Array(len);
    const right = new Int16Array(len);
    for (let j = 0; j < len; j += 1) {
      left[j] = Math.max(-1, Math.min(1, L[i + j])) * 32767;
      right[j] = Math.max(-1, Math.min(1, R[i + j])) * 32767;
    }
    const encoded = encoder.encodeBuffer(left, right);
    if (encoded.length > 0) chunks.push(Buffer.from(encoded));
  }
  const tail = encoder.flush();
  if (tail.length > 0) chunks.push(Buffer.from(tail));
  return Buffer.concat(chunks);
}

const works = [
  {
    id: "QS-0001",
    slug: "rain-night",
    kind: "rain",
    cover: "rain-night.svg",
    title: "雨夜慢车",
    en: "RAIN ON THE NIGHT TRAIN",
    creator: "拾雨声场",
    palette: ["#071420", "#1D3B52", "#E9B36C", "#F7F1E5"],
    darkText: false,
    issue: "VOL. 01",
    tracks: [["站台候车", 28], ["车窗上的雨", 32]],
  },
  {
    id: "QS-0002",
    slug: "tide-light",
    kind: "tide",
    cover: "tide-light.svg",
    title: "潮汐与灯塔",
    en: "TIDE & LIGHTHOUSE",
    creator: "南岸声音社",
    palette: ["#052A30", "#0F5458", "#F1D9A9", "#F6F1E4"],
    darkText: false,
    issue: "VOL. 02",
    tracks: [["潮水漫过礁石", 30], ["远处的灯塔", 28]],
  },
  {
    id: "QS-0003",
    slug: "sea-bookshop",
    kind: "bookshop",
    cover: "sea-bookshop.svg",
    title: "海边的旧书店",
    en: "THE OLD BOOKSHOP BY THE SEA",
    creator: "纸页电台",
    palette: ["#E4DDC9", "#A9BFAF", "#295949", "#183B32"],
    darkText: true,
    issue: "VOL. 03",
    tracks: [["推门时风铃响", 25], ["翻书与暖风", 32]],
  },
  {
    id: "QS-0004",
    slug: "winter-hearth",
    kind: "hearth",
    cover: "winter-hearth.svg",
    title: "壁炉边的冬夜",
    en: "A WINTER NIGHT BY THE HEARTH",
    creator: "松木声景",
    palette: ["#1A0D12", "#5A2521", "#F1A14B", "#FAEBD5"],
    darkText: false,
    issue: "VOL. 04",
    tracks: [["木柴轻响", 30], ["雪落窗外", 32]],
  },
  {
    id: "QS-0005",
    slug: "morning-bakery",
    kind: "bakery",
    cover: "morning-bakery.svg",
    title: "清晨六点的面包店",
    en: "THE BAKERY AT SIX IN THE MORNING",
    creator: "晨间声场",
    palette: ["#F7E3C1", "#EBAA66", "#A8582A", "#3E2A1C"],
    darkText: true,
    issue: "VOL. 05",
    tracks: [["第一炉面包", 28], ["街角渐渐醒来", 30]],
  },
  {
    id: "QS-0006",
    slug: "mountain-station",
    kind: "mountain",
    cover: "mountain-station.svg",
    title: "山间小站",
    en: "A SMALL STATION IN THE MOUNTAINS",
    creator: "远山拾音",
    palette: ["#1E3734", "#62867B", "#D8C3A0", "#F6F0E1"],
    darkText: false,
    issue: "VOL. 06",
    tracks: [["雾里的站台", 30], ["穿谷而过的风", 32]],
  },
  {
    id: "QS-0007",
    slug: "library-afternoon",
    kind: "library",
    cover: "library-afternoon.svg",
    title: "图书馆的午后",
    en: "AN AFTERNOON IN THE LIBRARY",
    creator: "纸页电台",
    palette: ["#38291F", "#8D6846", "#E1B87C", "#FAEEDB"],
    darkText: false,
    issue: "VOL. 07",
    tracks: [["铅笔与书页", 28], ["靠窗的座位", 32]],
  },
  {
    id: "QS-0008",
    slug: "late-store",
    kind: "store",
    cover: "late-store.svg",
    title: "深夜便利店",
    en: "THE CORNER STORE AFTER MIDNIGHT",
    creator: "城市回声",
    palette: ["#0C1126", "#29366A", "#F4A36C", "#FAF1E4"],
    darkText: false,
    issue: "VOL. 08",
    tracks: [["自动门叮咚", 26], ["冰柜的低鸣", 30]],
  },
];

function esc(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function coverBase(work, artwork) {
  const [c0, c1, accent, text] = work.palette;
  const titleColor = work.darkText ? work.palette[3] : text;
  const secondaryColor = work.palette[2];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0.52" stop-color="${c0}" stop-opacity="0"/><stop offset="1" stop-color="${c0}" stop-opacity="0.94"/></linearGradient>
    <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="2" seed="7" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
    <radialGradient id="vig" cx="0.5" cy="0.42" r="0.8"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.25"/></radialGradient>
    ${artwork.defs}
  </defs>
  <rect width="1200" height="800" fill="url(#bg)"/>
  ${artwork.shapes}
  <rect width="1200" height="800" filter="url(#grain)" opacity="0.065" style="mix-blend-mode:soft-light"/>
  ${work.darkText ? "" : '<rect width="1200" height="800" fill="url(#shade)"/>'}
  <rect width="1200" height="800" fill="url(#vig)"/>
  <g font-family="Arial, Helvetica, sans-serif" font-size="17" letter-spacing="5.5" fill="${titleColor}" opacity="0.82">
    <text x="58" y="66">QISHENG ORIGINAL</text>
    <text x="1142" y="66" text-anchor="end">${esc(work.issue)} / 2026</text>
  </g>
  <line x1="58" y1="88" x2="1142" y2="88" stroke="${titleColor}" stroke-opacity="0.3"/>
  <g fill="${titleColor}">
    <text x="58" y="645" font-family="'Songti SC','Noto Serif SC','SimSun',serif" font-weight="700" font-size="88" letter-spacing="3">${esc(work.title)}</text>
    <text x="60" y="696" font-family="Georgia,'Times New Roman',serif" font-style="italic" font-size="21" letter-spacing="3.2" opacity="0.86">${esc(work.en)}</text>
    <line x1="60" y1="723" x2="1142" y2="723" stroke="${titleColor}" stroke-opacity="0.26"/>
    <text x="60" y="758" font-family="'Microsoft YaHei','PingFang SC',sans-serif" font-size="17" letter-spacing="2" opacity="0.78">${esc(work.creator)} · 原创声景样带</text>
    <text x="1142" y="758" text-anchor="end" font-family="Arial, Helvetica, sans-serif" font-size="14" letter-spacing="3" opacity="0.74">${esc(work.id)} / STEREO</text>
  </g>
  <circle cx="1092" cy="116" r="6" fill="${secondaryColor}"/>
</svg>`;
}

function renderCover(work) {
  const [, , accent, textColor] = work.palette;
  let artwork;
  if (work.kind === "rain") {
    artwork = {
      defs: `<linearGradient id="win" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#395A6D"/><stop offset="0.55" stop-color="#D39559"/><stop offset="1" stop-color="#7B422E"/></linearGradient><clipPath id="winClip"><rect x="600" y="124" width="512" height="360" rx="26"/></clipPath>`,
      shapes: `<path d="M250 520 L1142 142" stroke="#F4D8A5" stroke-opacity=".09" stroke-width="2"/><path d="M240 650 L1142 270" stroke="#F4D8A5" stroke-opacity=".06" stroke-width="16"/>
      <rect x="600" y="124" width="512" height="360" rx="26" fill="#071018" opacity=".45"/>
      <g clip-path="url(#winClip)"><rect x="600" y="124" width="512" height="360" fill="url(#win)"/><circle cx="920" cy="268" r="112" fill="#FFD899" opacity=".5"/><circle cx="753" cy="370" r="64" fill="#FFC47B" opacity=".38"/><path d="M600 410 Q730 345 870 404 T1112 388 V484 H600Z" fill="#0B1720" opacity=".74"/>
      ${Array.from({ length: 34 }, (_, i) => `<line x1="${616 + ((i * 47) % 480)}" y1="${126 + ((i * 71) % 140)}" x2="${560 + ((i * 47) % 480)}" y2="${226 + ((i * 71) % 180)}" stroke="#FFF1D4" stroke-opacity="${0.1 + (i % 5) * 0.045}" stroke-width="${2 + (i % 3)}" stroke-linecap="round"/>`).join("")}</g>
      <rect x="600" y="124" width="512" height="360" rx="26" fill="none" stroke="#F5D9A8" stroke-opacity=".5" stroke-width="7"/>
      <path d="M856 124 V484" stroke="#F5D9A8" stroke-opacity=".38" stroke-width="5"/><path d="M600 304 H1112" stroke="#F5D9A8" stroke-opacity=".24" stroke-width="4"/>
      <path d="M110 520 H500" stroke="${accent}" stroke-width="4"/><path d="M110 542 H360" stroke="${accent}" stroke-width="2" opacity=".5"/>`,
    };
  } else if (work.kind === "tide") {
    artwork = {
      defs: `<linearGradient id="beam" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#FFE9B0" stop-opacity=".7"/><stop offset="1" stop-color="#FFE9B0" stop-opacity="0"/></linearGradient>`,
      shapes: `<circle cx="884" cy="254" r="174" fill="#F3DDB1"/><circle cx="840" cy="220" r="174" fill="none" stroke="#0F5458" stroke-opacity=".3" stroke-width="2"/>
      <path d="M716 194 L1130 108 L1130 302 Z" fill="url(#beam)" opacity=".7"/>
      <path d="M720 132 H786 L772 494 H736Z" fill="#F7EEDA"/><path d="M736 238 H778 L772 322 H742Z" fill="#C35B3F"/><path d="M742 394 H774 L772 450 H744Z" fill="#C35B3F"/>
      <rect x="712" y="114" width="84" height="24" rx="9" fill="#F7EEDA"/><rect x="722" y="104" width="64" height="12" fill="#F7EEDA"/><circle cx="754" cy="126" r="13" fill="#FFD57F"/>
      ${Array.from({ length: 5 }, (_, i) => `<path d="M0 ${454 + i * 40} C150 ${414 + i * 40} 270 ${498 + i * 40} 440 ${454 + i * 40} S730 ${410 + i * 40} 900 ${452 + i * 40} S1070 ${492 + i * 40} 1200 ${450 + i * 40}" fill="none" stroke="${i % 2 ? "#7FB0A4" : "#F2E3BC"}" stroke-opacity="${0.36 - i * 0.045}" stroke-width="${3 + i}"/>`).join("")}
      <path d="M110 498 H490" stroke="${accent}" stroke-width="3"/><circle cx="510" cy="498" r="5" fill="${accent}"/>`,
    };
  } else if (work.kind === "bookshop") {
    artwork = {
      defs: `<linearGradient id="archSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7FB3AE"/><stop offset="1" stop-color="#F2D7A2"/></linearGradient><clipPath id="archClip"><path d="M638 526 V260 A188 188 0 0 1 1014 260 V526Z"/></clipPath>`,
      shapes: `<circle cx="1020" cy="142" r="64" fill="#F5E4C0" opacity=".8"/>
      <g clip-path="url(#archClip)"><rect x="600" y="60" width="460" height="480" fill="url(#archSky)"/><circle cx="880" cy="274" r="104" fill="#F6E5BA"/><path d="M600 438 Q740 380 860 436 T1060 418 V540 H600Z" fill="#3D6A62"/><path d="M600 472 Q760 416 900 468 T1060 456 V540 H600Z" fill="#254C44"/></g>
      <path d="M638 526 V260 A188 188 0 0 1 1014 260 V526" fill="none" stroke="#F4EAD3" stroke-width="15"/><path d="M826 74 V526" stroke="#F4EAD3" stroke-width="8"/><path d="M638 266 H1014" stroke="#F4EAD3" stroke-width="8"/>
      <rect x="618" y="524" width="416" height="18" rx="4" fill="#173D35"/>
      <path d="M120 470 H474 M120 494 H384" stroke="${accent}" stroke-width="4" opacity=".85"/>
      <path d="M764 578 Q846 536 926 580 Q1006 538 1094 578 L1064 628 Q996 602 934 638 Q860 598 798 628Z" fill="#F7F0DF"/><path d="M934 636 V572" stroke="#173D35" stroke-width="3" opacity=".45"/>`,
    };
  } else if (work.kind === "hearth") {
    artwork = {
      defs: `<radialGradient id="fireGlow"><stop offset="0" stop-color="#FFCC70"/><stop offset=".42" stop-color="#E5753B"/><stop offset="1" stop-color="#8A3426" stop-opacity="0"/></radialGradient><radialGradient id="flame" cx=".5" cy=".75" r=".7"><stop offset="0" stop-color="#FFEAB2"/><stop offset=".45" stop-color="#F7A142"/><stop offset="1" stop-color="#C4482D"/></radialGradient>`,
      shapes: `<rect x="554" y="130" width="566" height="432" rx="40" fill="#120B0D" opacity=".55"/><rect x="576" y="152" width="522" height="390" rx="28" fill="#2A1316"/>
      <path d="M620 506 V390 Q620 252 744 238 Q836 194 918 254 Q1034 262 1034 400 V506Z" fill="#120C0F"/>
      <ellipse cx="814" cy="414" rx="180" ry="148" fill="url(#fireGlow)"/>
      <path d="M781 490 Q718 426 772 362 Q780 418 820 390 Q828 326 888 300 Q874 360 900 400 Q924 446 868 490Z" fill="url(#flame)"/>
      <path d="M794 488 Q762 456 790 422 Q806 454 838 459 Q846 484 820 492Z" fill="#FFE4A3" opacity=".8"/>
      <rect x="700" y="472" width="230" height="31" rx="13" fill="#3D2018" transform="rotate(-5 700 472)"/><rect x="716" y="490" width="210" height="26" rx="12" fill="#271415" transform="rotate(2 716 490)"/>
      <circle cx="568" cy="154" r="5" fill="#F4B25E"/><circle cx="1108" cy="152" r="5" fill="#F4B25E"/>
      ${Array.from({ length: 22 }, (_, i) => `<circle cx="${80 + ((i * 137) % 420)}" cy="${140 + ((i * 83) % 230)}" r="${1.5 + (i % 4)}" fill="#FBEAD7" opacity="${0.18 + (i % 5) * 0.08}"/>`).join("")}`,
    };
  } else if (work.kind === "bakery") {
    artwork = {
      defs: `<linearGradient id="bun" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7C67F"/><stop offset="1" stop-color="#CC7F43"/></linearGradient><pattern id="awning" width="56" height="56" patternUnits="userSpaceOnUse" patternTransform="skewX(-18)"><rect width="28" height="56" fill="#B85C31"/><rect x="28" width="28" height="56" fill="#F6E8D0"/></pattern>`,
      shapes: `<circle cx="914" cy="266" r="190" fill="#F7E0B4" opacity=".85"/><circle cx="914" cy="266" r="138" fill="#E9A25D" opacity=".55"/>
      <path d="M574 180 H1142 V238 H574Z" fill="url(#awning)"/><path d="M574 238 H1142" stroke="#8F4A27" stroke-width="10"/>
      <rect x="620" y="286" width="450" height="252" rx="18" fill="#F9EFD9" opacity=".78"/><path d="M650 452 H1040" stroke="#B87950" stroke-width="10" stroke-linecap="round"/>
      <ellipse cx="770" cy="410" rx="116" ry="62" fill="url(#bun)"/><path d="M700 386 Q770 342 840 386" fill="none" stroke="#F4D69F" stroke-width="7" opacity=".8"/><path d="M742 352 Q770 396 790 430 M792 348 Q808 394 832 418" fill="none" stroke="#9D562D" stroke-width="5" opacity=".5"/>
      <path d="M878 444 Q902 352 948 332 Q988 392 978 444Z" fill="#D49250"/><path d="M914 442 Q928 382 948 358" fill="none" stroke="#F3CC8B" stroke-width="6" opacity=".65"/>
      <rect x="626" y="454" width="230" height="25" rx="11" fill="#775132"/><rect x="878" y="454" width="188" height="25" rx="11" fill="#775132"/>
      <path d="M680 320 Q660 290 682 270 M714 320 Q694 290 716 270 M748 320 Q728 290 750 270" fill="none" stroke="#B88A61" stroke-width="5" stroke-linecap="round" opacity=".6"/>
      <path d="M112 500 H484" stroke="${accent}" stroke-width="4"/><circle cx="504" cy="500" r="6" fill="${accent}"/>`,
    };
  } else if (work.kind === "mountain") {
    artwork = {
      defs: `<linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#EEF2E8" stop-opacity="0"/><stop offset=".5" stop-color="#EEF2E8" stop-opacity=".55"/><stop offset="1" stop-color="#EEF2E8" stop-opacity="0"/></linearGradient>`,
      shapes: `<circle cx="954" cy="212" r="92" fill="#F4E6C7" opacity=".88"/>
      <path d="M0 470 L178 336 L322 426 L500 254 L660 406 L780 320 L958 468 L1100 376 L1200 444 V800 H0Z" fill="#3B5A53"/>
      <path d="M0 510 L178 386 L344 484 L500 334 L626 454 L788 360 L920 500 L1092 420 L1200 492 V800 H0Z" fill="#294540"/>
      <path d="M0 578 Q260 508 520 574 T1200 560 V800 H0Z" fill="#1D3532"/>
      <rect x="0" y="410" width="1200" height="200" fill="url(#mist)" opacity=".5"/>
      <rect x="712" y="416" width="238" height="122" fill="#E8D9BA"/><path d="M686 420 L832 328 L978 420Z" fill="#A95D49"/><rect x="740" y="456" width="54" height="54" fill="#F2BA66"/><path d="M767 456 V510 M740 483 H794" stroke="#704331" stroke-width="5"/>
      <rect x="826" y="460" width="100" height="10" fill="#7D5B44"/><rect x="826" y="488" width="100" height="10" fill="#7D5B44"/>
      <rect x="602" y="536" width="508" height="12" rx="6" fill="#0F2220"/><path d="M620 548 V576 M684 548 V570 M748 548 V576 M812 548 V570 M876 548 V576 M940 548 V570 M1004 548 V576 M1068 548 V570" stroke="#D8C3A0" stroke-opacity=".45" stroke-width="5"/>
      <path d="M110 520 H478" stroke="${accent}" stroke-width="4"/><path d="M110 544 H380" stroke="${accent}" stroke-width="2" opacity=".5"/>`,
    };
  } else if (work.kind === "library") {
    artwork = {
      defs: `<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE6B5"/><stop offset="1" stop-color="#D6A167"/></linearGradient><linearGradient id="ray" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFE4AF" stop-opacity=".5"/><stop offset="1" stop-color="#FFE4AF" stop-opacity="0"/></linearGradient>`,
      shapes: `<path d="M594 128 L758 128 L452 644 L182 644Z" fill="url(#ray)"/><path d="M826 128 L966 128 L712 644 L526 644Z" fill="url(#ray)" opacity=".7"/>
      <rect x="600" y="126" width="136" height="360" rx="68" fill="url(#sun)"/><rect x="828" y="126" width="136" height="360" rx="68" fill="url(#sun)"/>
      <path d="M600 306 H1138 M828 126 V486 M896 126 V486" stroke="#543D2D" stroke-width="13"/>
      <rect x="574" y="486" width="592" height="22" rx="7" fill="#39271C"/>
      <g fill="#F6E5CC"><rect x="640" y="558" width="210" height="24" rx="4"/><rect x="658" y="534" width="174" height="24" rx="4" fill="#D7A66B"/><rect x="628" y="582" width="238" height="26" rx="4" fill="#B98356"/></g>
      <g fill="#EFE0C9"><rect x="904" y="566" width="194" height="22" rx="4"/><rect x="920" y="544" width="160" height="22" rx="4" fill="#D2A56D"/><rect x="890" y="588" width="228" height="24" rx="4" fill="#AA7650"/></g>
      <circle cx="544" cy="184" r="44" fill="none" stroke="#F5E3C4" stroke-width="5"/><path d="M544 158 V184 L562 194" fill="none" stroke="#F5E3C4" stroke-width="4" stroke-linecap="round"/>
      <path d="M112 508 H476" stroke="${accent}" stroke-width="4"/><path d="M112 532 H360" stroke="${accent}" stroke-width="2" opacity=".5"/>`,
    };
  } else {
    artwork = {
      defs: `<linearGradient id="shopLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F8E0A8"/><stop offset="1" stop-color="#E6A56B"/></linearGradient><linearGradient id="wet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9A56C" stop-opacity=".35"/><stop offset="1" stop-color="#E9A56C" stop-opacity="0"/></linearGradient>`,
      shapes: `<rect x="588" y="246" width="514" height="300" rx="14" fill="#0B1022" opacity=".75"/><rect x="608" y="268" width="474" height="256" rx="8" fill="url(#shopLight)"/>
      <rect x="586" y="198" width="522" height="52" rx="10" fill="#1F795F"/><rect x="612" y="198" width="84" height="52" fill="#F0E2C6" opacity=".9"/><rect x="786" y="198" width="84" height="52" fill="#F0E2C6" opacity=".9"/><rect x="960" y="198" width="84" height="52" fill="#F0E2C6" opacity=".9"/>
      <rect x="646" y="306" width="166" height="218" rx="5" fill="#F9F0DC"/><rect x="850" y="306" width="198" height="218" rx="5" fill="#2B334D"/>
      <path d="M850 336 H1048 M850 368 H1048 M850 400 H1048" stroke="#F1CB86" stroke-width="6" opacity=".55"/><rect x="880" y="420" width="62" height="104" fill="#171E35"/><rect x="964" y="420" width="62" height="104" fill="#171E35"/>
      <rect x="684" y="342" width="96" height="58" rx="6" fill="#F0C476"/><rect x="672" y="420" width="122" height="104" rx="5" fill="#3F5860"/>
      <rect x="588" y="546" width="514" height="40" fill="url(#wet)"/><path d="M664 576 H1026" stroke="#F6C17E" stroke-width="8" opacity=".25"/><path d="M620 606 H936" stroke="#F6C17E" stroke-width="4" opacity=".18"/>
      <rect x="742" y="118" width="218" height="54" rx="27" fill="#E66E59"/><text x="851" y="153" text-anchor="middle" font-family="Arial, sans-serif" font-size="19" letter-spacing="4" fill="#FFF1DF">OPEN 24H</text>
      ${Array.from({ length: 30 }, (_, i) => `<line x1="${64 + ((i * 73) % 450)}" y1="${118 + ((i * 41) % 210)}" x2="${30 + ((i * 73) % 450)}" y2="${186 + ((i * 41) % 210)}" stroke="#BED6E4" stroke-opacity=".16" stroke-width="2"/>`).join("")}
      <path d="M110 510 H478" stroke="${accent}" stroke-width="4"/><path d="M110 534 H360" stroke="${accent}" stroke-width="2" opacity=".5"/>`,
    };
  }
  return coverBase(work, artwork);
}

async function main() {
  await mkdir(audioDir, { recursive: true });
  await mkdir(coverDir, { recursive: true });
  const manifest = { generatedAt: new Date().toISOString(), tracks: [] };
  let counter = 0;
  for (const work of works) {
    await writeFile(path.join(coverDir, work.cover), renderCover(work), "utf8");
    for (let index = 0; index < work.tracks.length; index += 1) {
      counter += 1;
      const [title, duration] = work.tracks[index];
      const file = `${work.slug}-${String(index + 1).padStart(2, "0")}.mp3`;
      const { L, R } = synthTrack(work.kind, duration, 1000 + counter * 37, index + 1);
      const mp3 = encodeMp3(L, R, 80);
      await writeFile(path.join(audioDir, file), mp3);
      manifest.tracks.push({
        workId: work.id,
        index: index + 1,
        file,
        title,
        durationSeconds: duration,
        sizeBytes: mp3.length,
      });
      console.log(`generated ${file} (${duration}s, ${mp3.length} bytes)`);
    }
  }
  await mkdir(path.join(root, "lib"), { recursive: true });
  await writeFile(path.join(root, "lib", "demo-manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");
  console.log("demo manifest written");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
