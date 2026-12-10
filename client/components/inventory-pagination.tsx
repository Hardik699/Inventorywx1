import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function usePagination<T>(items: T[]) {
  const [pageSize, setPageSize] = useState(10);
  const [requestedPage, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const start = (page - 1) * pageSize;

  return {
    pageItems: items.slice(start, start + pageSize),
    page,
    pageCount,
    pageSize,
    total: items.length,
    setPage,
    changePageSize: (size: number) => {
      setPageSize(size);
      setPage(1);
    },
  };
}

export type Pager = Omit<ReturnType<typeof usePagination<unknown>>, "pageItems">;

function visiblePages(page: number, pageCount: number): (number | "ellipsis")[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages = new Set([1, pageCount, page - 1, page, page + 1]);
  const sorted = [...pages].filter((item) => item >= 1 && item <= pageCount).sort((a, b) => a - b);
  return sorted.flatMap((item, index) =>
    index > 0 && item - sorted[index - 1] > 1 ? ["ellipsis" as const, item] : [item],
  );
}

export function TablePagination({ pager }: { pager: Pager }) {
  const { page, pageCount, pageSize, total, setPage, changePageSize } = pager;
  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 border-t border-slate-700 px-4 py-3 text-sm text-slate-300 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="text-slate-400">Rows per page</span>
        <Select value={String(pageSize)} onValueChange={(value) => changePageSize(Number(value))}>
          <SelectTrigger aria-label="Rows per page" className="h-9 w-20 border-slate-600 bg-slate-950/60 text-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="border-slate-700 bg-slate-900 text-white">
            <SelectItem value="10">10</SelectItem>
            <SelectItem value="20">20</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-slate-400">
          {from}–{to} of {total}
        </span>
      </div>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
          aria-label="Previous page"
          className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        {visiblePages(page, pageCount).map((item, index) =>
          item === "ellipsis" ? (
            <span key={`ellipsis-${index}`} className="px-2 text-slate-500">…</span>
          ) : (
            <Button
              key={item}
              type="button"
              variant="outline"
              size="sm"
              aria-current={item === page ? "page" : undefined}
              onClick={() => setPage(item)}
              className={item === page
                ? "border-cyan-500 bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                : "border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"}
            >
              {item}
            </Button>
          ),
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page === pageCount}
          onClick={() => setPage(page + 1)}
          aria-label="Next page"
          className="border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </nav>
    </div>
  );
}
