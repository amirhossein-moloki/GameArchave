import { forwardRef, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

interface FieldWrapperProps {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  className?: string;
}

export interface InputProps
  extends InputHTMLAttributes<HTMLInputElement>,
    FieldWrapperProps {}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, id, htmlFor, error, hint, className = "", ...rest },
  ref,
) {
  const inputId = id ?? htmlFor;
  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-xs font-semibold text-on-surface-variant"
      >
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        className={`h-11 w-full rounded bg-surface-lowest px-3.5 text-sm text-on-surface placeholder:text-outline border transition-colors duration-100 focus:outline-none focus:border-accent ${
          error ? "border-error" : "border-outline-variant"
        } ${className}`}
        {...rest}
      />
      {error ? (
        <p className="text-xs text-error">{error}</p>
      ) : hint ? (
        <p className="text-xs text-outline">{hint}</p>
      ) : null}
    </div>
  );
});

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    FieldWrapperProps {}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { label, id, htmlFor, error, hint, className = "", rows = 3, ...rest },
    ref,
  ) {
    const inputId = id ?? htmlFor;
    return (
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={inputId}
          className="text-xs font-semibold text-on-surface-variant"
        >
          {label}
        </label>
        <textarea
          ref={ref}
          id={inputId}
          rows={rows}
          className={`w-full rounded bg-surface-lowest px-3.5 py-2.5 text-sm text-on-surface placeholder:text-outline border transition-colors duration-100 focus:outline-none focus:border-accent resize-y ${
            error ? "border-error" : "border-outline-variant"
          } ${className}`}
          {...rest}
        />
        {error ? (
          <p className="text-xs text-error">{error}</p>
        ) : hint ? (
          <p className="text-xs text-outline">{hint}</p>
        ) : null}
      </div>
    );
  },
);
