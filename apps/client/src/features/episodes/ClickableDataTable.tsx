'use client';

import type { ColumnDef, RowData } from '@tanstack/react-table';
import type { BasicTableFeatures } from '@/components/ui/table-features';
import { flexRender, useTable } from '@tanstack/react-table';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

import { basicTableFeatures } from '@/components/ui/table-features';

type ClickableDataTableProps<TData extends RowData> = {
  columns: ColumnDef<BasicTableFeatures, TData, unknown>[];
  data: TData[];
  /**
   * Where a row leads. The whole row opens it; a column should also render a
   * real link to it, which keyboard and screen reader users reach and which
   * the row leaves to the browser.
   */
  getRowHref?: (row: TData) => string;
};

/** Whether a click landed on something that handles it itself. */
function onInteractive(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('a, button, input, select, textarea, label') !== null;
}

export function ClickableDataTable<TData extends RowData>({
  columns,
  data,
  getRowHref,
}: ClickableDataTableProps<TData>) {
  const router = useRouter();
  const table = useTable({
    features: basicTableFeatures,
    data,
    columns,
  });
  const t = useTranslations('DataTable');

  return (
    <div className="rounded-md border bg-card">
      <Table>
        <TableHeader>
          {table.getHeaderGroups().map(headerGroup => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                return (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(
                          header.column.columnDef.header,
                          header.getContext(),
                        )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows?.length
            ? (
                table.getRowModel().rows.map(row => (
                  <TableRow
                    key={row.id}
                    data-href={getRowHref ? getRowHref(row.original) : undefined}
                    onClick={getRowHref
                      ? (e) => {
                          if (onInteractive(e.target)) {
                            return;
                          }
                          const href = getRowHref(row.original);
                          if (e.metaKey || e.ctrlKey || e.shiftKey) {
                            window.open(href, '_blank', 'noopener');
                          } else {
                            router.push(href);
                          }
                        }
                      : undefined}
                    onAuxClick={getRowHref
                      ? (e) => {
                          if (e.button === 1 && !onInteractive(e.target)) {
                            window.open(getRowHref(row.original), '_blank', 'noopener');
                          }
                        }
                      : undefined}
                    className={getRowHref ? 'cursor-pointer transition-colors hover:bg-muted/80 active:bg-muted' : ''}
                  >
                    {row.getAllCells().map(cell => (
                      <TableCell key={cell.id} className="whitespace-nowrap">
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )
            : (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-24 text-center">
                    {t('no_results')}
                  </TableCell>
                </TableRow>
              )}
        </TableBody>
      </Table>
    </div>
  );
}
