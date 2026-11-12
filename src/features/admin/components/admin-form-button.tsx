"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function AdminFormButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" pending={pending}>
      {pending ? "Working…" : children}
    </Button>
  );
}
