"use client";

import { Alert, Button } from "@/components/ui/primitives";

export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <Alert
      action={
        <Button variant="secondary" onClick={retry}>
          Try again
        </Button>
      }
    >
      <p className="font-semibold">This page hit an unexpected problem.</p>
      <p className="text-xs opacity-80">{error.digest ? `Reference: ${error.digest}` : "Please try again."} Your saved data is safe in Google Sheets.</p>
    </Alert>
  );
}
