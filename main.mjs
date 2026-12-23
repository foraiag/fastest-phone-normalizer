// Fastest phone normalizer: one pass over the raw input bytes.
// No strings, no regex, no per-line allocation. Digits of the current
// line are collected as values 0-9 in a reusable buffer; the calling
// code table is a flat Int32Array indexed by the first three digits,
// each entry packing code length, trunk flag, Italy flag and a bitmask
// of allowed national-number lengths. Output is written into a
// preallocated buffer. main.ts only imports this file so Node's type
// stripping stays off the hot path (the kit notes this is faster).
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

// code,trunk,lengthMask (bit L set iff national length L is allowed)
const DATA =
  "1,0,1024;20,1,1792;27,1,512;30,0,1024;31,1,512;32,1,768;33,1,512;" +
  "34,0,512;39,0,4032;40,1,512;41,1,512;44,1,1536;45,0,256;46,1,896;" +
  "47,0,256;48,0,512;49,1,4032;51,1,768;52,0,1024;55,1,3072;56,0,512;" +
  "60,1,1792;61,1,512;64,1,1792;65,0,256;66,1,768;81,1,1536;82,1,1792;" +
  "84,1,1536;86,1,3072;90,1,1024;91,1,1024;92,1,1536;94,1,512;212,1,512;" +
  "234,1,1280;254,1,512;351,0,512;353,1,896;380,1,512;420,0,512;852,0,256;" +
  "886,1,768;966,1,512;971,1,768;972,1,768";
