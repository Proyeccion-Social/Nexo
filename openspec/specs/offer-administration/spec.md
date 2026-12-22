# offer-administration Specification

## Purpose

Let administrators load the official semester course offer from the published PDF schedules, choose the active semester and register subject credits, keeping the offer consistent when a load fails or is repeated.

## Requirements

### Requirement: R065 - Administration access
The application SHALL reserve the administration interface and every /api/v1/admin route to accounts whose current role in the database is ADMINISTRADOR.

#### Scenario: Request without token
- **WHEN** a caller requests an /api/v1/admin route without a bearer token
- **THEN** the response is 401

#### Scenario: Student account
- **WHEN** an authenticated account with role ESTUDIANTE requests an /api/v1/admin route
- **THEN** the response is 403 and the interface does not show the Administrar tab

#### Scenario: Administrator account
- **WHEN** an authenticated account with role ADMINISTRADOR opens the interface
- **THEN** the Administrar tab is visible and its routes respond

### Requirement: R066 - Upload of semester schedule PDF files
The application SHALL let an administrator upload from 1 to 10 PDF schedule files of up to 10 MB each for a semester code of the form YYYY-1 or YYYY-3, process them in the background, report the load status and finish with a summary of plans, subjects, groups, sessions, removed groups and subjects without credits. Only one load SHALL run at a time.

#### Scenario: Accepted upload
- **WHEN** an administrator uploads valid PDF files for semester 2026-1
- **THEN** the response is 202 with a load identifier in status processing, and querying it later returns done with the summary

#### Scenario: File that is not a PDF
- **WHEN** an administrator uploads a file whose content does not start as a PDF
- **THEN** the response is 400 and no load starts

#### Scenario: Concurrent load
- **WHEN** an administrator starts a load while another one is processing
- **THEN** the response is 409 and the running load continues

### Requirement: R067 - Atomic and repeatable load
A load SHALL either apply completely or leave the offer unchanged and report the error. Repeating a load with the same files SHALL produce the same groups and sessions without duplicates and SHALL keep the credits already registered. Consecutive hours of a group on the same day and room SHALL form a single session.

#### Scenario: Unreadable files
- **WHEN** the extraction of an uploaded file fails
- **THEN** the load ends as failed with a message and the semester offer is unchanged

#### Scenario: Repeated load
- **WHEN** an administrator loads the same files twice and registered 3 credits for a subject in between
- **THEN** the second load leaves the same number of groups and sessions and the subject keeps 3 credits

#### Scenario: Consecutive hours
- **WHEN** a PDF lists a group on Monday 6-7 and 7-8 in the same room
- **THEN** the group has one Monday session from 6 to 8

### Requirement: R068 - Optional removal of missing groups
Removing groups that no longer appear SHALL happen only when the administrator requests it for a load. It SHALL only affect groups of the subjects and curricular projects included in the loaded files for that semester, and SHALL never remove a group that belongs to any schedule.

#### Scenario: Partial reload without removal
- **WHEN** an administrator reloads only one faculty file without requesting removal
- **THEN** no group of the semester is removed

#### Scenario: Removal requested
- **WHEN** an administrator reloads with removal and a group of a loaded subject no longer appears
- **THEN** that group is removed unless a schedule contains it

### Requirement: R069 - Active semester management
The application SHALL let an administrator list the semesters with their number of offered subjects and groups, and make a semester active either when loading or afterwards, keeping exactly one active semester.

#### Scenario: Activate another semester
- **WHEN** an administrator activates semester 2026-3 while 2026-1 is active
- **THEN** 2026-3 is the only active semester and the schedules of 2026-1 become read-only history

#### Scenario: Activate while loading
- **WHEN** an administrator loads files for a new semester and asks to activate it
- **THEN** after the load that semester is the only active one

### Requirement: R070 - Subject credit registration
The application SHALL let an administrator list subjects without registered credits, searching by name or code, and register between 1 and 30 credits per subject, individually or in bulk, reporting the codes that do not exist.

#### Scenario: Bulk registration
- **WHEN** an administrator registers credits for an existing code and a nonexistent code
- **THEN** the existing subject is updated and the response lists the nonexistent code as not found

#### Scenario: Invalid credits
- **WHEN** an administrator sends 0 or 31 credits for a subject
- **THEN** the response is 400 and no subject changes

### Requirement: R071 - Command-line load
The application SHALL offer an operator command that loads PDF files or folders for a semester into the configured database with the same rules, including optional activation and optional removal.

#### Scenario: Load from a folder
- **WHEN** an operator runs the load command with semester 2026-1, activation and a folder of PDF files
- **THEN** the offer of 2026-1 is loaded, 2026-1 is active and the command prints the summary

#### Scenario: Missing arguments
- **WHEN** the command runs without a database URL, a valid semester or any file
- **THEN** it prints its usage and exits with a non-zero code without changing data
