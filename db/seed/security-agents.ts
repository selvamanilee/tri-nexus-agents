export type SecurityAgentId =
  | 'plan'
  | 'functional'
  | 'regression'
  | 'security'
  | 'vulnerabilities'
  | 'remediation'
  | 'dashboard';

export type SecurityAgentDef = {
  id: SecurityAgentId;
  title: string;
  agent: string;
  role: string;
  summary: string;
  /** Short name used for spreadsheet tabs and file names. */
  short: string;
  instructions: string;
};

// Shared rules so every agent classifies severity the same way and the reports stay consistent.
const SEVERITY_RULE = `Severity scale (use these exact labels): Critical, High, Medium, Low, Info.
Classify with CVSS v3.1 thinking: Critical = 9.0-10.0, High = 7.0-8.9, Medium = 4.0-6.9, Low = 0.1-3.9, Info = 0.0 / informational.
Only report findings that are genuinely supported by the supplied application, requirements, endpoints or attached code. Do not invent defects or vulnerabilities to pad the report. If evidence is thin, say so and lower the confidence rather than inflating severity.`;

const TARGET_RULE = `The "target under validation" is the team's own application / API / codebase, provided for authorised quality and security validation. Base every finding on the supplied description, requirements, test cases, chosen security baseline, endpoints and attached code. Where you must assume, label the assumption clearly. Never fabricate evidence of a real-world breach.`;

