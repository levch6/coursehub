#!/usr/bin/env node
// Generates the two guilloche assets used by the web app: a horizontally tileable band
// (woven phase-shifted waves, as on a banknote's border) and a round rosette (epitrochoids).
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const f = (n) => Math.round(n * 10) / 10;

// band: tile 240 x 72, waves complete whole periods so the tile repeats seamlessly
{
  const W = 240,
    H = 72,
    paths = [];
  for (let k = 0; k < 9; k++) {
    const phase = (k / 9) * Math.PI * 2;
    const amp = 22 + 6 * Math.sin(k);
    let d = '';
    for (let x = 0; x <= W; x += 2) {
      const t = (x / W) * Math.PI * 2 * 2; // two periods per tile
      const y = H / 2 + amp * Math.sin(t + phase) * Math.cos(t / 2 + phase / 3);
      d += (x === 0 ? 'M' : 'L') + f(x) + ' ' + f(y);
    }
    paths.push(`<path d="${d}"/>`);
  }
  writeFileSync(
    `${out}/guilloche-band.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" fill="none" stroke="#fff" stroke-width=".6">${paths.join('')}</svg>\n`,
  );
}

// rosette: 200 x 200, three nested epitrochoids
{
  const S = 200,
    c = S / 2,
    paths = [];
  const curves = [
    [60, 6, 34],
    [52, 4, 30],
    [40, 8, 22],
  ]; // R, r, d
  for (const [R, r, dd] of curves) {
    let d = '';
    const steps = 720;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const x = (R + r) * Math.cos(t) - dd * Math.cos(((R + r) / r) * t);
      const y = (R + r) * Math.sin(t) - dd * Math.sin(((R + r) / r) * t);
      d += (i === 0 ? 'M' : 'L') + f(c + x * 0.9) + ' ' + f(c + y * 0.9);
    }
    paths.push(`<path d="${d}Z"/>`);
  }
  writeFileSync(
    `${out}/guilloche-rosette.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" fill="none" stroke="#000" stroke-width=".7">${paths.join('')}</svg>\n`,
  );
}
