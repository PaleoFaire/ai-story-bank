# The AI Story Bank

A [Rational Optimist Society](https://rationaloptimistsociety.com) project.

**Live: https://paleofaire.github.io/ai-story-bank**

149 true, sourced stories of artificial intelligence doing something good — curing
disease, catching cancer early, restoring lost abilities, teaching children,
protecting the planet.

Nuclear power and supersonic flight were both effectively banned for fifty years,
not because they didn't work, but because of the stories told about them. In 1964
the FAA dropped 1,253 sonic booms on Oklahoma City to see whether Americans could
live with supersonic flight. Nearly 73% said they could. About 3% objected
strongly — and that 3% was enough. This project exists because AI is on the same
path, and the counter-argument has to be concrete.

## The three rules

1. **It happened.** No demos, no promises, no "coming soon."
2. **It's measured.** A number, with a stated baseline.
3. **It has receipts.** 412 primary sources — papers, regulatory filings,
   government records — not press releases.

## We publish our own counter-evidence

A bank that only carries good news is propaganda. This one includes the AI
stethoscope trial that failed because 80% of GP practices never used the device;
the randomised trial where doctors given GPT-4 did no better than doctors without
it; and the school whose own homeschool arm learned at 1x while its campus arm hit
2.6x. 115 of the 149 stories carry a published caveat naming their limits.

Several widely circulated claims were investigated and **rejected** — including a
much-shared story about a child saved by a drone-delivered antivenom flight, whose
delivery number appears nowhere and whose central detail contradicts the
operator's own published figures. Where a number was corrected, the story says so.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole site. Self-contained, no external requests, works offline. |
| `stories.json` | The underlying data, so anyone can audit or reuse it. |
| `feed.xml` | RSS feed of every story, newest additions first. Built by `build-feed.js`; don't edit by hand. |
| `build-feed.js` | Rebuilds `feed.xml` from `stories.json`. Plain Node, no dependencies. |
| `og-image.png` | Social share card. |

## Story links

Every story has a permanent link: the site address plus `#` and the story's id, for
example `…/#casey-harrell`. Older links in the form `#s/casey-harrell` still work.
The id is also the story's identity in the RSS feed, so never rename the id of a
story that is already live.

## Adding or changing a story

1. Make the same change in `stories.json` and in the `STORIES` array inside
   `index.html`. The two must match; `build-feed.js` refuses to run if they don't.
2. Give a new story an `"added": "YYYY-MM-DD"` field. Stories without one are dated
   by the first commit of `stories.json` that contains them, so the script never
   guesses a date.
3. Run `node build-feed.js` and commit `feed.xml` with the change.
   `node build-feed.js --check` says whether the feed is out of date.

## Corrections

Found an error? Open an issue. Getting it right matters more than the count.