const TABLE = new Int32Array(1000);
for (const part of DATA.split(";")) {
  const a = part.split(",");
  const code = +a[0];
  const cl = code < 10 ? 1 : code < 100 ? 2 : 3;
  // bits 0-1: code length, bit 2: trunk 0, bit 3: Italy (may start 0),
  // bits 4+: length mask shifted so (v >> 4 >> nl) & 1 tests length nl.
  const v = (+a[2] << 4) | (code === 39 ? 8 : 0) | (+a[1] ? 4 : 0) | cl;
  if (cl === 1) for (let k = 100; k < 200; k++) TABLE[k] = v;
  else if (cl === 2) for (let k = code * 10; k < code * 10 + 10; k++) TABLE[k] = v;
  else TABLE[code] = v;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const name = readdirSync(inDir)[0];
const buf = readFileSync(inDir + "/" + name);
const len = buf.length;
let out = Buffer.allocUnsafe(len + (len >> 1) + 1024);
let opos = 0;
let pos = 0;
const d = new Uint8Array(128); // digit values of current line (line <= 64 chars)

while (pos < len) {
  let nd = 0;
  let plus = 0;
  let bad = 0;
  let i = pos;
  // Scan the number part until LF, EOF, an extension tail, or junk.
  for (;;) {
    if (i >= len) break;
    const c = buf[i++];
    if (c >= 48 && c <= 57) {
      d[nd++] = c - 48;
      continue;
    }
    if (c === 10) break; // LF
    if (c === 32 || c === 45 || c === 46 || c === 40 || c === 41 || c === 47 || c === 9) {
      continue; // noise: space - . ( ) / tab (ordered by frequency)
    }
    if (c === 43) {
      // '+': only one, and no digit before it.
      if (plus || nd) {
        bad = 1;
        const e = buf.indexOf(10, i);
        i = e < 0 ? len : e + 1;
        break;
      }
      plus = 1;
      continue;
    }
    if (c === 13) {
      // CR is only the CR of a CRLF line end.
      if (i < len && buf[i] === 10) i++;
      else if (i < len) bad = 1;
      break;
    }
    if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 35) {
      // First letter or '#': the rest of the line must be an extension:
      // marker (x, ext, ext., extension, #; any case), blanks, 1-6
      // digits, blanks, end of line.
      let e = buf.indexOf(10, i);
      if (e < 0) e = len;
      let j = i - 1;
      if (c === 35 || c === 120 || c === 88) {
        j++; // # or x
      } else if (c === 101 || c === 69) {
        const c1 = buf[j + 1];
        const c2 = buf[j + 2];
        if ((c1 === 120 || c1 === 88) && (c2 === 116 || c2 === 84)) {
          j += 3; // ext
          if (buf[j] === 46) {
            j++; // ext.
          } else if (buf[j] === 101 || buf[j] === 69) {
            const w = "ension";
            let ok = 1;
            for (let k = 0; k < 6; k++) {
              const cc = buf[j + k];
              if (cc !== w.charCodeAt(k) && cc !== w.charCodeAt(k) - 32) {
                ok = 0;
                break;
              }
            }
            if (ok) j += 6;
            else bad = 1;
          }
        } else bad = 1;
      } else bad = 1;
      if (!bad) {
        while (j < e && (buf[j] === 32 || buf[j] === 9)) j++;
        let dc = 0;
        while (j < e && buf[j] >= 48 && buf[j] <= 57) {
          j++;
          dc++;
        }
        while (j < e && (buf[j] === 32 || buf[j] === 9)) j++;
        if (j === e - 1 && buf[j] === 13) j = e; // CRLF line end
        if (dc < 1 || dc > 6 || j !== e) bad = 1;
      }
      i = e < len ? e + 1 : len;
      break;
    }
    bad = 1; // any other character
    const e = buf.indexOf(10, i);
    i = e < 0 ? len : e + 1;
    break;
  }
  pos = i;

  // Steps 3-6: prefix, calling code, trunk, national length/first digit.
  let ok = 0;
  let o = 0; // offset of calling code in d
  let ns = 0; // offset of national number in d
  let nl = 0; // national length
  let cl = 0; // calling code length
  let total = 0; // digits from o: code + national part (incl. trunk 0)
  let nanp = 0;
  if (!bad && nd > 0) {
    if (plus) o = 0;
    else if (d[0] === 0) {
      if (nd > 1 && d[1] === 0) o = 2; // 00
      else if (nd > 2 && d[1] === 1 && d[2] === 1) o = 3; // 011
      else o = -1; // trunk 0 with no country
    } else if (nd === 10 && d[0] >= 2) {
      nanp = 1; // North American national number
      ok = 1;
    } else o = 0;
    if (o >= 0 && !nanp) {
      total = nd - o;
      if (total >= 8 && total <= 14) {
        const v = TABLE[d[o] * 100 + d[o + 1] * 10 + d[o + 2]];
        if (v) {
          cl = v & 3;
          ns = o + cl;
          nl = total - cl;
          if (v & 4 && d[ns] === 0) {
            ns++; // drop one trunk 0
            nl--;
          }
          if (
            (v >> 4 >> nl) & 1 &&
            (d[ns] !== 0 || v & 8) &&
            (cl !== 1 || d[ns] >= 2)
          ) {
            ok = 1;
          }
        }
      }
    }
  }

  if (opos + 32 > out.length) {
    const bigger = Buffer.allocUnsafe(out.length * 2);
    out.copy(bigger);
    out = bigger;
  }
  if (!ok) {
    out[opos++] = 73; // I
    out[opos++] = 78; // N
    out[opos++] = 86; // V
    out[opos++] = 65; // A
    out[opos++] = 76; // L
    out[opos++] = 73; // I
    out[opos++] = 68; // D
    out[opos++] = 10;
  } else if (nanp) {
    out[opos++] = 43; // +
    out[opos++] = 49; // 1
    for (let k = 0; k < 10; k++) out[opos++] = d[k] + 48;
    out[opos++] = 10;
  } else {
    out[opos++] = 43; // +
    for (let k = o; k < o + cl; k++) out[opos++] = d[k] + 48;
    for (let k = ns; k < o + total; k++) out[opos++] = d[k] + 48;
    out[opos++] = 10;
  }
}

writeFileSync(outDir + "/" + name.slice(0, -2) + "out", out.subarray(0, opos));
