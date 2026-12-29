## ADDED Requirements

### Requirement: SourceChoiceCard is a column

`SourceChoiceCard` SHALL put its icon tile above the text (a column, `space-3` apart), its title in `body-strong` and its line in `body`, in place of the tile beside `title` and `label` text (Figma 751:28120).

#### Scenario: The data step

- **WHEN** the two cards are shown
- **THEN** each has the tile above its title

### Requirement: The idle ideas canvas illustration

The empty canvas with "Start from an idea" SHALL draw its illustration at 432 by 192 px, the size of the waiting canvas, so it does not change size when an answer arrives (Figma 747:27230). The start screen keeps 324 by 144 px.

#### Scenario: After a text answer

- **WHEN** a dashboard with no widget gets an answer that adds nothing
- **THEN** the illustration stays 432 by 192 px
