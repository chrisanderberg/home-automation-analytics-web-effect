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
