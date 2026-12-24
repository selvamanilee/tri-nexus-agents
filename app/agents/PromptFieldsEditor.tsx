'use client';

import type { PromptFields } from '../../lib/prompt-template';

type Props = {
  value: PromptFields;
  onChange: (next: PromptFields) => void;
  disabled?: boolean;
};

/** The versioned part of an agent: what it is called, its persona, and its prompt instructions. */
export default function PromptFieldsEditor({ value, onChange, disabled }: Props) {
  const set = (key: keyof PromptFields) => (e: { target: { value: string } }) => onChange({ ...value, [key]: e.target.value });
  return (
    <div className="formGrid">
      <label className="field">
        <strong>Report title</strong>
        <input className="input" value={value.title} onChange={set('title')} disabled={disabled} maxLength={200} />
        <span className="hint">The report starts with this heading, e.g. “Risk Register”.</span>
      </label>
      <label className="field">
        <strong>Agent name</strong>
        <input className="input" value={value.agentName} onChange={set('agentName')} disabled={disabled} maxLength={120} />
        <span className="hint">e.g. “Risk Management Agent”.</span>
      </label>
      <label className="field">
        <strong>Role (persona)</strong>
        <input className="input" value={value.role} onChange={set('role')} disabled={disabled} maxLength={200} />
        <span className="hint">Fills “You are the …, a &lt;role&gt;”, e.g. “senior project risk manager”.</span>
      </label>
      <label className="field">
        <strong>Summary</strong>
        <input className="input" value={value.summary} onChange={set('summary')} disabled={disabled} maxLength={1000} />
        <span className="hint">One line shown in the app.</span>
      </label>
      <label className="field span2">
        <strong>Prompt instructions</strong>
        <textarea
          className="promptInput"
          rows={18}
          value={value.instructions}
          onChange={set('instructions')}
          disabled={disabled}
          spellCheck={false}
        />
        <span className="hint">
          The sections, tables and rules this agent must follow. They are inserted into the suite’s system prompt at
          {' {{instructions}}'}.
        </span>
      </label>
    </div>
  );
}
