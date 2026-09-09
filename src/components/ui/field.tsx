import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import { Label } from "@/components/ui/label";

type FieldProps = {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
};

export function Field({ id, label, error, hint, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {Children.map(children, (child) => {
        if (!isValidElement<{ id?: string; invalid?: boolean; "aria-describedby"?: string }>(child)) {
          return child;
        }
        return cloneElement(child, {
          id: child.props.id ?? id,
          invalid: child.props.invalid ?? Boolean(error),
          "aria-describedby": describedBy,
        });
      })}
      {hint ? (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
