# Blog calendar

The publishing schedule for migraine.club's blog, and the brief for whoever writes the next post: the **Blog article writer** routine (a scheduled Claude Code cloud agent) or a person.

## Cadence

- **Every 3 days** from 2026-12-04 to 2027-03-01 (30 posts), plus one extra post on 2027-01-07. Table A below.
- **Then every Tuesday**, starting 2027-03-09, a week after the last 3-day post. Table B lists the first weeks; after that, the writer adds the next Tuesday and picks a topic not yet covered.
- **Time of day:** a post is on the site from 00:00 UTC on its date, and the Reddit app shares it to r/MigraineClub at **14:00 UTC** that day (09:00 New York, 15:00 Berlin, 16:00 Kyiv), when US mornings and European afternoons overlap.

A post goes out only once its PR is merged. Merge before its date for it to go out on time. If a PR is merged after its date, the post appears right away and reaches Reddit within the hour.

## How to write a post

**Never give medical advice.** The blog informs; it never tells the reader what to do about their health. This is section 0 of the style guide and overrides everything else.

**Follow `docs/blog-style-guide.md`:** voice, clear English (ASD-STE100 rules), trusted and linked sources only, medical safety, format and a pre-submit checklist. In short:

- **File:** `apps/server/content/blog/<slug>.md`, using the slug in the table. Never rename it once it's merged.
- **Frontmatter:** `title`, `date` (the table date, `YYYY-MM-DD`) and a one-sentence `description`. See `apps/server/content/blog/README.md`.
- **Avoid overlap:** read the existing posts first and don't repeat their content.

## A. Every 3 days (2026-12-04 to 2027-03-01)

