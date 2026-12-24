export type DeliverableId =
  | 'requirements'
  | 'tech'
  | 'design'
  | 'database'
  | 'api'
  | 'deployment'
  | 'adr'
  | 'wbs'
  | 'epics'
  | 'sprint'
  | 'risk'
  | 'test'
  | 'roadmap'
  | 'docs';

export type DeliverableGroup = 'Architecture & Design' | 'Delivery Planning';

export const GROUPS: DeliverableGroup[] = ['Architecture & Design', 'Delivery Planning'];

export type DeliverableDef = {
  id: DeliverableId;
  group: DeliverableGroup;
  title: string;
  agent: string;
  role: string;
  summary: string;
  /** Short name used for spreadsheet tabs and file names. */
  short: string;
  instructions: string;
};

const DIAGRAM_RULE =
  'Draw diagrams as Mermaid code blocks (```mermaid). Keep node labels short, quote labels that contain special characters, and avoid parentheses inside unquoted labels.';

export const DELIVERABLES: DeliverableDef[] = [
  {
    id: 'requirements',
    group: 'Architecture & Design',
    title: 'Requirement Analysis',
    agent: 'Business Analyst Agent',
    role: 'senior business analyst',
    summary: 'Analyses the idea and team-authored requirements into a clear, traceable baseline.',
    short: 'Requirements',
    instructions: `Build on the team's own requirements and user stories when provided: keep their IDs and wording where sensible, refine them, and flag gaps, ambiguities and conflicts.
Sections:
## Business Context — problem statement, goals, target users, value.
## Stakeholders & Personas — a table: Persona / Stakeholder | Description | Key Needs.
## Functional Requirements — a table with columns: Req ID | Requirement | Source (Team-provided / Derived) | Priority (MoSCoW) | Acceptance Notes.
## Non-Functional Requirements — a table: NFR ID | Category (performance, availability, security, scalability, usability, compliance, observability) | Requirement | Measurable Target.
## Constraints & Enterprise Standards — list each standard or guideline the team gave and how it constrains the solution.
## Gaps, Ambiguities & Open Questions — a table: ID | Item | Impact | Suggested Resolution.
## Assumptions`,
  },
  {
    id: 'tech',
    group: 'Architecture & Design',
    title: 'Technology Recommendations',
    agent: 'Technology Advisor Agent',
    role: 'principal solution architect',
    summary: 'Recommends a technology stack with options compared against the requirements.',
    short: 'Tech Stack',
    instructions: `Respect any enterprise standards the team gave (mandated or prohibited technologies, cloud, languages); call out any recommendation that deviates and why.
Sections:
## Recommended Stack — a table with columns: Layer | Recommendation | Alternatives Considered | Rationale | Enterprise Standard Alignment.
Cover frontend, backend, API style, database, caching, messaging, identity & access, hosting/cloud, CI/CD, observability, testing.
## Option Comparison — for the 2-3 most significant choices, a table: Criteria | Option A | Option B | Option C, with a clear winner.
## Licensing, Cost & Skills Considerations
## Risks of the Chosen Stack`,
  },
  {
    id: 'design',
    group: 'Architecture & Design',
    title: 'HLD / LLD',
    agent: 'Solution Architect Agent',
    role: 'principal solution architect',
    summary: 'Produces the high-level and low-level design of the solution.',
    short: 'HLD-LLD',
    instructions: `${DIAGRAM_RULE}
Sections:
## High-Level Design
### Architecture Overview — narrative plus a Mermaid flowchart of the system context and main components.
### Components — a table: Component | Responsibility | Technology | Interfaces | Owned Data.
### Integrations — a table: Integration | Direction | Protocol | Frequency | Notes.
### Cross-Cutting Concerns — security, authN/authZ, logging, monitoring, error handling, caching, scalability, resilience.
## Low-Level Design
### Module Design — per key component: classes/modules, responsibilities, key methods (a table per component: Module | Responsibility | Key Operations).
### Key Sequence Flows — Mermaid sequenceDiagram for the 2-3 most important user journeys.
### Validation, Error & State Handling — including status/state transitions where relevant.`,
  },
  {
    id: 'database',
    group: 'Architecture & Design',
    title: 'Database Schema',
    agent: 'Data Architect Agent',
    role: 'senior data architect',
    summary: 'Designs the data model, tables, relationships and indexing.',
    short: 'DB Schema',
    instructions: `${DIAGRAM_RULE}
Use the database chosen in the Technology Recommendations when available.
Sections:
## Data Model Overview — a Mermaid erDiagram of the entities and relationships.
## Entities — a table: Entity / Table | Description | Primary Key | Estimated Volume.
## Table Definitions — for each table a Markdown table: Column | Data Type | Nullable | Key / Constraint | Default | Description.
## Indexes — a table: Table | Index Name | Columns | Type | Purpose.
## DDL — a single \`\`\`sql code block with CREATE TABLE statements.
## Data Retention, Privacy & Audit — PII classification, encryption, retention, audit columns.
## Migration & Seed Data Approach`,
  },
  {
    id: 'api',
    group: 'Architecture & Design',
    title: 'API Specifications',
    agent: 'API Designer Agent',
    role: 'senior API architect',
    summary: 'Specifies the API contract, following the team’s API guidelines.',
    short: 'API Spec',
    instructions: `Follow the team's enterprise API guidelines exactly when provided (naming, versioning, pagination, error format, security headers); otherwise use REST best practice.
Sections:
## API Conventions — base URL, versioning, authentication, content types, pagination, filtering, idempotency, rate limiting, error model.
## Endpoint Catalogue — a table with columns: API ID | Method | Path | Summary | Auth / Scope | Request Body | Success Response | Error Codes | Linked Req / Story.
## Data Contracts — a table per main resource: Field | Type | Required | Validation | Example.
## Error Catalogue — a table: HTTP Status | Error Code | Message | When.
## OpenAPI Excerpt — a \`\`\`yaml OpenAPI 3.1 excerpt covering the 3-4 core endpoints.
## Guideline Compliance — a table: Guideline | How It Is Met | Deviation (if any).`,
  },
  {
    id: 'deployment',
    group: 'Architecture & Design',
    title: 'Deployment Architecture',
    agent: 'Cloud & DevOps Agent',
    role: 'senior cloud and DevOps architect',
    summary: 'Designs environments, infrastructure, CI/CD and operations.',
    short: 'Deployment',
    instructions: `${DIAGRAM_RULE}
Sections:
## Deployment Topology — narrative plus a Mermaid flowchart of networks, zones, services and data stores.
## Environments — a table: Environment | Purpose | Hosting | Scale / Size | Data | Access.
## Infrastructure Components — a table: Component | Service / Product | Configuration | HA / DR | Estimated Monthly Cost.
## CI/CD Pipeline — stages, quality gates, branching strategy, and a Mermaid flowchart of the pipeline.
## Security & Networking — identity, secrets, network segmentation, WAF, encryption, compliance controls.
## Observability & Operations — logging, metrics, tracing, alerting, SLOs, backup & DR (RPO/RTO).
## Scalability & Capacity Plan`,
  },
  {
    id: 'adr',
    group: 'Architecture & Design',
    title: 'Architecture Decision Report',
    agent: 'Architecture Review Agent',
    role: 'chief architect chairing the architecture review board',
    summary: 'Records the key architecture decisions, trade-offs and consequences.',
    short: 'ADR',
    instructions: `Base the decisions on the earlier architecture deliverables.
Sections:
## Decision Log — a table with columns: ADR ID | Decision | Status (Proposed/Accepted) | Date | Owner | Related Requirements.
## Architecture Decision Records — for each of at least 6 significant decisions, a "### ADR-00n: <title>" subsection with: Context, Options Considered, Decision, Rationale, Consequences (positive and negative), Compliance with Enterprise Standards.
## Trade-off Summary — a table: Quality Attribute | Decision Supporting It | Trade-off Accepted.
## Open Decisions & Next Steps`,
  },
  {
    id: 'wbs',
    group: 'Delivery Planning',
    title: 'Work Breakdown Structure',
    agent: 'Planning Agent',
    role: 'senior project planner',
    summary: 'Breaks the project into phases, work packages and tasks.',
    short: 'WBS',
    instructions: `Sections:
## Scope Summary — 3-5 sentences.
## WBS Hierarchy — an indented bullet outline (1.0, 1.1, 1.1.1 ...) down to work-package level.
## WBS Dictionary — a table with columns: WBS ID | Work Package | Description | Output / Deliverable | Owner Role | Effort (person-days) | Dependencies.
## Assumptions`,
  },
  {
    id: 'epics',
    group: 'Delivery Planning',
    title: 'Epics & User Stories',
    agent: 'Product Owner Agent',
    role: 'senior agile product owner',
    summary: 'Turns scope into epics and INVEST user stories with acceptance criteria.',
    short: 'Epics & Stories',
    instructions: `Sections:
## Epics — a table with columns: Epic ID | Epic | Goal / Business Value | Priority (MoSCoW) | WBS Ref.
## User Stories — a table with columns: Story ID | Epic ID | User Story ("As a …, I want …, so that …") | Acceptance Criteria (Given/When/Then, separate criteria with "; ") | Priority | Story Points (Fibonacci).
Write at least 3 stories per epic. Story IDs look like US-001. If the team supplied their own user stories, keep their IDs and intent, rewrite them into INVEST form and add missing ones.
## Non-Functional Requirements — a table: NFR ID | Category | Requirement | Measure.
## Assumptions`,
  },
  {
    id: 'sprint',
    group: 'Delivery Planning',
    title: 'Sprint Plan & Effort Estimation',
    agent: 'Scrum Master Agent',
    role: 'senior scrum master and estimation expert',
    summary: 'Estimates effort and schedules stories into sprints by capacity.',
    short: 'Sprint Plan',
    instructions: `Sections:
## Planning Assumptions — sprint length, team composition, velocity, working days, start date.
## Effort Estimation — a table with columns: Story ID | Story | Story Points | Estimated Hours | Complexity | Sprint.
## Sprint Plan — a table with columns: Sprint | Start Date | End Date | Sprint Goal | Stories | Planned Points | Capacity (points).
## Team Capacity — a table: Role | Count | Allocation % | Hours per Sprint.
## Effort Summary — totals for points, hours, sprints and duration, plus buffer/contingency.`,
  },
  {
    id: 'risk',
    group: 'Delivery Planning',
    title: 'Risk Register',
    agent: 'Risk Management Agent',
    role: 'senior project risk manager',
    summary: 'Identifies, scores and plans responses to project risks.',
    short: 'Risk Register',
    instructions: `Sections:
## Risk Scoring Method — explain the 1-5 probability and 1-5 impact scales and rating bands (Score = P x I; 1-6 Low, 8-12 Medium, 15-25 High).
## Risk Register — a table with columns: Risk ID | Category | Risk Description | Cause | Probability (1-5) | Impact (1-5) | Score | Rating | Mitigation | Contingency | Owner | Status.
Include at least 12 risks across technical, schedule, resource, security, compliance, vendor and business categories.
## Top Risks — the 5 highest scored risks with a short commentary.`,
  },
  {
    id: 'test',
    group: 'Delivery Planning',
    title: 'Test Strategy, Test Cases & Test Data',
    agent: 'QA Agent',
    role: 'senior QA lead and test architect',
    summary: 'Defines test strategy, detailed test cases and test data sets.',
    short: 'Testing',
    instructions: `Sections:
## Test Strategy — scope (in/out), test levels, test types (functional, integration, regression, performance, security, accessibility, UAT), environments, tools, entry & exit criteria, defect management and severity definitions.
## Test Cases — a table with columns: TC ID | Story ID | Title | Preconditions | Test Steps (numbered, separated by "; ") | Test Data | Expected Result | Priority | Type.
Cover positive, negative and edge cases for every key story (at least 15 test cases).
## Test Data — a table with columns: Data Set ID | Used By (TC IDs) | Field / Entity | Valid Values | Invalid / Edge Values | Notes.
## Traceability — a table: Story ID | Test Case IDs | Coverage.`,
  },
  {
    id: 'roadmap',
    group: 'Delivery Planning',
    title: 'Release Roadmap',
    agent: 'Release Manager Agent',
    role: 'senior release manager',
    summary: 'Plans releases, milestones and go-live readiness.',
    short: 'Roadmap',
    instructions: `Sections:
## Release Strategy — MVP vs. later releases, deployment approach, environments.
## Release Roadmap — a table with columns: Release | Target Date | Theme | Epics / Scope | Sprints | Key Milestones | Go / No-Go Criteria.
## Milestone Timeline — a table: Milestone | Date | Owner | Dependency | Status.
## Release Readiness Checklist — bullet list.
## Rollback & Hypercare Plan`,
  },
  {
    id: 'docs',
    group: 'Delivery Planning',
    title: 'Project Documentation',
    agent: 'Documentation Agent',
    role: 'senior technical writer and delivery lead',
    summary: 'Consolidates everything into a project charter and handbook.',
    short: 'Project Docs',
    instructions: `Sections:
## Executive Summary
## Objectives & Success Criteria — a table: Objective | KPI | Target.
## Scope — in scope, out of scope.
## Stakeholders & RACI — a table: Stakeholder / Role | Responsibility | R/A/C/I.
## Solution Overview — architecture, key components, integrations, tech stack.
## Delivery Approach & Governance — methodology, ceremonies, reporting, change control.
## Communication Plan — a table: Communication | Audience | Frequency | Owner | Channel.
## Deliverables Summary — one short paragraph per earlier deliverable.
## Glossary — a table: Term | Definition.
## Approvals / Sign-off — a table: Name | Role | Signature | Date.`,
  },
];
