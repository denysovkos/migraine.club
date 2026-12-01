# Blog calendar

The publishing schedule for migraine.club's blog, and the brief for whoever writes the next post: the **Blog article writer** routine (a scheduled Claude Code cloud agent) or a person.

## Cadence

- **Every 3 days** from 2026-12-04 to 2027-03-01 (30 posts). Table A below.
- **Then every Tuesday**, starting 2027-03-09, a week after the last 3-day post. Table B lists the first weeks; after that, the writer adds the next Tuesday and picks a topic not yet covered.
- **Time of day:** a post is on the site from 00:00 UTC on its date, and the Reddit app shares it to r/MigraineClub at **14:00 UTC** that day (09:00 New York, 15:00 Berlin, 16:00 Kyiv), when US mornings and European afternoons overlap.

A post goes out only once its PR is merged. Merge before its date for it to go out on time. If a PR is merged after its date, the post appears right away and reaches Reddit within the hour.

## How to write a post

- **File:** `apps/server/content/blog/<slug>.md`, using the slug in the table. Never rename it once it's merged.
- **Frontmatter:** `title`, `date` (the table date, `YYYY-MM-DD`) and a one-sentence `description`. See `apps/server/content/blog/README.md`.
- **Length:** 600–1,000 words. Short paragraphs, `##` section headings, lists where they help.
- **Supported Markdown only:** `##`/`###` headings, paragraphs, `-` and `1.` lists, `**bold**`, `*italic*`, `[links](https://…)`. No images, tables, code blocks or raw HTML. They don't render on the site.
- **Voice:** plain, warm and direct, written for people living with migraine. Evidence first, no hype, no miracle claims.
- **Medical safety (required):**
  - Describe evidence; never prescribe. No doses, no "take X", no advice to start, stop or change any treatment. Say "talk to your doctor" where a decision is involved.
  - Name sources a reader could check (e.g. ICHD-3, the International Headache Society, national guidelines such as NICE, a named review or trial). Don't invent citations, numbers or study results. If unsure, leave it out.
  - Point to urgent care for red-flag symptoms where relevant (sudden severe "worst ever" headache, weakness, confusion, fever with stiff neck, headache after a head injury).
  - The site adds a not-medical-advice note to every post. Don't repeat it.