| Date | Day | Slug | Title | Angle |
|---|---|---|---|---|
| 2026-12-04 | Fri | `how-to-tell-migraine-from-tension-headache` | Migraine or tension-type headache? How doctors tell them apart | The ICHD-3 features that separate the two, and why the answer changes treatment. |
| 2026-12-07 | Mon | `medication-overuse-headache-explained` | Medication-overuse headache: the 10- and 15-day thresholds | What MOH is, the ICHD-3 day counts, and what studies found about it. |
| 2026-12-10 | Thu | `sleep-and-migraine` | Sleep and migraine: why regular beats long | What observational studies show about sleep timing, regularity and migraine. |
| 2026-12-13 | Sun | `weather-and-migraine` | Can the weather really trigger a migraine? | Pressure, temperature and humidity: what the evidence says and doesn't. |
| 2026-12-16 | Wed | `holiday-season-migraine` | Getting through the holidays with migraine | Late nights, alcohol, skipped meals and travel: what studies found about these as reported triggers. |
| 2026-12-19 | Sat | `migraine-with-aura` | Migraine with aura: what's happening and when to worry | Typical aura symptoms, how common it is, and symptoms that need urgent care. |
| 2026-12-22 | Tue | `travelling-with-migraine` | Travelling with migraine | What research says about air travel, time zones and disrupted routines in people with migraine. |
| 2026-12-25 | Fri | `caffeine-and-migraine` | Caffeine and migraine: friend or foe? | Caffeine in combination medicines, caffeine-withdrawal headache in ICHD-3, and what studies found about intake. |
| 2026-12-28 | Mon | `migraine-goals-for-the-new-year` | Realistic migraine goals for the new year | Measures doctors and trials use (headache days, MIDAS, HIT-6) and why they make goals concrete to discuss with a doctor. |
| 2026-12-31 | Thu | `reading-your-headache-diary` | Reading your own headache diary: pattern or coincidence? | Why patterns in small personal datasets mislead, explained with base rates and published diary research. |
| 2027-01-03 | Sun | `triptans-general-guide` | Triptans: a plain-language guide | How triptans work, what trials measured, known side effects from the evidence, and questions to bring to a doctor. |
| 2027-01-06 | Wed | `when-preventive-treatment-is-considered` | When do doctors consider preventive treatment? | Attack frequency and impact thresholds, and how success is usually measured. |
| 2027-01-07 | Thu | `is-my-migraine-preventive-working` | Is my migraine preventive working? How doctors measure it | An extra post between two dates: the NICE review points, the 50% yardstick and why a baseline matters. The 6 January post covers when prevention is considered, this one how it is judged. |
| 2027-01-09 | Sat | `menstrual-migraine` | Menstrual migraine: the hormone connection | What research shows about oestrogen and attacks, and how ICHD-3 defines menstrual migraine. |
| 2027-01-12 | Tue | `migraine-days-vs-headache-days` | Migraine days vs headache days: how they are counted | How ICHD-3 and researchers define the two counts, and what a diary needs to record. |
| 2027-01-15 | Fri | `exercise-and-migraine` | Exercise and migraine | What studies found about exercise as a reported trigger and in prevention trials. |
| 2027-01-18 | Mon | `light-sensitivity-and-screens` | Light sensitivity and screens | Photophobia during and between attacks, and what research found about screens and light. |
| 2027-01-21 | Thu | `stress-and-let-down-headache` | Stress and the weekend let-down headache | What studies found about attacks after stress ends. |
| 2027-01-24 | Sun | `food-triggers-what-the-evidence-says` | Food triggers: what the evidence actually says | Chocolate, cheese, MSG and elimination diets; cravings versus triggers. |
| 2027-01-27 | Wed | `chronic-migraine-explained` | Chronic migraine: what 15 headache days a month means | The ICHD-3 definition, why it matters for treatment options, and counting days. |
| 2027-01-30 | Sat | `hit6-and-midas-explained` | HIT-6 and MIDAS: the questionnaires your doctor uses | What they measure, who made them, and what studies say a change can mean. The questionnaires are licensed: print no questions, answer options, scoring rules or score bands. |
| 2027-02-02 | Tue | `preparing-for-a-neurologist-appointment` | Getting the most out of a neurologist appointment | What information doctors use to assess migraine, and questions people bring to appointments. Link to `/neurology-appointment-checklist`. |
| 2027-02-05 | Fri | `migraine-at-work` | Migraine at work | What research shows about migraine's impact on work, and how disability and workplace rules describe it. |
| 2027-02-08 | Mon | `cgrp-treatments-overview` | CGRP treatments: an overview | What CGRP is, the treatment classes that target it, and who they're considered for. |
| 2027-02-11 | Thu | `vestibular-migraine` | Vestibular migraine: when migraine means dizziness | Symptoms, how it's diagnosed, and why it's often missed. |
| 2027-02-14 | Sun | `migraine-and-relationships` | Migraine and the people around you | What research shows about migraine's effect on family and relationships. |
| 2027-02-17 | Wed | `non-drug-approaches` | Non-drug approaches with evidence behind them | Relaxation training, CBT, biofeedback and what the trials show. |
| 2027-02-20 | Sat | `migraine-in-children` | Migraine in children and teenagers | How ICHD-3 and paediatric research describe migraine in children and teenagers. |
| 2027-02-23 | Tue | `headache-red-flags` | When a headache is an emergency | The red-flag symptoms listed by the NHS and headache guidelines, quoted and linked. |
| 2027-02-26 | Fri | `migraine-postdrome` | Postdrome: the migraine hangover | The phase after the pain: what studies report about its symptoms and duration. |
| 2027-03-01 | Mon | `three-months-of-tracking` | Three months of tracking: what to look for | How doctors and trials read diary data: headache days, medication days and patterns. |

## B. Weekly, on Tuesdays (from 2027-03-09)

| Date | Day | Slug | Title | Angle |
|---|---|---|---|---|
| 2027-03-09 | Tue | `migraine-diary-privacy` | Where does your migraine diary go? | Questions to ask about any health app: where data is stored, who can read it, whether it is sold, how to export and delete it. Name no app. |
| 2027-03-16 | Tue | `pwa-or-app-store` | Web app or app store: what it means for a health diary | How an installed web app differs from a store app: updates, offline use, notifications and permissions. Name no other app. |
| 2027-03-23 | Tue | `headache-free-days-are-data` | Why headache-free days are data | What missing days do to a count, and how diary studies handle them. |
| 2027-03-30 | Tue | `migraine-and-pregnancy` | Migraine during pregnancy and breastfeeding | What research shows about migraine during pregnancy and breastfeeding; every treatment decision belongs to a doctor. |
| 2027-04-06 | Tue | `neck-pain-and-migraine` | Neck pain and migraine | Why neck pain is common in attacks and what it does and doesn't mean. |
| 2027-04-13 | Tue | `allodynia` | Allodynia: when your hair hurts | Skin sensitivity during attacks and why it matters for treatment timing. |
| 2027-04-20 | Tue | `migraine-myths` | Five migraine myths, checked | Common beliefs set against the evidence. |
| 2027-04-27 | Tue | `hydration-and-migraine` | Does drinking more water help migraine? | What the few trials on water intake and headache found, and their limits. |

After the last row, the writer adds the next Tuesday with a new topic (not covered by any post above or in `apps/server/content/blog/`), in the same PR as the post.
