import React, { type TextareaHTMLAttributes, useId } from 'react';
import './textarea.css';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Textarea({
  label,
  error,
  hint,
  id,
  className,
  disabled,
  rows = 4,
  ...props
}: TextareaProps) {
  const reactGeneratedId = useId();
  const textareaId = id ?? `textarea-${reactGeneratedId}`;
  const hintId = hint ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={['ui-field', disabled ? 'ui-field--disabled' : ''].filter(Boolean).join(' ')}>
      {label && (
        <label className="ui-field__label" htmlFor={textareaId}>
          {label}
        </label>
      )}
      <textarea
        {...props}
        id={textareaId}
        rows={rows}
        disabled={disabled}
        className={['ui-textarea', error ? 'ui-textarea--error' : '', className]
          .filter(Boolean)
          .join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
      />
      {hint && !error && (
        <p className="ui-field__hint" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="ui-field__error" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
