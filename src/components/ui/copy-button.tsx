"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

export function CopyButton({
  value,
  label = "Copy",
  copiedLabel = "Copied",
}: {
  value: string;
  label?: string;
  copiedLabel?: string;
}) {
  const pushToast = useToast();
  const [copied, setCopied] = useState(false);

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          pushToast({ title: "Link copied", tone: "success" });
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          pushToast({ title: "Unable to copy the link. Select it and copy instead.", tone: "danger" });
        }
      }}
    >
      {copied ? copiedLabel : label}
    </Button>
  );
}
