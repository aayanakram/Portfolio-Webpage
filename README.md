# Portfolio of Aayan Akram

A [Next.js](https://nextjs.org) site that is built into plain files and served by [Cloudflare Workers](https://developers.cloudflare.com/workers/).

## Run it

Needs Node.js 22.19 or newer.

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). `npm run build` and then `npm start` runs it at the same address the way Cloudflare does, with a local database for the focus hours.

## Host it

- `wrangler.jsonc` has the settings, `worker/index.ts` answers `/api/focus`, and everything else is a file from `out/`.
- [city.aayan.ca](https://city.aayan.ca) is the page `/city` of the same site. Cloudflare adds that address on the first deployment that has it in `routes`. The story and its order are in `lib/city/story.ts`, and the streets follow from it. Each object stands in a place of its own, such as a machine hall or a radar station: `lib/city/sites.ts` lays those out, with the parts from `yard.ts`, and `plot.ts` draws them. The letters of the signs are outlines in `letters.ts`, which has the capital letters and `c` only.
- Build command `npm run build`, deploy command `npm run deploy`.
- The first deployment creates the database for the focus hours. They are recorded once the secret `FOCUS_KEY` is set in Cloudflare. Keep it out of this repository.
- `/hours` is a page for the owner, linked from nowhere: with the `FOCUS_KEY` as its password it corrects the focus time of a day (table `focus_fixes`).
- Just after midnight in Toronto the total of each finished day is saved in the table `focus_days`. Later changes to the rules in `lib/focus/hours.ts` start the saving over from the recorded opens and closes.
