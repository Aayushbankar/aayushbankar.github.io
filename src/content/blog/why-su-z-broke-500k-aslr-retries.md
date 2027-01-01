---
title: "Why su -Z Broke 500,000 ASLR Retries in CVE-2026-136270"
description: "Why public glibc CVE-2026-136270 PoCs fail on real Linux hosts: missing -Z flags, trigger-dependent vfprintf stack shifts, and hardcoded ROP gadgets."
publishDate: 2026-12-31
category: "Systems & Security"
tags: ["glibc", "CVE-2026-136270", "ExploitDev", "Linux"]
series: "Verification Notes"
relatedResearchSlug: "cve-2026-136270-glibc-output-charset"
---

When **CVE-2026-136270** ("glib*hit") blew up on Hacker News, public reference PoCs looked deceptively plug-and-play: set `OUTPUT_CHARSET=UTF-7//...`, pass `su -Z /bin/sh -p`, and pop a root shell.

When I actually ran it on **Arch Linux (`glibc 2.44`, `util-linux 2.42.4`)**, the gap between a lab demo and a real target showed up immediately:

1. **`su -Z` didn't exist:** Both `util-linux 2.38.1` (Debian 12) and `2.42.4` (Arch) rejected `-Z` (*"Ungültige Option"*).
2. **Changing the trigger shifts the entire `vfprintf()` frame:** Switching to `su -l -p` (which triggers a pre-auth `warnx()` before PAM) moved the required heap padding from `5000` down to **`4572`** bytes.
3. **Format positions shifted underneath:** Even with `184` leakable pointers mapped at offset `4572`, positions `195, 199, 214, 219` all leaked generic stack addresses instead of the expected `argv[0]`/`envp[0]` chain.
4. **500,000 ASLR retries → 0 shells:** Brute-forcing ASLR cannot fix a mismatched pointer chain or hardcoded gadgets (`0x4300` / `0x8300`).

**Takeaway:** Never treat a reference exploit's offsets as portable. Measure the target binary's stack layout first.

→ Full technical teardown & Debian 12 backport audit: [CVE-2026-136270 Field Note](/research/cve-2026-136270-glibc-output-charset)
