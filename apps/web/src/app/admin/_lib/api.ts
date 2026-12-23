import type {
  Activity,
  AdminCalendar,
  BookingActionInput,
  BookingDetail,
  BookingView,
  EditBooking,
  Holiday,
  NewBooking,
  Settings,
} from '@rkn/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly field?: string,
    readonly bookings?: { id: string; guestName: string }[],
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/admin/api${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError('offline', 'ต่ออินเทอร์เน็ตไม่ได้ ยังไม่ได้บันทึก');
  }
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: { code: string; message: string; field?: string; bookings?: [] } })
    | null;
  if (res.ok && data) return data;
  const e = data?.error;
  throw new ApiError(
    e?.code ?? 'internal',
    e?.message ?? 'ระบบขัดข้อง ลองใหม่อีกครั้ง',
    e?.field,
    e?.bookings,
  );
}

const query = (o: Record<string, string>) => new URLSearchParams(o).toString();

export const useCalendar = (from: string, to: string) =>
  useQuery({
    queryKey: ['calendar', from, to],
    queryFn: () => request<AdminCalendar>('GET', `/calendar?${query({ from, to })}`),
    placeholderData: (previous) => previous,
  });

export const useBookings = (when: 'upcoming' | 'past', q = '') =>
  useQuery({
    queryKey: ['bookings', when, q],
    queryFn: () =>
      request<BookingView[]>('GET', `/bookings?${query({ when, ...(q ? { q } : {}) })}`),
    placeholderData: (previous) => previous,
  });

export const useBooking = (id: string) =>
  useQuery({
    queryKey: ['booking', id],
    queryFn: () => request<BookingDetail>('GET', `/bookings/${encodeURIComponent(id)}`),
  });

export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => request<Settings>('GET', '/settings') });

export const useHolidays = (from: string, to: string) =>
  useQuery({
    queryKey: ['holidays', from, to],
    queryFn: () => request<Holiday[]>('GET', `/holidays?${query({ from, to })}`),
  });

export const useActivity = () =>
  useQuery({ queryKey: ['activity'], queryFn: () => request<Activity[]>('GET', '/activity') });

/** ทุกการแก้กระทบหลายหน้า (ปฏิทิน รายการ ประวัติ) จึงโหลดใหม่ทั้งหมด ข้อมูลมีน้อย */
const refresh = (client: QueryClient) => client.invalidateQueries();

function useSave<I, O>(run: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSettled: () => refresh(client) });
}

export const useCreateBooking = () =>
  useSave((input: Omit<NewBooking, 'source'> & { source: string }) =>
    request<BookingDetail>('POST', '/bookings', input),
  );
export const useEditBooking = (id: string) =>
  useSave((input: EditBooking) => request<BookingDetail>('PATCH', `/bookings/${id}`, input));
export const useBookingAction = (id: string) =>
  useSave((input: BookingActionInput) =>
    request<BookingDetail>('POST', `/bookings/${id}/actions`, input),
  );
export const useCloseDays = () =>
  useSave((input: { from: string; to: string; reason: string }) =>
    request('POST', '/closures', input),
  );
export const useOpenDays = () =>
  useSave((range: { from: string; to: string }) => request('DELETE', `/closures?${query(range)}`));
export const useSaveSettings = () =>
  useSave((input: Partial<Settings>) => request<Settings>('PATCH', '/settings', input));
export const useSetHoliday = () => useSave((input: Holiday) => request('PUT', '/holidays', input));
export const useRemoveHoliday = () =>
  useSave((date: string) => request('DELETE', `/holidays/${date}`));

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'ระบบขัดข้อง ลองใหม่อีกครั้ง';
