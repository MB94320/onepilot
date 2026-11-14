/** A loaded server batch must never be paginated a second time in the UI. */
export type P6ServerPagination = {
  page: number;
  pageSize: number;
  /** Total for the server-paginated scope, before any filtering of the loaded page. */
  total: number;
  totalScopeLabel?: string;
  onPageChange: (page: number) => void;
};

export function p6RequestedPage(value: string) {
  return /^[0-9]{1,9}$/.test(value) ? Number(value) : 0;
}

export function p6PaginationWindow(count: number, page: number, pageSize: number, server?: Pick<P6ServerPagination, 'page' | 'pageSize' | 'total'>) {
  const size = Math.max(1, Math.floor(server?.pageSize ?? pageSize));
  const total = Math.max(0, server?.total ?? count);
  const pages = Math.max(1, Math.ceil(total / size));
  const currentPage = Math.max(0, Math.min(Math.floor(server?.page ?? page), pages - 1));
  return {
    total, pages, currentPage,
    start: server ? 0 : currentPage * size,
    end: server ? count : (currentPage + 1) * size,
  };
}
