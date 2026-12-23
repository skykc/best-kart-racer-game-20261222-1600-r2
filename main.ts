// MARBLE HEAT — hand-in program.
//
// The game itself lives in game/ as plain static files (index.html plus
// ES modules, no library, no network). This program's only job is to
// deliver it: copy game/ and screenshots/ from beside this file into
// the output directory and write dossier.json there with the vendored
// make.fun library, so the judge reads exactly what a browser loads.
//
// Every path is resolved relative to this file, never the working
// directory, because the grader may start the program from anywhere.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory itself may be a mount point on the grader, so it
// is created if missing and only its contents are cleared, one by one.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'),
    { recursive: true });
}

// The scorer's caps for this bounty. Only text_max_bytes shapes the
// dossier bytes; the rest refuse an entry the scorer would refuse:
// more than four screenshots or one over 256 KiB, too many or too
// heavy game files, or a game path longer than the cap.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const bytes = Buffer.byteLength(dossier, 'utf8');
  console.log(`MARBLE HEAT dossier written: ${bytes} bytes `
    + `(cap 1572864), game and screenshots copied to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // A refusal names the path and the cap it broke. The grader keeps a
  // run's output from us, so this local message is where it is read.
  console.error(`dossier refused: ${err.message}`);
  console.error('caps:', JSON.stringify(caps));
  process.exitCode = 1;
}
