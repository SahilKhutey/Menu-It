import React from 'react';
import './pagination.css';

export interface PaginationProps {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export function Pagination({ page, totalPages, onPageChange, className }: PaginationProps) {
  const safeTotal = Math.max(1, totalPages);

  return (
    <nav aria-label="Pagination" className={['ui-pagination', className].filter(Boolean).join(' ')}>
      <button
        type="button"
        className="ui-pagination__btn"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        Previous
      </button>
      <span className="ui-pagination__info" aria-live="polite">
        Page {page} of {safeTotal}
      </span>
      <button
        type="button"
        className="ui-pagination__btn"
        disabled={page >= safeTotal}
        onClick={() => onPageChange(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
