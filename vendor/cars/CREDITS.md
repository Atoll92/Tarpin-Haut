# Cars of the streets

Four models from Sketchfab, each under the Creative Commons Attribution 4.0 licence (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/).
The original files as downloaded on 1 December 2026 (GLB conversions offered by Sketchfab) are in `src/`.

| Model | Author | Page |
|---|---|---|
| « 1998 Renault Clio Low Poly » | Schafter | https://sketchfab.com/3d-models/212ee06a46d84f5db75af96e8f30007e |
| « Peugeot 206 1999 V2 » | LEON elenaisakova248 | https://sketchfab.com/3d-models/bc00b4937b544e739a440d013d196bd1 |
| « Nouvelle Peugeot 208 - lowpoly » | Gruny (grunystudio) | https://sketchfab.com/3d-models/3d4a1578573645de9a2915e93b7edcf7 |
| « Renault Megane I (PS 1 Low-poly) » | aleko2144 | https://sketchfab.com/3d-models/79157fd9f60c42138807d2c42c60228c |

Changes made for the game (`tools/pipeline/cars/mkcars.py`): each model is brought to the real size of the car, turned nose to +Z and set on
its wheels; its meshes are merged (of the 208, which comes twice in its file, one car is kept; a stray triangle of the Mégane is left out);
its texture is reduced to 256 px and repainted in ten body colours. The results are `cars.json` and `cars.webp`.
