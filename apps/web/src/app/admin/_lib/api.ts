import type {
  Activity,
  AdminCalendar,
  BookingActionRequest,
  BookingDetail,
  BookingView,
  CheckInput,
  Customer,
  CustomerDetail,
  CustomerEdit,
  EditBooking,
  ExpenseInput,
  Holiday,
  Item,
  ItemInput,
  MoneyView,
  NewBooking,
  Person,
  Repair,
  RepairInput,
  Settings,
  SitePhoto,
  TodayView,
  WaterInput,
} from '@rkn/shared';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shrink } from './image';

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
        : body instanceof Blob
          ? { headers: { 'content-type': body.type }, body }
          : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(
      'offline',
      method === 'GET' ? 'ต่ออินเทอร์เน็ตไม่ได้' : 'ต่ออินเทอร์เน็ตไม่ได้ ยังไม่ได้บันทึก',
    );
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
  useSave((input: BookingActionRequest) =>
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

export const useToday = () =>
  useQuery({ queryKey: ['today'], queryFn: () => request<TodayView>('GET', '/today') });
export const useReportWater = () =>
  useSave((input: WaterInput) => request('POST', '/water', input));

export const fileUrl = (id: string) => `/admin/api/files/${id}`;
export const useUpload = () =>
  useMutation({
    mutationFn: async ({ kind, file }: { kind: 'bill' | 'item' | 'site'; file: File }) =>
      request<{ id: string }>('POST', `/files?kind=${kind}`, await shrink(file)),
  });
export const useAttachSlip = (id: string) =>
  useSave(async (file: File) =>
    request<BookingDetail>('POST', `/bookings/${id}/slips`, await shrink(file)),
  );
export const useRemoveSlip = (id: string) =>
  useSave((file: string) => request<BookingDetail>('DELETE', `/bookings/${id}/slips/${file}`));

export const useCustomers = (q = '', enabled = true) =>
  useQuery({
    queryKey: ['customers', q],
    queryFn: () => request<Customer[]>('GET', `/customers?${query(q ? { q } : {})}`),
    placeholderData: enabled ? (previous) => previous : undefined,
    enabled,
  });
export const useCustomer = (id: string) =>
  useQuery({
    queryKey: ['customer', id],
    queryFn: () => request<CustomerDetail>('GET', `/customers/${encodeURIComponent(id)}`),
  });
export const useEditCustomer = (id: number) =>
  useSave((input: CustomerEdit) => request<CustomerDetail>('PUT', `/customers/${id}`, input));

export const useMoney = (month: string) =>
  useQuery({
    queryKey: ['money', month],
    queryFn: () => request<MoneyView>('GET', `/money?month=${month}`),
    placeholderData: (previous) => previous,
  });
export const useSaveExpense = () =>
  useSave(({ id, ...input }: ExpenseInput & { id?: number }) =>
    id ? request('PUT', `/expenses/${id}`, input) : request('POST', '/expenses', input),
  );
export const useRemoveExpense = () => useSave((id: number) => request('DELETE', `/expenses/${id}`));

export const useItems = () =>
  useQuery({ queryKey: ['items'], queryFn: () => request<Item[]>('GET', '/items') });
export const useSaveItem = () =>
  useSave(({ id, ...input }: ItemInput & { id?: number }) =>
    id ? request('PUT', `/items/${id}`, input) : request('POST', '/items', input),
  );
export const useAdjustItem = () =>
  useSave(({ id, by }: { id: number; by: number }) =>
    request('POST', `/items/${id}/adjust`, { by }),
  );
export const useRemoveItem = () => useSave((id: number) => request('DELETE', `/items/${id}`));
export const useRepairs = () =>
  useQuery({ queryKey: ['repairs'], queryFn: () => request<Repair[]>('GET', '/repairs') });
export const useAddRepair = () =>
  useSave((input: RepairInput) => request('POST', '/repairs', input));
export const useFinishRepair = () =>
  useSave(({ id, cost }: { id: number; cost: number | null }) =>
    request('POST', `/repairs/${id}/done`, { cost }),
  );
export const useRemoveRepair = () => useSave((id: number) => request('DELETE', `/repairs/${id}`));
export const useCheckStay = (id: string) =>
  useSave((input: CheckInput) => request('POST', `/bookings/${id}/check`, input));

export const useLine = () =>
  useQuery({ queryKey: ['line'], queryFn: () => request<{ ready: boolean }>('GET', '/line') });
export const useTestLine = () =>
  useMutation({ mutationFn: () => request('POST', '/line/test', {}) });
export const usePeople = () =>
  useQuery({ queryKey: ['people'], queryFn: () => request<Person[]>('GET', '/people') });
export const usePhotos = () =>
  useQuery({ queryKey: ['photos'], queryFn: () => request<SitePhoto[]>('GET', '/photos') });
export const useSavePhotos = () =>
  useSave((list: SitePhoto[]) => request<SitePhoto[]>('PUT', '/photos', list));

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'ระบบขัดข้อง ลองใหม่อีกครั้ง';