- **Links:** at most one natural link to the product (`/product`) and one to [r/MigraineClub](https://www.reddit.com/r/MigraineClub/), usually as a closing question that invites discussion.
- **Avoid overlap:** read the existing posts first and don't repeat their content.

## A. Every 3 days (2026-12-04 to 2027-03-01)

| Date | Day | Slug | Title | Angle |
|---|---|---|---|---|
| 2026-12-04 | Fri | `how-to-tell-migraine-from-tension-headache` | Migraine or tension-type headache? How doctors tell them apart | The ICHD-3 features that separate the two, and why the answer changes treatment. |
| 2026-12-07 | Mon | `medication-overuse-headache-explained` | Medication-overuse headache: the 10- and 15-day thresholds | What MOH is, the ICHD-3 day counts, and why tracking medication days matters. |
| 2026-12-10 | Thu | `sleep-and-migraine` | Sleep and migraine: why regular beats long | Sleep timing and regularity as a factor; what observational studies show. |
| 2026-12-13 | Sun | `weather-and-migraine` | Can the weather really trigger a migraine? | Pressure, temperature and humidity: what the evidence says and doesn't. |
| 2026-12-16 | Wed | `holiday-season-migraine` | Getting through the holidays with migraine | Late nights, alcohol, skipped meals and travel: planning around common triggers. |
| 2026-12-19 | Sat | `migraine-with-aura` | Migraine with aura: what's happening and when to worry | Typical aura symptoms, how common it is, and symptoms that need urgent care. |
| 2026-12-22 | Tue | `travelling-with-migraine` | Travelling with migraine | Flights, time zones, packing medication and keeping routines on the road. |
| 2026-12-25 | Fri | `caffeine-and-migraine` | Caffeine and migraine: friend or foe? | Caffeine in acute treatment, withdrawal headache, and keeping intake steady. |
| 2026-12-28 | Mon | `migraine-goals-for-the-new-year` | Realistic migraine goals for the new year | Turning vague resolutions into trackable goals you can discuss with your doctor. |
| 2026-12-31 | Thu | `reading-your-headache-diary` | Reading your own headache diary: pattern or coincidence? | How to look for patterns without fooling yourself; base rates and small samples. |
| 2027-01-03 | Sun | `triptans-general-guide` | Triptans: a plain-language guide | How triptans work, timing, common side effects, and questions to ask your doctor. |
| 2027-01-06 | Wed | `when-preventive-treatment-is-considered` | When do doctors consider preventive treatment? | Attack frequency and impact thresholds, and how success is usually measured. |
| 2027-01-09 | Sat | `menstrual-migraine` | Menstrual migraine: the hormone connection | Why oestrogen changes matter, how to spot the pattern, and tracking your cycle. |
| 2027-01-12 | Tue | `hydration-and-migraine` | Does drinking more water help migraine? | What the limited trials show, and practical hydration habits. |
| 2027-01-15 | Fri | `exercise-and-migraine` | Exercise and migraine | Exercise as a trigger and as prevention; starting gently. |
| 2027-01-18 | Mon | `light-sensitivity-and-screens` | Light sensitivity and screens | Photophobia during and between attacks; practical screen and lighting adjustments. |
| 2027-01-21 | Thu | `stress-and-let-down-headache` | Stress and the weekend let-down headache | Why attacks can come after stress ends, and evening out the stress curve. |
| 2027-01-24 | Sun | `food-triggers-what-the-evidence-says` | Food triggers: what the evidence actually says | Chocolate, cheese, MSG and elimination diets; cravings versus triggers. |
| 2027-01-27 | Wed | `chronic-migraine-explained` | Chronic migraine: what 15 headache days a month means | The ICHD-3 definition, why it matters for treatment options, and counting days. |
| 2027-01-30 | Sat | `hit6-and-midas-explained` | HIT-6 and MIDAS: the questionnaires your doctor uses | What they measure, how they're scored, and why a change in score matters. |
| 2027-02-02 | Tue | `preparing-for-a-neurologist-appointment` | Getting the most out of a neurologist appointment | What to bring, what to ask, and a one-page summary template. |
| 2027-02-05 | Fri | `migraine-at-work` | Migraine at work | Talking to your employer, reasonable adjustments, and planning for attack days. |
| 2027-02-08 | Mon | `cgrp-treatments-overview` | CGRP treatments: an overview | What CGRP is, the treatment classes that target it, and who they're considered for. |
| 2027-02-11 | Thu | `vestibular-migraine` | Vestibular migraine: when migraine means dizziness | Symptoms, how it's diagnosed, and why it's often missed. |
| 2027-02-14 | Sun | `migraine-and-relationships` | Migraine and the people around you | Explaining migraine to partners, family and friends, and asking for help. |
| 2027-02-17 | Wed | `non-drug-approaches` | Non-drug approaches with evidence behind them | Relaxation training, CBT, biofeedback and what the trials show. |
| 2027-02-20 | Sat | `migraine-in-children` | Migraine in children and teenagers | How it can look different in kids, and when to see a doctor. |
| 2027-02-23 | Tue | `headache-red-flags` | When a headache is an emergency | Red-flag symptoms that need urgent medical care, plainly listed. |
| 2027-02-26 | Fri | `migraine-postdrome` | Postdrome: the migraine hangover | The phase after the pain: symptoms, how long it lasts, and recovery. |
| 2027-03-01 | Mon | `three-months-of-tracking` | Three months of tracking: what to look for | Reviewing a quarter of diary data: frequency, medication days and triggers. |

## B. Weekly, on Tuesdays (from 2027-03-09)

| Date | Day | Slug | Title | Angle |
|---|---|---|---|---|
| 2027-03-09 | Tue | `migraine-and-pregnancy` | Migraine during pregnancy and breastfeeding | What tends to change, and why treatment decisions need a doctor. |
| 2027-03-16 | Tue | `neck-pain-and-migraine` | Neck pain and migraine | Why neck pain is common in attacks and what it does and doesn't mean. |
| 2027-03-23 | Tue | `allodynia` | Allodynia: when your hair hurts | Skin sensitivity during attacks and why it matters for treatment timing. |
| 2027-03-30 | Tue | `migraine-myths` | Five migraine myths, checked | Common beliefs set against the evidence. |

After the last row, the writer adds the next Tuesday with a new topic (not covered by any post above or in `apps/server/content/blog/`), in the same PR as the post.
