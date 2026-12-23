import { EXPENSE_LABEL, METHOD_LABEL, type MoneyView, PAYMENT_LABEL, signed } from '@rkn/shared';

/** ช่องที่ขึ้นต้นด้วยเครื่องหมายพวกนี้ Excel จะรันเป็นสูตร ชื่อลูกค้าพิมพ์มาเองจึงต้องกันไว้ */
const cell = (v: string | number) => {
  const text = typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return `"${text.replaceAll('"', '""')}"`;
};

export function moneyCsv({ payments, expenses }: Pick<MoneyView, 'payments' | 'expenses'>): string {
  const rows = [
    ...payments.map((p) => [
      p.paidOn,
      PAYMENT_LABEL[p.kind],
      p.guestName,
      p.bookingId,
      METHOD_LABEL[p.method],
      signed(p),
    ]),
    ...expenses.map((e) => [e.spentOn, EXPENSE_LABEL[e.category], e.note, '', '', -e.amount]),
  ].sort((a, b) => String(a[0]).localeCompare(String(b[0])));
  const all = [['วันที่', 'รายการ', 'รายละเอียด', 'เลขที่จอง', 'วิธีจ่าย', 'บาท'], ...rows];
  // BOM ทำให้ Excel อ่านภาษาไทยถูก
  return `\uFEFF${all.map((r) => r.map(cell).join(',')).join('\r\n')}`;
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
