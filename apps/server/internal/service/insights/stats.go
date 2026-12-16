package insights

// Wilson is the 95% Wilson score interval of successes out of total, for
// other analyses that want the same conservative statistics as insights.
func Wilson(successes, total int) (low, high float64) { return wilson(successes, total) }

// FisherP is the two-sided Fisher exact p-value of a 2x2 table: exposedA of
// totalA against exposedB of totalB.
func FisherP(exposedA, totalA, exposedB, totalB int) float64 {
	return fisherP(exposedA, totalA, exposedB, totalB)
}
