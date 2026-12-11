# Second web one-shot friction log

## Ticket 01

- The workstation's Node 22.22.1 lacks native TypeScript stripping. Alchemy's Node runtime requires at least 24.11.1, so development and deployment use Node 24.
- Alchemy's Docker provider requires Effect 4.2. Foldkit pins Effect and its browser platform to the 4.1 series. The deployment has its own lockfile so a fresh install can use both.

## Ticket 06

- Alchemy spent about 52 seconds creating the fresh Docker deployment, almost all of it in the image build. The home page returned HTTP 200 once the container was created.
- The first Chromium assertions needed two corrections. The comparison appends condition identifiers to display names, and the CSV uses CRLF line endings. The corrected trial checks the visible labels and normalizes CSV line endings before comparing totals.
- During overlapping local and Docker test runs, the existing configuration test hit `net::ERR_ABORTED` when returning home after editing Dusk dimming. It passed in the Docker run and on a serial local rerun. The cause was not established.
- The port change replaced the container under a new name and kept the same volume. Looking up the old name after redeployment failed, so the replacement was inspected by its stage. The browser and CSV checks passed again on the new port with setup disabled. Alchemy destroy removed the trial container, volume, and image.
- A second fresh checkout under `/tmp` hit filesystem write error -122 during dependency installation. A checkout and temporary directory on the home filesystem let verification continue.
- Operator feedback is pending. Chromium established that both reports can be reached from home and that their results match the sample. The unaided human trial is still needed to judge discoverability and the usefulness of the evidence.

## Integrated CodeRabbit verification

- The runtime image does not need src/report-ranking.ts. Its only importers are src/browser/single-variant.ts and src/browser/comparison.ts. Vite bundles both. All ten Playwright tests, including both reports, passed against the Alchemy Docker image.
- formatPercent handles the sign separately from the magnitude. A direct Node assertion on -1/8 returned -12.50%. tests/comparison.spec.ts verifies negative, positive, and zero percentage-point change in the UI.
- assessEvidence returns an exact ratio object for valid zero stationary acceptability. A direct Node assertion with equal positive durations and one transition only into unacceptable verified numerator 0n, denominator 100n, and the one-direction warning.
- tests/configuration.spec.ts now generates unique control IDs and display names per test invocation, including reruns against a persistent database.
- The README documents JSON integer tokens as the observation counter contract. Forms such as 100.0 and 1e2 are outside that contract. Canonical integer tokens are decoded exactly before they can round through a JavaScript Number. tests/evidence.spec.ts verifies exact large integers and the signed 64-bit bound.

The next review requested three fixes. The browser now retains HTTP status for non-JSON errors, acknowledges successful saves without decoding the response body, and renders whichever report axis is configured. Evidence loads before definitions because definitions can be created or renamed and their IDs cannot be changed or deleted. Any definition referenced by that evidence is available when the axes load. The shared identifier pattern rejects slashes, so the pair separator cannot occur inside an ID. The pattern compiles in Unicode sets mode and accepts hyphenated IDs.
