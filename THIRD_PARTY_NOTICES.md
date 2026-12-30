# Third-Party Open Media & Bundled Open-Source Notices

This file preserves third-party copyright, license, and attribution notices for
open-licensed reference media, bundled open-source motion/interpolation helpers,
and host SDK runtime files included with **Yihui Atlas (`yihui-atlas`)**.

> Note: This file records third-party attributions only and does not grant a
> separate open-source license over the Yihui Atlas project code itself unless
> explicitly specified by the repository owner.

---

## 1. Reference Images & Multi-Frame Sequence Sheets (`data/refs/`, `data/frames/`)

Each bundled reference image (`438` items) and multi-frame sequence sheet (`16`
items) is governed by its respective verified open license (`CC0 1.0`,
`Public Domain`, `CC BY 2.0` / `2.5` / `3.0` / `4.0`, `MIT`, `Apache-2.0`, or
project-authored offline renders).

- Full per-item work title, author, source URL, license name, and license URL
  metadata are recorded in `data/terms.json` (synced to `hana-app/data/terms.json`
  and `alma-web/data/terms.json`) and displayed with one-click attribution copy
  in the term detail drawer.
- Terms whose visual references are awaiting license verification
  (`ref.status: "withheld"`, currently `dogfooding` and `snorricam`) bundle
  **zero** image files.

---

## 2. Bundled Open-Source Motion & Interpolation Helpers (`src/visuals/vendor/`)

### 2.1 `bezier-easing` v2.1.0 (`src/visuals/vendor/bezier-easing.js`)
- Source: https://github.com/gre/bezier-easing/blob/v2.1.0/src/index.js
- Copyright (c) 2014 Gaëtan Renaudeau
- License: MIT License

```text
Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

### 2.2 `d3-interpolate` v3.0.1 & `d3-shape` v3.2.0 (`d3-basis.js`, `d3-discrete.js`, `d3-zoom-interpolator.js`, `d3-monotone.js`)
- Sources:
  - https://github.com/d3/d3-interpolate/tree/v3.0.1/src
  - https://github.com/d3/d3-shape/blob/v3.2.0/src/curve/monotone.js
- Copyright 2010–2021 / 2010–2022 Mike Bostock
- License: ISC License

```text
Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.
```

### 2.3 `d3-ease` v3.0.1 (`src/visuals/vendor/d3-ease-sin.js`)
- Source: https://github.com/d3/d3-ease/blob/v3.0.1/src/sin.js
- Copyright 2010–2021 Mike Bostock & Copyright 2001 Robert Penner
- License: BSD-3-Clause License

```text
Redistribution and use in source and binary forms, with or without modification,
are permitted provided that the following conditions are met:

1. Redistributions of source code must retain the above copyright notice, this
   list of conditions and the following disclaimer.
2. Redistributions in binary form must reproduce the above copyright notice,
   this list of conditions and the following disclaimer in the documentation
   and/or other materials provided with the distribution.
3. Neither the name of the author nor the names of contributors may be used to
   endorse or promote products derived from this software without specific prior
   written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR CONTRIBUTORS BE LIABLE FOR
ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
(INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON
ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```

### 2.4 `flubber` v0.4.2 ring subset (`src/visuals/vendor/flubber-rings.js`)
- Source: https://github.com/veltman/flubber (`v0.4.2`)
- Copyright (c) 2017 Noah Veltman
- License: MIT License (same MIT permission notice as above)

---

## 3. Host SDK & Build Runtime Dependencies

- **Hana App SDK Runtime (`hana-app/sdk/`, `hana-app/ui/assets/sdk.js`)**:
  Governed by its bundled notices in `hana-app/sdk/THIRD_PARTY_NOTICES.txt` and
  `hana-app/ui/assets/THIRD_PARTY_NOTICES.txt`.
- **MCP Server Bundled Dependencies (`@modelcontextprotocol/sdk`, `@modelcontextprotocol/ext-apps`, `zod`)**:
  MIT / Apache-2.0 / ISC open-source packages declared in `package.json` and `package-lock.json`.
