import type {
  Activity,
  AdminCalendar,
  BookingActionRequest,
  BookingDetail,
  BookingView,
  BotCheckState,
  CheckInput,
  ClearText,
  Customer,
  CustomerDetail,
  CustomerEdit,
  EditBooking,
  EraseCustomer,
  ExpenseInput,
  Holiday,
  Item,
  ItemEdit,
  ItemInput,
  MoneyView,
  NewBooking,
  OldCustomer,
  PaymentMethod,
  Person,
  Repair,
  RepairInput,
  Settings,
  SitePhoto,
  TextList,
  TodayView,
} from '@rkn/shared';
import { ApiError, messageOf, request } from '@rkn/shared/client';
import { shrink } from '@rkn/shared/image';
import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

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

export const useBooking = (id: string, { fresh = false } = {}) =>
  useQuery({
    queryKey: ['booking', id],
    refetchOnMount: fresh ? 'always' : true,
    queryFn: () => request<BookingDetail>('GET', `/bookings/${encodeURIComponent(id)}`),
  });

export const useSettings = () =>
  useQuery({ queryKey: ['settings'], queryFn: () => request<Settings>('GET', '/settings') });

export const useBotCheck = () =>
  useQuery({
    queryKey: ['bot-check'],
    queryFn: () => request<{ state: BotCheckState }>('GET', '/bot-check'),
  });

export const useHolidays = (from: string, to: string) =>
  useQuery({
    queryKey: ['holidays', from, to],
    queryFn: () => request<Holiday[]>('GET', `/holidays?${query({ from, to })}`),
  });

/** บันทึกทั้งปีมีหลายพันรายการได้ จึงไม่ดึงซ้ำทุก 30 วินาทีเหมือนข้อมูลอื่น */
export const useActivity = (year: number) =>
  useQuery({
    queryKey: ['activity', year],
    queryFn: () => request<Activity[]>('GET', `/activity?year=${year}`),
    refetchInterval: false,
  });
export const useActivityMonths = () =>
  useQuery({
    queryKey: ['activity-months'],
    queryFn: () => request<string[]>('GET', '/activity/months'),
  });

/** ข้อความที่พิมพ์เองและไม่มีหน้าจอให้แก้แล้ว */
export const useTexts = (q = '') =>
  useQuery({
    queryKey: ['texts', q],
    queryFn: () => request<TextList>('GET', `/texts?${query(q ? { q } : {})}`),
    placeholderData: (previous) => previous,
  });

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
/** ลงมัดจำของรายการที่เพิ่งสร้าง แล้วแนบสลิปถ้าเลือกรูปไว้ */
export const useRecordDeposit = () =>
  useSave(
    async ({
      booking: { id, version },
      method,
      slip,
    }: {
      booking: BookingDetail;
      method: PaymentMethod;
      slip: File | null;
    }) => {
      const saved = await request<BookingDetail>('POST', `/bookings/${id}/actions`, {
        action: 'receive_deposit',
        version,
        method,
      });
      return slip
        ? request<BookingDetail>('POST', `/bookings/${id}/slips`, await shrink(slip))
        : saved;
    },
  );
/** listed เป็น false คือลบแล้ว แต่ยังจดรายการไว้ลบซ้ำหลังกู้ไม่ได้ */
type Listed = { listed: boolean };
export const useClearText = () =>
  useSave((input: ClearText) => request<Listed>('POST', '/texts/clear', input));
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

export const fileUrl = (id: string) => `/api/files/${id}`;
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
export const useEraseCustomer = (id: number) =>
  useSave((input: EraseCustomer) => request<Listed>('POST', `/customers/${id}/erase`, input));
/** รายชื่อเดิมที่ต้องเลือกก่อนลบ same คือที่เลือกแล้วว่าเป็นคนเดียวกัน อาจมีรายชื่อก่อนหน้านั้นเพิ่ม */
export const useOldCustomers = (id: number, same: number[]) =>
  useQuery({
    queryKey: ['old-customers', id, ...same],
    queryFn: () =>
      request<OldCustomer[]>('GET', `/customers/${id}/old?${query({ same: String(same) })}`),
    placeholderData: (previous) => previous,
  });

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
  useSave(({ id, ...input }: (ItemInput & { id?: undefined }) | (ItemEdit & { id: number })) =>
    id ? request('PUT', `/items/${id}`, input) : request('POST', '/items', input),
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
  useQuery({
    queryKey: ['line'],
    queryFn: () =>
      request<{ ready: boolean; quota: { limit: number; used: number } | null }>('GET', '/line'),
  });
export const useTestLine = () =>
  useMutation({ mutationFn: () => request('POST', '/line/test', {}) });
export const usePeople = () =>
  useQuery({ queryKey: ['people'], queryFn: () => request<Person[]>('GET', '/people') });
export const usePhotos = () =>
  useQuery({ queryKey: ['photos'], queryFn: () => request<SitePhoto[]>('GET', '/photos') });
export const useSavePhotos = () =>
  useSave((list: SitePhoto[]) => request<SitePhoto[]>('PUT', '/photos', list));

export { ApiError, messageOf };
