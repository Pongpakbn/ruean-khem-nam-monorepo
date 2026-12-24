export class ApiError extends Error {
  readonly code: string;
  readonly field?: string;
  readonly bookings?: { id: string; guestName: string }[];
  constructor(
    code: string,
    message: string,
    field?: string,
    bookings?: { id: string; guestName: string }[],
  ) {
    super(message);
    this.code = code;
    this.field = field;
    this.bookings = bookings;
  }
}

/** เรียก API จากหน้าจอ ผิดพลาดแบบไหนก็ได้ ApiError ที่มีข้อความให้คนอ่าน */
export async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(body === undefined
        ? {}
        : body instanceof Blob
          ? { headers: { 'content-type': body.type }, body }
          : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    // เน็ตอาจหลุดหลังบันทึกไปแล้ว จึงไม่บอกว่ายังไม่ได้บันทึก
    throw new ApiError('offline', 'ต่ออินเทอร์เน็ตไม่ได้ ตรวจสัญญาณแล้วลองอีกครั้ง');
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

export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : 'ระบบขัดข้อง ลองใหม่อีกครั้ง';
