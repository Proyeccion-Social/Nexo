# planner-web Specification

## Purpose

Serve a navigable web interface for the planner from the same application, so students can use the catalog, rules and schedules from a browser without a separate frontend deployment.

## Requirements

### Requirement: R027 - Navigable planner interface
The application SHALL serve under /app/ a web interface offering a seven-day weekly grid, subject search with campus and plan filters, visual elective differentiation, credit counter, notes, colors, dragging of manual blocks only, history, progress, dark mode, guest mode, an SGA enrollment guide and notices that the platform is not official.

#### Scenario: Open the interface
- **WHEN** a browser requests /app/
- **THEN** the application returns the HTML interface while GET / keeps its previous behavior

#### Scenario: Guest planning
- **WHEN** a visitor without a session adds groups in the interface
- **THEN** the schedule is validated with the public validation and kept only in the browser

### Requirement: R028 - Export and print
The interface SHALL export the visible schedule as a PNG image, as PDF through the browser print dialog, and print it on landscape letter paper.

#### Scenario: Export image
- **WHEN** a student chooses to export the schedule as an image
- **THEN** the browser downloads a PNG with the weekly grid and its entries

#### Scenario: Print
- **WHEN** a student prints the schedule
- **THEN** the print layout uses landscape letter paper and shows only the schedule
