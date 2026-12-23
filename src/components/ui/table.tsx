import * as React from 'react';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'center' | 'right';
  render: (row: T) => React.ReactNode;
  hideOnMobile?: boolean;
}

export interface DataTableProps<T> {
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  mobileSummary?: (row: T) => React.ReactNode;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  mobileSummary,
}: DataTableProps<T>) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full border-collapse text-center text-sm">
          <thead>
            <tr className="border-b border-[#D7E8E5] bg-[#F2FAF9]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="whitespace-nowrap px-3.5 py-3 text-center align-middle text-xs font-semibold uppercase tracking-wide text-[#4E6B6E]"
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2EEEC] bg-white">
            {rows.map((row) => (
              <tr key={rowKey(row)} className="transition-colors duration-150 hover:bg-[#E6F7F4]/55">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3.5 py-3 text-center align-middle text-sm text-[#0F292E] ${
                      col.align === 'right' ? 'tabular-nums' : ''
                    }`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Deliberate stacked mobile summary layout instead of squeezing wide tables */}
      <div className="divide-y divide-[#E2E8F0] md:hidden">
        {rows.map((row) => (
          <div key={rowKey(row)} className="space-y-2 bg-white px-4 py-3.5 transition-colors duration-150 hover:bg-[#F8FAFC]/80">
            {mobileSummary ? (
              mobileSummary(row)
            ) : (
              columns
                .filter((col) => !col.hideOnMobile)
                .map((col) => (
                  <div key={col.key} className="flex items-baseline justify-between gap-4 text-sm">
                    <span className="text-xs font-medium text-[#475569]">{col.header}</span>
                    <span
                      className={`text-[#0F172A] ${col.align === 'right' ? 'tabular-nums font-medium' : ''}`}
                    >
                      {col.render(row)}
                    </span>
                  </div>
                ))
            )}
          </div>
        ))}
      </div>
    </>
  );
}
