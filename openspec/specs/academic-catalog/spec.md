# academic-catalog Specification

## Purpose

Expose the academic catalog and the semester course offer publicly so students and visitors can find subjects, groups and class sessions before planning a schedule.

## Requirements

### Requirement: R011 - Public reference catalog
The application SHALL publicly list semesters marking the single active one, campuses, and study plans with code, name, faculty and version ANTIGUO or NUEVO; a plan code SHALL be unique per version.

#### Scenario: List reference data without credentials
- **WHEN** a caller requests the semesters, campuses and study plans without authentication
- **THEN** the response lists them, exactly one semester is marked active and every study plan includes its version

#### Scenario: Same plan code in two versions
- **WHEN** the catalog contains plan code 020 in versions ANTIGUO and NUEVO
- **THEN** both plans are listed as distinct entries

### Requirement: R012 - Keyword subject search
The application SHALL publicly search the subjects offered in a semester, defaulting to the active one, by keywords matched against name, internal code or SNIES code, ignoring letter case and accents.

#### Scenario: Search ignoring accents and case
- **WHEN** a caller searches calculo in the active semester
- **THEN** subjects named Cálculo Diferencial and CÁLCULO INTEGRAL that have groups in that semester are returned

#### Scenario: Search by code
- **WHEN** a caller searches an internal or SNIES code
- **THEN** the subject with that code is returned

### Requirement: R013 - Offer filters
The subject search SHALL accept a campus filter, returning only groups having at least one session at that campus, and a study plan filter, returning only subjects of that plan.

#### Scenario: Filter by campus
- **WHEN** a caller searches with a campus identifier
- **THEN** every returned group has at least one session at that campus and subjects without such groups are omitted

#### Scenario: Filter by study plan
- **WHEN** a caller searches with a study plan identifier
- **THEN** only subjects that belong to that plan are returned

### Requirement: R014 - Subject identification and elective type
Every returned subject SHALL include its internal code, SNIES code, credits and, when a study plan is given, its elective type INTRINSECA, EXTRINSECA or NINGUNA for that plan.

#### Scenario: Subject fields with a plan
- **WHEN** a caller searches with a study plan identifier
- **THEN** each subject includes internal code, SNIES code, credits and its elective type in that plan

### Requirement: R015 - Group sessions
Every offered group SHALL include its code, teacher and sessions with day from Monday to Sunday, integer start and end hours, campus and room.

#### Scenario: Read group sessions
- **WHEN** a caller reads an offered subject
- **THEN** each group lists its sessions with day, start hour lower than end hour, campus and room

### Requirement: R073 - Catalog without invented data
The application SHALL NOT ship invented semesters, subjects, groups or sessions. Its reference data SHALL contain only campuses and study plans, and the course offer SHALL come only from loads.

#### Scenario: Fresh installation
- **WHEN** an operator applies the migrations and loads the reference data on an empty database
- **THEN** campuses and study plans exist, and there are no semesters, subjects or groups until an offer is loaded
