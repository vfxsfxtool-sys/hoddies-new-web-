import React, { useEffect, useMemo, useState } from 'react';
import { distributeMasonryColumns } from '../lib/commerce';

export interface MasonryColsConfig {
  base: number;
  md: number;
  lg: number;
  xl?: number;
}

interface MasonryProductGridProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  cols?: MasonryColsConfig;
  gapClassName?: string;
  className?: string;
  testId?: string;
}

function resolveColumnsForWidth(width: number, cols: MasonryColsConfig): number {
  if (cols.xl && width >= 1280) return cols.xl;
  if (width >= 1024) return cols.lg;
  if (width >= 768) return cols.md;
  return cols.base;
}

export function MasonryProductGrid<T>({
  items,
  getKey,
  renderItem,
  cols = { base: 2, md: 3, lg: 4 },
  gapClassName = 'gap-3 sm:gap-5 md:gap-6',
  className = '',
  testId,
}: MasonryProductGridProps<T>) {
  const [columnCount, setColumnCount] = useState<number>(() => {
    if (typeof window === 'undefined') return cols.lg;
    return resolveColumnsForWidth(window.innerWidth, cols);
  });

  useEffect(() => {
    const update = () => {
      const next = resolveColumnsForWidth(window.innerWidth, cols);
      setColumnCount((prev) => (prev === next ? prev : next));
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, [cols.base, cols.md, cols.lg, cols.xl]);

  const columns = useMemo(
    () => distributeMasonryColumns(items, columnCount),
    [items, columnCount]
  );

  return (
    <div
      data-testid={testId}
      className={`flex items-start ${gapClassName} ${className}`.trim()}
    >
      {columns.map((colItems, colIdx) => (
        <div
          key={`col-${columnCount}-${colIdx}`}
          className={`flex-1 min-w-0 flex flex-col ${gapClassName}`}
        >
          {colItems.map((item) => (
            <div key={getKey(item)} className="min-w-0">
              {renderItem(item)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
