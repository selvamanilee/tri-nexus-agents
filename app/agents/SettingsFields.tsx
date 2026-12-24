'use client';

import { agentIcon, toneClass } from '../components/icons';

export type Settings = {
  shortName: string;
  groupName: string;
  icon: string;
  tone: string;
  isActive: boolean;
  position: number;
};

const TONES = ['blue', 'purple', 'green', 'amber', 'red', 'teal'];

/** Agent settings that are not part of the prompt, so changing them does not create a version. */
export default function SettingsFields({
  value,
  onChange,
  icons,
  disabled,
  positionHint,
}: {
  value: Settings;
  onChange: (next: Settings) => void;
  icons: string[];
  disabled?: boolean;
  positionHint?: string;
}) {
  const Icon = agentIcon(value.icon);
  return (
    <div className="formGrid">
      <label className="field">
        <strong>Position in run order</strong>
        <input
          className="input"
          type="number"
          min={0}
          value={value.position}
          onChange={(e) => onChange({ ...value, position: Math.max(0, Number(e.target.value) || 0) })}
          disabled={disabled}
        />
        {positionHint && <span className="hint">{positionHint}</span>}
      </label>
      <label className="field">
        <strong>Group</strong>
        <input
          className="input"
          value={value.groupName}
          onChange={(e) => onChange({ ...value, groupName: e.target.value })}
          disabled={disabled}
          placeholder="Optional, e.g. Delivery Planning"
        />
      </label>
      <label className="field">
        <strong>Short name</strong>
        <input
          className="input"
          value={value.shortName}
          onChange={(e) => onChange({ ...value, shortName: e.target.value })}
          disabled={disabled}
          maxLength={40}
          placeholder="Excel sheet / file name"
        />
      </label>
      <div className="field">
        <strong>Icon & colour</strong>
        <div className="iconPick">
          <span className={`iconTile ${toneClass(value.tone)}`}>
            <Icon size={18} aria-hidden />
          </span>
          <select className="input" value={value.icon} onChange={(e) => onChange({ ...value, icon: e.target.value })} disabled={disabled} aria-label="Icon">
            {icons.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <select className="input" value={value.tone} onChange={(e) => onChange({ ...value, tone: e.target.value })} disabled={disabled} aria-label="Colour">
            {TONES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
      </div>
      <label className="checkField span2">
        <input
          type="checkbox"
          checked={value.isActive}
          onChange={(e) => onChange({ ...value, isActive: e.target.checked })}
          disabled={disabled}
        />
        <span>
          <strong>Active</strong>
          <small>Inactive agents are hidden from new runs. Their existing versions stay visible.</small>
        </span>
      </label>
    </div>
  );
}
