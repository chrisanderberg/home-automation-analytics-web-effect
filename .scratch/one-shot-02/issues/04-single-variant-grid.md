# 04: Identify leading models within one variant

Status: ready-for-agent
Blocked by: 02, 03

**What to build:** Let the operator scan a condition’s column for the leading model or joint leaders and inspect the evidence for that choice.

- [ ] From home, open the single-variant report. Verify all configured model rows and condition columns persist across variant changes, including wholly unobserved axes.
- [ ] Rank all rankable combinations in the selected variant by exact stationary acceptability. Verify competition ranks, exact ties, and distinct ranks for scores equal only after rounding.
- [ ] Show readable numeric ranks, a green–yellow–red legend, and the color at the midpoint of the positions occupied by each tie group.
- [ ] Visibly distinguish missing observations from observed but unrankable cells. Exercise zero duration in either state, zero transitions, and a single observed direction that retains its rank with a warning.
- [ ] Inspect both scores, four counters, and diagnostics for one result. Equal durations of 100 ms with three transitions into acceptable and one out give 50% observed and 75% stationary acceptability.