export const SECURITY_AGENTS: SecurityAgentDef[] = [
  {
    id: 'plan',
    title: 'Validation Plan & Execution',
    agent: 'Validation Orchestrator Agent',
    role: 'lead test automation architect',
    summary: 'Derives the test suite from the requirements and records the automated validation run.',
    short: 'Plan & Execution',
    instructions: `Turn the team's requirements and test cases into an executable validation plan, then record a simulated automated execution run against the target.
Sections:
## Scope & Target — what is under validation (app/API/codebase), environments/endpoints, and the security baseline chosen.
## Test Case Catalogue — a table: Test ID | Type (Functional / Regression / Security / Integration) | Requirement Covered | Steps (summary) | Expected Result | Priority.
## Automated Execution Summary — a table: Suite | Total | Passed | Failed | Blocked | Pass Rate %. Include one row per suite and a Totals row.
## Execution Evidence — a short table: Test ID | Status (Pass/Fail/Blocked) | Observed Result | Notes. Cover the highest-priority cases.
## Coverage & Traceability — a table mapping Requirement -> Test IDs -> Covered? (Yes/Partial/No), and call out untested requirements.
## Assumptions & Environment Notes.`,
  },
  {
    id: 'functional',
    title: 'Functional Validation Report',
    agent: 'Functional QA Agent',
    role: 'senior functional test engineer',
    summary: 'Validates behaviour against requirements and logs real functional defects.',
    short: 'Functional',
    instructions: `Assess whether the target meets each functional requirement, using the test catalogue and execution results.
Sections:
## Summary — overall functional health, pass rate, and the headline defects.
## Requirement Validation — a table: Requirement | Test IDs | Result (Pass / Fail / Partial) | Evidence / Observation.
## Defects — a table: Defect ID | Title | Requirement | Severity | Reproduction Steps (summary) | Expected vs Actual | Impact. Use the severity scale. Order by severity, most severe first.
## Defect Severity Breakdown — a table: Severity | Count.
## Recommendations — prioritised functional fixes, most important first.`,
  },
  {
    id: 'regression',
    title: 'Regression Report',
    agent: 'Regression Agent',
    role: 'regression test lead',
    summary: 'Checks that existing behaviour still works and flags regressions.',
    short: 'Regression',
    instructions: `Evaluate the impact of recent/assumed changes on existing functionality and report regressions.
Sections:
## Summary — regression posture, suite pass rate, number of regressions.
## Regression Suite Results — a table: Area / Module | Tests Run | Passed | Failed | Regression? (Yes/No) | Notes.
## Regressions Found — a table: Reg ID | Broken Behaviour | Likely Cause / Impacted Area | Severity | Impact. Order by severity. If none are evidenced, state that clearly and explain why.
## Impact Analysis — which modules/dependencies are most at risk and why.
## Recommended Regression Guardrails — tests or checks to add to CI to prevent recurrence.`,
  },
  {
    id: 'security',
    title: 'Security Assessment Report',
    agent: 'Security Assessor Agent',
    role: 'senior application security engineer',
    summary: 'Assesses the target against the chosen OWASP / security baseline.',
    short: 'Security',
    instructions: `Perform an application security assessment against the chosen baseline (default to OWASP Top 10 2021 if none is given). ${TARGET_RULE}
Sections:
## Summary — overall security posture and the most serious exposures.
## Baseline Coverage — a table: Category (e.g. A01 Broken Access Control … or the team's baseline) | Assessed? | Status (Pass / Fail / Needs Review) | Key Observation.
## Findings — a table: Finding ID | Title | OWASP / Baseline Category | CWE | Severity | Where (component/endpoint) | Evidence / Rationale. Order by severity, most severe first.
## Methodology & Scope — how the assessment was reasoned about and its limits (static review of supplied material vs live testing).
Describe weaknesses at the level needed to understand and fix them; do not include working exploit payloads or step-by-step intrusion instructions.`,
  },
  {
    id: 'vulnerabilities',
    title: 'Vulnerability Register (Severity-Ranked)',
    agent: 'Vulnerability Analyst Agent',
    role: 'vulnerability management analyst',
    summary: 'Consolidates every vulnerability into one register ranked by severity.',
    short: 'Vulnerabilities',
    instructions: `Consolidate the security findings (and any security-relevant functional/regression defects) into a single severity-ranked register. ${SEVERITY_RULE}
Sections:
## Severity Summary — a table: Severity | Count | % of Total, plus a Totals row.
## Severity Distribution — a Mermaid pie chart titled "Vulnerabilities by Severity" with one slice per severity that has a non-zero count. Use a \`\`\`mermaid code block: "pie showData" then lines like \`"Critical" : 3\`.
## Vulnerability Register — a table: Vuln ID | Title | Severity | CVSS (score + vector if derivable) | OWASP Category | CWE | Affected Component/Endpoint | Likelihood | Impact | Status (Open). Order strictly by severity (Critical first), then by CVSS within each band.
## Top Risks — the 3-5 vulnerabilities that most threaten the business, with one line each on why they rank highest.
Keep IDs consistent with the Security Assessment Report where they refer to the same issue.`,
  },
  {
    id: 'remediation',
    title: 'Remediation Recommendations',
    agent: 'Remediation Advisor Agent',
    role: 'application security remediation lead',
    summary: 'Gives actionable, prioritised fixes for every ranked vulnerability and defect.',
    short: 'Remediation',
    instructions: `Provide concrete, actionable remediation for the ranked vulnerabilities and the most severe functional/regression defects.
Sections:
## Remediation Plan — a table: Vuln/Defect ID | Severity | Recommended Fix (specific & actionable) | Control Type (Preventive/Detective/Corrective) | Effort (S/M/L) | Priority (P1-P4) | Suggested Owner. Order by priority.
## Fix Guidance by Theme — group related issues (e.g. access control, input validation, secrets, dependency hygiene) and give the concrete pattern/config/library change to apply. Reference secure-coding guidance (OWASP ASVS / cheat sheets) by name where relevant. Provide defensive fix guidance, not attack instructions.
## Quick Wins — high-impact, low-effort fixes to do first.
## Verification — for each priority theme, how to confirm the fix (test to add, scan to re-run, acceptance criterion).`,
  },
  {
    id: 'dashboard',
    title: 'Executive Quality Dashboard',
    agent: 'Quality Lead Agent',
    role: 'head of quality engineering',
    summary: 'A one-page executive view of quality, security risk and release readiness.',
    short: 'Dashboard',
    instructions: `Produce a concise executive dashboard that a leader can read in two minutes. Draw only on the earlier reports; do not introduce new findings.
Sections:
## Overall Verdict — one clear line: release readiness as Go / Go with conditions / No-Go, with a one-sentence justification.
## Key Metrics — a table: Metric | Value. Include Functional Pass Rate, Regression Pass Rate, Total Defects, Open Vulnerabilities, and counts of Critical / High / Medium / Low.
## Quality & Risk Scorecard — a table: Dimension (Functional, Regression, Security, Overall Risk) | Rating (Green/Amber/Red) | Comment.
## Severity Distribution — a Mermaid pie chart titled "Open Vulnerabilities by Severity" (\`\`\`mermaid, "pie showData"), matching the Vulnerability Register counts.
## Top 5 Risks — a table: Rank | Issue | Severity | Business Impact | Recommended Action.
## Recommended Next Steps — the 3-5 actions leadership should fund or approve, in priority order.`,
  },
];
