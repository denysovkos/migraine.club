import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';

/** Header for an admin tool page: a back link, the title and one line on what it is for. */
export function AdminPageHeader(props: {
  backHref: string;
  backLabel: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-6">
      <Link
        href={props.backHref}
        className="-ml-1 inline-flex min-h-11 items-center gap-1 rounded-lg pr-3 text-sm font-medium text-primary hover:bg-muted/60"
      >
        <ChevronLeft className="size-4" aria-hidden="true" />
        {props.backLabel}
      </Link>
      <h1 className="mt-1 text-2xl font-semibold">{props.title}</h1>
      {props.description && <p className="mt-1 text-sm text-muted-foreground">{props.description}</p>}
    </div>
  );
}
