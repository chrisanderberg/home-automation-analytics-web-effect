# Second web one-shot friction log

## Ticket 01

- The workstation's Node 22.22.1 lacks native TypeScript stripping. Alchemy's Node runtime requires at least 24.11.1, so development and deployment use Node 24.
- Alchemy's Docker provider requires Effect 4.2. Foldkit pins Effect and its browser platform to the 4.1 series. The deployment has its own lockfile so a fresh install can use both.
