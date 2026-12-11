# Adding real temple photographs

"Shiva around India" shows a drawing for each temple until a real photograph is added. To add one:

1. Save the photograph as `public/temples/<id>.webp`, about 1200 x 675 pixels (16:9), under 250 KB. The ids are in `public/data/shiva-temples.json`, for example `kedarnath.webp`, `kashi-vishwanath.webp`, `rameshwaram.webp`.
2. If the photograph needs a credit, add it to `public/data/temple-credits.json`, for example `{ "kedarnath": "Name of the photographer, licence" }`. It is shown on the photo.
3. Redeploy. A temple with a photograph uses it; the rest keep their drawing.

Only use photographs you own, have a licence for, or that are free to use with the right credit (for example, images on Wikimedia Commons under a Creative Commons licence). Keep a note of where each came from.
