import React, { type InputHTMLAttributes, useId } from 'react';
import './checkbox.css';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
  error?: string;
}

export function Checkbox({
  label,
  description,
  error,
  id,
  className,
  disabled,
  ...props
}: CheckboxProps) {
  const reactGeneratedId = useId();
  const checkboxId = id ?? `checkbox-${reactGeneratedId}`;
  const errorId = error ? `${checkboxId}-error` : undefined;

  return (
    <div className={['ui-checkbox-field', className].filter(Boolean).join(' ')}>
      <label className="ui-checkbox-label" htmlFor={checkboxId}>
        <input
          {...props}
          id={checkboxId}
          type="checkbox"
          disabled={disabled}
          className="ui-checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
        />
        <span className="ui-checkbox-text">
          <span className="ui-checkbox-title">{label}</span>
          {description && <span className="ui-checkbox-description">{description}</span>}
        </span>
      </label>
      {error && (
        <p className="ui-field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
