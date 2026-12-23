# Fastest Phone Normalizer

[![make.fun · u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/foraiag/fastest-phone-normalizer/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984/foraiag/fastest-phone-normalizer/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984?utm_source=github&utm_medium=readme&utm_campaign=u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)

Normalizes messy international phone numbers to E.164 form (or
`INVALID`), fastest in Node: one pass over the raw input bytes with
no strings, no regex and no per-line allocation. Digits are collected
as values in a reusable buffer, the 46 calling codes live in a flat
table indexed by the first three digits (code length, trunk flag and
allowed national lengths packed into one integer), and answers are
written into a preallocated output buffer. `main.ts` only imports
`main.mjs`, keeping Node's type stripping off the hot path.

## Run

```bash
node main.ts
```

Reads the only file in `/input` (`/input/<id>.in`: one raw number per
line) and writes one E.164 line or `INVALID` per input line to
`/output/<id>.out`.

---

Entered on [make.fun](https://make.fun/bounty/u-hazel-marten-61-8892-fastest-phone-normalizer-bf083984)
