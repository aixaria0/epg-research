# The Epistemic Provenance Gap (EPG)

**Aria Fani · v1.2 · 28 December 2026**

Published on Zenodo, 31 December 2026: **[v1.2 preprint and reproducibility archive, DOI 10.5281/zenodo.25822084](https://doi.org/10.5281/zenodo.25822084)**. This is a registered, openly accessible research deposit, not a peer-review claim. [Concept DOI](https://doi.org/10.5281/zenodo.25822083).

*When does screening shared sources reduce false acceptance?*

This repository is the clean public research companion and reproducibility
deposit for the unified v1.2 preprint. The scientific problem is identification:
the same observed reports and calibrated proper error marginals can support
different compatible worlds. The six-witness construction's sharp
matched-coverage gain interval is `[-1/120, +1/120]`.

- **[Read the canonical manuscript](deposit/EPG_v1.2_Aria_Fani.pdf)**
- **[Download the exact public reproducibility archive](deposit/EPG_v1.2_Reproducibility_Public.zip)**
- [Publication manifest](manifest.json)
- [Rights and source scope](RIGHTS_AND_LICENSE.md)

The [live static browser companion](https://sunaria.si/epg-research/) (`index.html`) provides four executable
research instruments: the six-witness twin mixture and conditional screen-gain
calculator; fixed/adaptive finite inquiry with incompatibility and impossibility
witnesses, and a finite certificate accepted by the included JS reference
checker; the sharp odd-parity calibration interval; and exact sequential
one-qubit instrument probabilities. The application imports only selected,
byte-identical research modules and synthetic fixtures included in the public
reproducibility ZIP. It never accesses the private Observatory or an external
model provider. It generates no empirical labels or live data.

## Reproduce

[Independent public reproducibility workflow](https://github.com/aixaria0/epg-research/actions/workflows/reproduce.yml)
verifies the full repository manifest, fixed canonical PDF/ZIP SHA-256
pins, all 162 original tests with no skips, 21-mixture independent reference
and five mutation detections. A separate required formal job downloads
the official Lean 4.12.0 Linux compiler and checks its archive SHA-256
against the original deposit before rerunning the unchanged formal script.
The companion computational test imports the actual page module and
checks 101 twin mixtures, finite inquiry/certificates, sharp parity and
sequential quantum probabilities. This is computational regression coverage,
not a full browser-layout test or an empirical efficacy study.

Run the same ordinary verification locally with Node.js 24 and Python 3:

```sh
python3 tools/reproduce_public.py
node --test tools/companion.test.mjs
```

For the formal job locally, set `CHECK_LEAN=1` and
`EPG_LEAN=/absolute/path/to/lean` to the checksum-verified pinned compiler;
the original instructions below remain authoritative.

Run the application locally using Python 3 from the repository root:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open `http://127.0.0.1:8080/`. All dependency and download paths are relative,
so the same entry point works from a project Pages subpath.

For the original research qualification, extract the unmodified ZIP into a new
directory and follow its `README.md`:

```sh
unzip deposit/EPG_v1.2_Reproducibility_Public.zip -d epg-repro
cd epg-repro
sh reproduce.sh
```

Node.js 24+, Python 3, tar, unzip and sha256sum are required. To rerun the
formal tests, use the pinned Lean 4.12.0 compiler with `CHECK_LEAN=1` and
`EPG_LEAN` set as specified by the original reproduction instructions.
The full original outer ZIP is authoritative for the protected historical
files, complete research tests and release provenance. Selected original
files under `research/` retain their original contents/links and are not
represented as a new release of the complete Observatory.

## Evidence boundaries

This is a source-available research companion, not a peer-reviewed publication
claim, production guarantee, prospective efficacy study or hardware quantum
execution. A newly rerun local research test suite passed 162/162 with no
skips, and its independent reference and mutation checks passed. The retained
original archive includes the formal logs for four Lean sources, 21 bridge
expressions and the supplemental 256-case comparison; these do not imply
general JavaScript refinement or arbitrary-world correctness. The browser
certificate display is a JS reference check, not a freshly executed Lean
proof. Search budget exhaustion is not an impossibility certificate.
The exploratory metadata panel and ten-case worksheet do not constitute an
evaluated efficacy comparison or independent human truth adjudication.

The previously private Observatory repository, history, full application and
raw records are **not** included in this public release. The original archived
metadata and release records reflect their own historical status, not a
previous Zenodo DOI or publication claim.

## Rights

Manuscript and author-controlled original research materials retain
[CC BY-NC 4.0](deposit/RIGHTS_AND_LICENSE.md). Original software and this
companion are provided under [PolyForm Noncommercial 1.0.0](LICENSE);
third-party rights remain unchanged. See [RIGHTS_AND_LICENSE.md](RIGHTS_AND_LICENSE.md)
and the [Required Notice](NOTICE).
