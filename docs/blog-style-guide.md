# Blog style guide

How migraine.club blog posts are written, by a person or by the scheduled **Blog article writer** routine. The publishing schedule and topics are in `docs/blog-calendar.md`. The file format is in `apps/server/content/blog/README.md`.

Every rule here is a requirement unless it says "prefer".

## 0. The absolute rule: never give medical advice

This rule overrides every other rule in this guide, including "be confident".

- **The blog informs. It never advises.** It explains what migraine is, how doctors classify and assess it, and what published research found. It never tells the reader what to do about their health.
- **Never write:** a dose; "take", "try", "use", "avoid", "start", "stop", "switch", "increase", "reduce" or "cut out" about any medicine, supplement, food, drink, sleep, exercise or other health behaviour; "you should"; "we recommend"; "this will help you"; "this works"; "the best treatment is"; any self-diagnosis ("if you have X, you have Y").
- **Write instead:** what a named source found, attributed to it. "In a 2019 trial of 600 adults, ... ([link](...)).", "ICHD-3 defines ... as ...", "The NHS lists these symptoms as needing urgent care: ...". The reader draws their own conclusions with their doctor.
- **Confidence applies to facts, never to advice.** Be confident about what a study or classification says. Never be confident that something will work for the reader.
- **Any health decision belongs to the reader and their doctor.** Say so plainly where a decision comes up. You may list questions the reader could bring to their doctor, but never a suggested answer.
- **Urgent symptoms:** where the topic touches them, quote or closely paraphrase the list from a trusted public health source (NHS, NINDS or a guideline), link it, and stop there. Don't add your own list or your own instructions.
- **When unsure whether a sentence is advice, it is advice.** Rewrite it as a sourced fact, or delete it.

## 1. Voice: a confident expert who respects the reader

- **Be confident about facts.** State what the evidence shows, plainly, attributed to its source and linked. "In the trials pooled by this Cochrane review, ..." beats "some research may possibly suggest that ...". Confidence never turns into advice (section 0).
- **Confidence means precision, not overstatement.** If the evidence is weak, say so once, clearly, and move on: "Only two small trials tested this, and their results disagree." Never hedge every sentence.
- **Write to one reader.** Use "you". Use "we" for migraine.club. Assume the reader is smart, tired of vague advice, and lives with migraine or cares for someone who does.
- **Be warm, never sentimental.** Acknowledge that attacks are hard, then give the reader something useful.

## 2. Make it interesting

- **Open with a hook in the first 2 sentences:** a concrete scene, a surprising sourced fact, or the exact question readers ask. Never open with a definition or with "Migraine is a common condition".
- **Each section answers one question** the reader has. Use the question, or a short claim, as the `##` heading.
- **Prefer specific over general:** a real number with its source, a named study, a concrete example ("a 3-hour flight across 2 time zones"). Avoid abstract summaries.
- **Show why it matters to the reader:** what it helps them understand, notice or ask their doctor about. Never what they should do.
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
- For posts about privacy: EU law on [EUR-Lex](https://eur-lex.europa.eu/), and the guidance of the European Data Protection Board and national data protection authorities.
- For posts about web apps: [W3C](https://www.w3.org/) specifications and [MDN](https://developer.mozilla.org/).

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

Section 0 applies in full. In addition:

- **No diagnosis.** Explain how doctors decide. Never tell the reader what they have, or that they don't have something.
- **No comparisons that read as choices:** don't rank treatments, products or approaches for the reader ("X is better than Y for you"). Report what a named comparison study found, with its population and limits.
- **The site adds the not-medical-advice note** to every post. Don't repeat it, and don't rely on it: the text itself must contain no advice.

## 7. Format

- **Markdown only as the site renders it:** `##`/`###` headings, paragraphs, `-` and `1.` lists, `**bold**`, `*italic*`, `[links](https://...)`. No images, tables, block quotes, code or HTML.
- **Length:** 700–1,100 words, not counting the Sources section.
- **Title:** sentence case, 70 characters maximum, a clear promise ("Why a headache diary beats memory").
- **Description:** one sentence, 160 characters maximum. It's used in search results, the RSS feed and the post list.
- **Headings:** sentence case, no numbering, no colons in `##` headings.
- **Links to us:** 2 or 3 links to other pages of this site, in sentences where they help the reader, at least one of them to `/product`, `/tour` or `/install`. The others usually lead to related posts, or to `/neurology-appointment-checklist`, `/migraine-diary-template` or `/free-migraine-tracker`. Link only to posts that are live on the day the reader sees the link. Plus one link to [r/MigraineClub](https://www.reddit.com/r/MigraineClub/). A test checks the count and the targets.
- **The page adds the rest:** the byline, both dates, the not-medical-advice note and the closing invitation to try the app. Don't write them into the post.

## 8. Before you submit: checklist

1. **No medical advice anywhere (section 0):** no doses, no "take/try/avoid/start/stop/should/recommend" about health, no self-diagnosis. Every health statement is a sourced fact.
2. The hook is in the first 2 sentences.
3. No sentence is over 25 words, and every paragraph has 6 sentences or fewer.
4. No phrase from the banned list in section 3.
5. Every factual claim has a verified link to an allowed source, and there are at least 3 sources.
6. A `## Sources` section is present, and every entry matches its link.
7. Nothing diagnoses, ranks treatments for the reader, or tells the reader to change anything.
8. Only the supported Markdown is used, and the post is 700–1,100 words.
9. 2 or 3 links lead to other pages of this site, at least one to `/product`, `/tour` or `/install`.
10. A revised post has a new `updated` date in its frontmatter.
