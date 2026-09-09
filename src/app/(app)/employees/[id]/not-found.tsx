export default function EmployeeNotFound() {
  return (
    <div className="grid gap-2 py-10">
      <h2 className="font-serif text-xl">Employee not found</h2>
      <p className="text-sm text-ink-muted">
        This employee is not in your organization, or it was removed.
      </p>
    </div>
  );
}
