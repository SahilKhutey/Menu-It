import React, { useId } from 'react';
import './switch.css';

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({
  checked,
  onCheckedChange,
  label,
  description,
  disabled = false,
  id,
  className,
}: SwitchProps) {
  const reactGeneratedId = useId();
  const switchId = id ?? `switch-${reactGeneratedId}`;

  return (
    <div className={['ui-switch-field', className].filter(Boolean).join(' ')}>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={['ui-switch', checked ? 'ui-switch--checked' : ''].filter(Boolean).join(' ')}
      >
        <span className="ui-switch__thumb" aria-hidden="true" />
      </button>
      <label htmlFor={switchId} className="ui-switch__text">
        <span className="ui-switch__label">{label}</span>
        {description && <span className="ui-switch__description">{description}</span>}
      </label>
    </div>
  );
}
