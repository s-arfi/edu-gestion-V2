import Link from "next/link";
import { Button } from "@/components/ui";

export function ExportMenu({
  pdfHref,
  label = "Exporter",
}: {
  csvHref?: string;
  pdfHref: string;
  label?: string;
}) {
  return (
    <div className="no-print flex flex-wrap items-center gap-2">
      <Link href={pdfHref} prefetch={false} target="_blank">
        <Button type="button" variant="secondary">
          Exporter PDF
        </Button>
      </Link>
    </div>
  );
}
