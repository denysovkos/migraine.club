# Blog style guide

How migraine.club blog posts are written, by a person or by the scheduled **Blog article writer** routine. The publishing schedule and topics are in `docs/blog-calendar.md`. The file format is in `apps/server/content/blog/README.md`.

Every rule here is a requirement unless it says "prefer".

## 1. Voice: a confident expert who respects the reader

- **Be confident.** State what the evidence shows, plainly, and back it with a link. "Triptans stop a migraine attack in about 2 hours for most people who respond to them" beats "triptans may potentially help some people in some cases".
- **Confidence means precision, not overstatement.** If the evidence is weak, say so once, clearly, and move on: "Only two small trials tested this, and their results disagree." Never hedge every sentence.
- **Write to one reader.** Use "you". Use "we" for migraine.club. Assume the reader is smart, tired of vague advice, and lives with migraine or cares for someone who does.
- **Be warm, never sentimental.** Acknowledge that attacks are hard, then give the reader something useful.

## 2. Make it interesting

- **Open with a hook in the first 2 sentences:** a concrete scene, a surprising sourced fact, or the exact question readers ask. Never open with a definition or with "Migraine is a common condition".
- **Each section answers one question** the reader has. Use the question, or a short claim, as the `##` heading.
- **Prefer specific over general:** a real number with its source, a named study, a concrete example ("a 3-hour flight across 2 time zones"). Avoid abstract summaries.
- **Show why it matters to the reader:** what this changes for their next appointment, their diary, their week.
- **End with one sentence that invites discussion on r/MigraineClub,** usually a question about the reader's own experience. No summary paragraph, no "In conclusion".

## 3. Sound like a human, not a template

Do not use these words, phrases or patterns:

- "delve", "navigate" (except literally), "landscape", "realm", "tapestry", "journey" (except travel), "game-changer", "unlock", "empower", "holistic", "crucial", "pivotal", "robust", "seamless", "leverage", "foster"
- "It's important to note", "It's worth noting", "In today's world", "Let's explore", "Let's dive in", "When it comes to", "In conclusion", "Ultimately", "At the end of the day", "Whether you're X or Y"
- Rhetorical question followed straight away by its answer, used more than once per post
- Lists of exactly three adjectives or phrases, used by habit
- A summary sentence at the end of every section
- Em dashes. Use a full stop, a comma or a colon.
- Emoji, exclamation marks, bold in the middle of sentences

Do use contractions ("it's", "don't"), varied sentence openings, and the occasional short sentence for emphasis.

## 4. Clear English, based on ASD-STE100

We use the writing rules of [ASD-STE100 Simplified Technical English](https://www.asd-ste100.org/), adapted for a blog. We apply its sentence and word rules, not its restricted dictionary, so the text stays natural.

- **Sentence length:** 20 words maximum for instructions, 25 words maximum for descriptions. Prefer 15 or fewer.
- **One idea per sentence.** Split sentences joined by "and", "which" or "while" when each part carries its own idea.
- **Paragraphs:** one topic each, 6 sentences maximum.
- **Active voice:** "Doctors use ICHD-3 to diagnose migraine," not "ICHD-3 is used for diagnosis".
- **One word, one meaning, used consistently.** Pick one term and keep it for the whole post: "attack", not "attack", "episode" and "bout" in turn.
- **Simple words:** "use" not "utilize", "help" not "facilitate", "start" not "commence", "about" not "approximately", "show" not "demonstrate".
- **Define every medical term in plain words the first time it appears:** "prodrome (the warning phase that can start hours before the pain)".
- **No idioms, no slang,** and no phrasal verbs with more than one meaning ("put off", "bring up").
- **Numbers:** digits with units ("4 hours", "15 days a month", "1 in 7 people").
- **Lists:** use them for steps and for parallel items. 7 items maximum. Each item is a complete phrase in the same grammatical form.

## 5. Evidence: real, trusted, linked

**Allowed sources only:**

- Peer-reviewed journals, for example *Cephalalgia*, *Headache*, *The Journal of Headache and Pain*, *Neurology*, *The Lancet Neurology*, *JAMA Neurology*, *BMJ*, *NEJM*.
- Systematic reviews and meta-analyses, for example Cochrane Reviews.
- Official classifications and clinical guidelines: [ICHD-3](https://ichd-3.org/) (International Headache Society), American Headache Society consensus statements, European Headache Federation guidelines, NICE, American Academy of Neurology.
- Public health bodies: WHO, NHS, NIH/NINDS.

**Not allowed:** news articles, blogs, forums, Wikipedia, company or product pages, press releases, preprints that aren't peer-reviewed, and AI-generated summaries.

**Rules:**

1. **Every factual claim gets an inline link at the point it's made:** every number, effect size, mechanism, definition and threshold. General common knowledge ("migraine can make light painful") needs no link.
2. **Link to the source itself.** Prefer the DOI (`https://doi.org/10....`) or the PubMed page (`https://pubmed.ncbi.nlm.nih.gov/<id>/`). For classifications and guidelines, link the official page.
3. **Verify every link before you use it:** open it and confirm that the title, authors and year match what you cite, and that the source actually says what you claim. If you can't open or confirm it, remove the claim. Never cite from memory alone.
4. **Report numbers exactly as the source does,** with the population and context ("in adults with episodic migraine, ..."). Don't round them into something stronger, and don't extrapolate.
5. **Never invent** a paper, author, year, journal, number, quote or DOI.
6. **At least 3 different sources per post.** Prefer sources from the last 10 years, unless an older one is the classic or definitive one (for example ICHD-3, or a landmark trial).
7. **End every post with a `## Sources` section:** one list item per source, in the form `Author(s) (year). Title. Journal. [doi or link](URL)`. Use "et al." after the first author when there are more than 2.

## 6. Medical safety

- **Describe evidence; never prescribe.** No doses, no "take X", no advice to start, stop or change any treatment. Where a decision is involved, say "talk to your doctor", and say what to ask.
- **Red flags:** when the topic touches them, say plainly which symptoms need urgent care. These include a sudden severe "worst ever" headache, new weakness, confusion or trouble speaking, fever with a stiff neck, and a headache after a head injury. Link a trusted source (NHS or a guideline).
- **No diagnosis of the reader.** Explain how doctors decide; don't tell the reader what they have.
- **The site adds the not-medical-advice note** to every post. Don't repeat it.

## 7. Format

- **Markdown only as the site renders it:** `##`/`###` headings, paragraphs, `-` and `1.` lists, `**bold**`, `*italic*`, `[links](https://...)`. No images, tables, block quotes, code or HTML.
- **Length:** 700–1,100 words, not counting the Sources section.
- **Title:** sentence case, 70 characters maximum, a clear promise ("Why a headache diary beats memory").
- **Description:** one sentence, 160 characters maximum. It's used in search results, the RSS feed and the post list.
- **Headings:** sentence case, no numbering, no colons in `##` headings.
- **Links to us:** at most one to `/product` (only where it genuinely helps) and one to [r/MigraineClub](https://www.reddit.com/r/MigraineClub/).

## 8. Before you submit: checklist

1. The hook is in the first 2 sentences.
2. No sentence is over 25 words, and every paragraph has 6 sentences or fewer.
3. No phrase from the banned list in section 3.
4. Every factual claim has a verified link to an allowed source, and there are at least 3 sources.
5. A `## Sources` section is present, and every entry matches its link.
6. Nothing prescribes, diagnoses or tells the reader to change treatment.
7. Only the supported Markdown is used, and the post is 700–1,100 words.
