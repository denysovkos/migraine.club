package blog

// The author every post is credited to: the byline, the article's JSON-LD and
// /api/blog/posts all read it from here.
//
// TODO(author): no author name is configured yet, so posts are credited to the
// project. To credit a person, set AuthorName to the name they agreed to
// publish and AuthorIsPerson to true. Never put the operator's name here
// (apps/client/src/features/legal/operator.ts): they do not publish it.
const (
	AuthorName     = "Migraine Club"
	AuthorIsPerson = false
)
