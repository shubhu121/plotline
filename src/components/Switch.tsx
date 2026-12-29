import { useId } from 'react';

type SwitchProps = {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  hint?: string;
  setting?: string;
};

export function Switch({ label, checked, onChange, disabled = false, hint, setting }: SwitchProps) {
  const id = useId();
  return (
    <div className={`field field-row${disabled ? ' is-disabled' : ''}`}>
      <div className="field-text">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        className="switch"
        disabled={disabled}
        data-setting={setting}
        onClick={() => onChange(!checked)}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}
