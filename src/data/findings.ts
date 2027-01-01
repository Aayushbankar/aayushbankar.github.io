export interface ExploitPhase {
  phase: string;
  name: string;
  detail: string;
  status: 'verified' | 'disproved' | 'partial';
  artifact: string;
}

export interface Finding {
  index: string;
  stamp: string;
  title: string;
  domain: string;
  target: string;
  tagline: string;
  abstract: string;
  chain?: ExploitPhase[];
  flow?: string[];
  tier2?: {
    verdict: string;
    hits: string;
    deadEnds: number;
    experiments: number;
    claims: number;
    retractions: number;
    notes: string;
  };
  provenance?: {
    rootCause: string;
    decodedGadget: string;
    compilerMismatch: string;
  };
  verifiedTargets?: string[];
  defenses?: string[];
  repoUrl: string;
  articleSlug: string;
}

export const findings: Finding[] = [
  {
    index: '00–1',
    stamp: 'CVE-2026-46242',
    title: 'Bad Epoll',
    domain: 'Independent CVE Reproduction & Porting',
    target: 'Linux 6.12.67 x86_64 / Android 14 GKI ARM64',
    tagline:
      'Independent reproduction & ARM64 porting: epoll race → UAF → cross-cache → ROP. Tier 1 verified; Tier 2: DoS-only (0/102,740).',
    abstract:
      'Independent reproduction and ARM64 GKI porting study of CVE-2026-46242 (fs/eventpoll.c Use-After-Free). Demonstrates cross-cache slab reclamation in kmalloc-192 via msg_msg, /proc/self/fdinfo KASLR bypass, JOP stack pivot to pipe buffer, and ROP commit_creds privilege escalation on x86_64. Empirical testing on Android GKI ARM64 reveals 0/102,740 natural hits across 19 experiments, confirming DoS-only viability without debugger assistance.',
    chain: [
      {
        phase: '01',
        name: 'RACE TRIGGER',
        detail:
          'Concurrent epoll_ctl(EPOLL_CTL_DEL) + close() on the same file descriptor. Schedulable window is ~6 instructions in ep_remove().',
        status: 'verified',
        artifact: 'QEMU/KVM test harness with synchronized GDB trace',
      },
      {
        phase: '02',
        name: 'UAF RECLAIM',
        detail:
          'Dangling struct file (120B in dedicated eventpoll_epi cache) after __ep_remove() races eventpoll_release(). Cross-cache kmalloc-192 reclaim via msg_msg spray.',
        status: 'verified',
        artifact: 'KASAN UAF trace at ep_poll_callback+0x284',
      },
      {
        phase: '03',
        name: 'CROSS-CACHE HIJACK',
        detail:
          'pipe_buffer spray reclaims freed slab page. pipe_buffer.ops function pointer table controlled to establish arbitrary kernel code redirection.',
        status: 'verified',
        artifact: 'pipe_buffer.ops overwrite → f_op control',
      },
      {
        phase: '04',
        name: 'KASLR BYPASS',
        detail:
          'Forged f_inode pointer read through /proc/self/fdinfo reveals kernel text pointers. Provides arbitrary address read (AAR) without crashing.',
        status: 'verified',
        artifact: 'AAR primitive via fdinfo leaking kernel base',
      },
      {
        phase: '05',
        name: 'JOP STACK PIVOT',
        detail:
          'PIVOT1 (mov [rdi+8], rcx; ret) bridges to PIVOT4 (push rcx; pop rsp; pop rcx; ret). Mathematically verified gadget sequence pivots kernel stack to pipe buffer.',
        status: 'verified',
        artifact: 'GDB step-by-step instruction log across pivot boundary',
      },
      {
        phase: '06',
        name: 'ROP PRIVILEGE ESCALATION',
        detail:
          'pop rdi → prepare_kernel_cred → commit_creds → swapgs; iretq. Spawns root shell under CONFIG_RETPOLINE mitigation.',
        status: 'verified',
        artifact: 'libxdk dynamic ROP generator from target_db.kxdb',
      },
    ],
    tier2: {
      verdict: 'DoS-Only (0 / 102,740 Hits)',
      hits: '0 / 102,740 natural hits',
      deadEnds: 21,
      experiments: 19,
      claims: 42,
      retractions: 3,
      notes:
        'The race is structurally real and ~100% reproducible with GDB hardware watchpoint assistance (VER-026). However, under natural Linux scheduler conditions on ARM64 GKI, 102,740 unaided attempts produced 0 exploitable hits (best timing alignment: 1 cycle, ~16 ns). 21 dead ends and 3 retracted claims cataloged in evidence registers.',
    },
    provenance: {
      rootCause:
        'Crash in ROP chain isolated to LEB128 decoded byte sequence 0xf5 0x0d decoding to gadget 0x1bd (0xffffffff810001bd) in target_db.kxdb.',
      decodedGadget: 'pop rdi; ret gadget offset mismatch across distro builds',
      compilerMismatch:
        'GCC 16.1.1 (Fedora build host) vs GCC 13.2.0 (Ubuntu target image) caused an 8-byte stack displacement.',
    },
    repoUrl: 'https://github.com/Aayushbankar/bad_epoll_ab_tier2',
    articleSlug: 'cve-2026-46242-bad-epoll',
  },
  {
    index: '00–2',
    stamp: 'CVE-2026-28576',
    title: 'Android Contacts SQLi',
    domain: 'Independent CVE Reproduction & Analysis',
    target: 'Android 17 (security patch level before 2026-07-01)',
    tagline:
      'Independent N-day reproduction: targetSdk-gated ENFORCE_STRICT_SQL_CHECKS bypass → boolean oracle via single-contact picker grant.',
    abstract:
      'Independent reproduction and targetSdk-gate analysis of CVE-2026-28576 (GHSA-ph86-9mcx-3p6r, CVSS v4.0 10.0): Android 17 shipped strict SQL checks behind a targetSdk compat gate (@EnabledAfter(BAKLAVA)), so apps targeting SDK ≤36 skip them. A zero-permission app holding a single-contact picker grant hides a subquery in the query selection and reads the entire contacts database one bit at a time. Cross-checked against the official CVE record and Mobile Hacking Lab’s public PoC; affected versions are Android 17 only (14/15/16 unaffected).',
    flow: [
      'Zero-permission app gets the user to pick one contact via the Android 17 system picker and receives a single-contact URI grant.',
      'Strict SQL checks are skipped for the caller: ENFORCE_STRICT_SQL_CHECKS (484953293) is gated @EnabledAfter(BAKLAVA), so targetSdk ≤36 callers take the legacy path.',
      'App hides a boolean subquery in the query selection, e.g. 1 AND (SELECT substr(data1,3,1) FROM data WHERE ...)="5".',
      'Provider AND-glues the selection onto its grant constraint; the subquery reads the raw data table regardless of the grant scope.',
      'Cursor row present/absent = 1 bit per query; iterating characters and rows reconstructs the full contacts database.',
    ],
    verifiedTargets: [
      'Android 17 — affected: security patch level before 2026-07-01',
      'Android 14 / 15 / 16: unaffected (gating code did not exist)',
    ],
    defenses: [
      'Fix: remove @EnabledAfter(BAKLAVA) so ENFORCE_STRICT_SQL_CHECKS applies to all callers (Android 17 bulletin, SPL 2026-07-01+)',
      'Detection: YARA pattern for ContactsProvider selection injection (see research note); verify behaviour (injected SELECT rejected), not patch level alone',
    ],
    repoUrl: 'https://github.com/Aayushbankar/cve-2026-28576',
    articleSlug: 'cve-2026-28576-android-contacts-sqli',
  },
  {
    index: '00–3',
    stamp: 'CVE-2026-136270',
    title: 'glib*hit (OUTPUT_CHARSET)',
    domain: 'Independent CVE Reproduction & Analysis',
    target: 'Arch Linux (glibc 2.44) vs. Debian 12 (2.36-9+deb12u15)',
    tagline:
      '26-year-old glibc AT_SECURE bypass: 184 format leaks across 10/13 setuid binaries on Arch 2.44; blocked on Debian 12; 500k ASLR retries → 0 shells.',
    abstract:
      'Empirical reproduction of CVE-2026-136270 (GLIBC-SA-2026-0033): AT_SECURE fails to strip OUTPUT_CHARSET, allowing UTF-7 gconv buffer overruns into vfprintf() on pre-auth gettext() errors. Verified 184 leak positions (11 PIE, 129 stack) at offset 4572 across 10/13 setuid binaries on Arch 2.44, confirmed Debian 12 backport immunity (0 leaks across 1000-10000), and documented 5 dead ends (missing su -Z, stack shift, hardcoded gadgets, 500k failed ASLR attempts).',
    flow: [
      'Setuid binary launches in AT_SECURE mode; LD_PRELOAD is stripped but OUTPUT_CHARSET survives.',
      'Pre-auth error (su -l -p under LANG=de_DE.UTF-8) calls gettext() and warnx() before PAM drops privileges.',
      'gettext() reads OUTPUT_CHARSET=UTF-7//<payload> via getenv() instead of __libc_secure_getenv().',
      'UTF-7 gconv encoder drops NUL termination, merging translated text with 4,572-byte padding + %p/%n.',
      'vfprintf() executes format specifiers as euid=0, leaking 184 stack/PIE pointers.',
    ],
    verifiedTargets: [
      'Arch Linux (glibc 2.44, util-linux 2.42.4) — VULNERABLE: 184 leaks at offset 4572 across 10/13 setuid binaries',
      'Debian 12 (glibc 2.36-9+deb12u15) — PATCHED: 0 leaks across offsets 1000-10000 via local-CVE-2026-136270-fix.patch',
    ],
    defenses: [
      'Upgrade glibc to 2.45+ (commit 360590d3) or distro backport (Debian 2.36-9+deb12u15+) and reboot running services.',
      'Audit setuid binaries calling setlocale()/gettext()/warnx() prior to dropping privileges.',
    ],
    repoUrl: 'https://github.com/Aayushbankar',
    articleSlug: 'cve-2026-136270-glibc-output-charset',
  },
];
