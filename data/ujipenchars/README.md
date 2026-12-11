# UJI Pen Characters

Zdroj: D. Llorens, F. Prat, A. Marzal, J. M. Vilar, _UJI Pen Characters_
(UJIpenchars, verze 1, Universitat Jaume I, 2007), UCI Machine Learning
Repository. Licence: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).

Soubory jsou beze změn, převzaté z veřejné kopie v repozitáři
https://github.com/trishaapv/stroke-based_handwriting_recognition (složka
`data`, commit 1a6db99d42b50f2c720ef82f4683daec82084131), protože server UCI
není z cloudového prostředí dostupný. Popis sady je v `uji.names`.

- `UJIpenchars-w01` až `-w11`: 11 pisatelů, každý každý znak 2×
  (malá a velká písmena a číslice), formát podobný UNIPEN.
- Do hry se z nich připravují jen vzory velkých písmen (upravené dílo podle
  CC BY 4.0): `node tools/recognition/make_letter_templates.mjs` →
  `src/shared/logic/letterTemplates.ts` (#222). Testy rozpoznávání
  vynechávají vzory téhož pisatele.
