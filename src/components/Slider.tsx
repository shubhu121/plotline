import { useEffect, useId, useRef } from 'react';
import type { CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';

type SliderProps = {
  label: string;
  value: number;
  defaultValue: number;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  onInput: (value: number) => void;
  onCommit: (value: number) => void;
  disabled?: boolean;
  setting?: string;
};

export function Slider({
  label,
  value,
  defaultValue,
  min = 0,
  max = 100,
  step = 1,
  format,
  onInput,
  onCommit,
  disabled = false,
  setting,
}: SliderProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onCommit);
  commitRef.current = onCommit;

  useEffect(() => {
    const element = inputRef.current;
    if (!element) return;
    const handler = () => commitRef.current(Number(element.value));
    element.addEventListener('change', handler);
    return () => element.removeEventListener('change', handler);
  }, []);

  const percent = ((value - min) / (max - min)) * 100;
  const modified = value !== defaultValue;

  return (
    <div className={`field${disabled ? ' is-disabled' : ''}`}>
      <div className="field-head">
        <label className="field-label" htmlFor={id}>
          {label}
        </label>
        {modified && !disabled && (
          <button
            type="button"
            className="field-reset"
            onClick={() => onCommit(defaultValue)}
            aria-label={`Reset ${label}`}
            title={`Reset ${label}`}
          >
            <RotateCcw size={12} aria-hidden="true" />
          </button>
        )}
        <output className="field-value" htmlFor={id}>
          {format ? format(value) : value}
        </output>
      </div>
      <input
        ref={inputRef}
        id={id}
        className="range"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        data-setting={setting}
        style={{ '--p': `${percent}%` } as CSSProperties}
        onInput={(event) => onInput(Number(event.currentTarget.value))}
      />
    </div>
  );
}
