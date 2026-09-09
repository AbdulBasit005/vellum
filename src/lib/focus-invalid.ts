export function focusFirstInvalidField(fieldErrors: Record<string, string | undefined>) {
  if (typeof document === "undefined") return;
  const firstKey = Object.keys(fieldErrors).find((key) => fieldErrors[key]);
  if (!firstKey) return;
  const el =
    document.getElementById(firstKey) ||
    document.querySelector<HTMLElement>(`[name="${CSS.escape(firstKey)}"]`);
  if (!el) return;
  el.focus();
  el.scrollIntoView({ block: "center", behavior: "smooth" });
}
