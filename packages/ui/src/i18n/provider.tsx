'use client';
// DS-internal strings and locale (docs/architecture/07 §7.1). Products bridge their own i18n library
// into this provider; @rkn/ui never depends on one. Without a provider, Thai is the default.
import { createContext, type ReactNode, use, useMemo } from 'react';
import { SharedTooltipProvider } from '../components/tooltip.tsx';

export type WdsLang = 'th' | 'en';

const defaults = {
  th: {
    loading: 'กำลังโหลด…',
    required: 'จำเป็น',
    optional: 'ไม่บังคับ',
    characterCount: '{count}/{max} ตัวอักษร',
    characterLimit: 'เหลืออีก {remaining} ตัวอักษร',
    close: 'ปิด',
    remove: 'ลบ {label}',
    selectPlaceholder: 'เลือก…',
    notifications: 'การแจ้งเตือน',
    dismiss: 'ปิดการแจ้งเตือน',
    stillLoading: 'ยังโหลดอยู่ อาจใช้เวลาสักครู่…',
    retry: 'ลองอีกครั้ง',
    errorCode: 'รหัสข้อผิดพลาด',
    errorGenericTitle: 'เกิดข้อผิดพลาด',
    errorGenericDescription: 'ระบบขัดข้องชั่วคราว โปรดลองอีกครั้ง',
    errorOfflineTitle: 'ไม่มีการเชื่อมต่ออินเทอร์เน็ต',
    errorOfflineDescription: 'ตรวจสอบการเชื่อมต่อ แล้วลองอีกครั้ง',
    errorNotFoundTitle: 'ไม่พบหน้าที่ต้องการ',
    errorNotFoundDescription: 'หน้านี้อาจถูกย้ายหรือลบไปแล้ว',
    errorForbiddenTitle: 'ไม่มีสิทธิ์เข้าถึง',
    errorForbiddenDescription: 'ติดต่อผู้ดูแลเพื่อขอสิทธิ์เข้าถึงหน้านี้',
    errorServerTitle: 'เซิร์ฟเวอร์ขัดข้อง',
    errorServerDescription: 'ทีมงานกำลังแก้ไข โปรดลองใหม่ภายหลัง',
    mainNavigation: 'เมนูหลัก',
    openMenu: 'เปิดเมนู',
    collapseSidebar: 'ย่อแถบเมนู',
    expandSidebar: 'ขยายแถบเมนู',
    breadcrumb: 'เส้นทางหน้า',
    switchToDark: 'สลับเป็นโหมดมืด',
    switchToLight: 'สลับเป็นโหมดสว่าง',
    tableTools: 'เครื่องมือตาราง',
    clearSearch: 'ล้างคำค้นหา',
    filters: 'ตัวกรอง',
    clearAllFilters: 'ล้างตัวกรองทั้งหมด',
    cancel: 'ยกเลิก',
    confirm: 'ยืนยัน',
    working: 'กำลังดำเนินการ…',
    actionFailed: 'ดำเนินการไม่สำเร็จ ลองอีกครั้ง',
    discardTitle: 'ทิ้งการเปลี่ยนแปลงที่ยังไม่บันทึก?',
    discardDescription: 'ข้อมูลที่แก้ไขไว้จะหายไป',
    keepEditing: 'แก้ไขต่อ',
    discardChanges: 'ทิ้งการเปลี่ยนแปลง',
    noResults: 'ไม่พบผลลัพธ์',
    searchPlaceholder: 'ค้นหา…',
    clearSelection: 'ล้างที่เลือก',
    resultsCount: 'พบ {count} รายการ',
    chartViewAsTable: 'ดูเป็นตาราง',
    chartViewAsChart: 'ดูเป็นกราฟ',
    selectAllRows: 'เลือกทุกแถว',
    selectRow: 'เลือกแถว {label}',
    sortBy: 'เรียงตาม {label}',
    sortColumn: 'เรียงลำดับ',
    previousPage: 'หน้าก่อนหน้า',
    nextPage: 'หน้าถัดไป',
    pageOf: 'หน้า {page} จาก {total}',
    rowsSelected: 'เลือกแล้ว {count} แถว',
    noRows: 'ไม่มีข้อมูล',
    openCalendar: 'เปิดปฏิทิน',
    previousMonth: 'เดือนก่อนหน้า',
    nextMonth: 'เดือนถัดไป',
    dateFormatHint: 'วว/ดด/ปปปป',
    dateInvalid: 'วันที่ไม่ถูกต้อง',
    chooseDate: 'เลือกวันที่',
    today: 'วันนี้',
    startDate: 'วันเริ่มต้น',
    endDate: 'วันสิ้นสุด',
    viewAll: 'ดูทั้งหมด',
    dropzoneIdle: 'ลากไฟล์มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์',
    dropzoneReplace: '{size} · คลิกหรือลากไฟล์ใหม่มาวางเพื่อเปลี่ยน',
    amountPlus: 'บวก {amount}',
    amountMinus: 'ลบ {amount}',
    pagination: 'เลขหน้า',
    rowsPerPage: 'ต่อหน้า',
    search: 'ค้นหา',
    results: 'ผลลัพธ์',
    commandPaletteHint: 'พิมพ์เพื่อค้นหา ใช้ลูกศรเลื่อนดูผลลัพธ์ และกด Enter เพื่อเปิด',
    noResultsFor: 'ไม่พบผลลัพธ์สำหรับ "{query}"',
  },
  en: {
    loading: 'Loading…',
    required: 'required',
    optional: 'optional',
    characterCount: '{count}/{max} characters',
    characterLimit: '{remaining} characters left',
    close: 'Close',
    remove: 'Remove {label}',
    selectPlaceholder: 'Select…',
    notifications: 'Notifications',
    dismiss: 'Dismiss notification',
    stillLoading: 'Still loading. This may take a moment…',
    retry: 'Try again',
    errorCode: 'Error code',
    errorGenericTitle: 'Something went wrong',
    errorGenericDescription: 'The system had a temporary problem. Please try again.',
    errorOfflineTitle: 'You’re offline',
    errorOfflineDescription: 'Check your connection, then try again.',
    errorNotFoundTitle: 'Page not found',
    errorNotFoundDescription: 'This page may have been moved or deleted.',
    errorForbiddenTitle: 'You don’t have access',
    errorForbiddenDescription: 'Ask an admin for access to this page.',
    errorServerTitle: 'Server problem',
    errorServerDescription: 'We’re working on it. Please try again later.',
    mainNavigation: 'Main navigation',
    openMenu: 'Open menu',
    collapseSidebar: 'Collapse sidebar',
    expandSidebar: 'Expand sidebar',
    breadcrumb: 'Breadcrumb',
    switchToDark: 'Switch to dark mode',
    switchToLight: 'Switch to light mode',
    tableTools: 'Table tools',
    clearSearch: 'Clear search',
    filters: 'Filters',
    clearAllFilters: 'Clear all filters',
    cancel: 'Cancel',
    confirm: 'Confirm',
    working: 'Working…',
    actionFailed: 'That did not work. Try again.',
    discardTitle: 'Discard unsaved changes?',
    discardDescription: 'What you changed will be lost.',
    keepEditing: 'Keep editing',
    discardChanges: 'Discard changes',
    noResults: 'No results',
    searchPlaceholder: 'Search…',
    clearSelection: 'Clear selection',
    resultsCount: '{count} results',
    chartViewAsTable: 'View as table',
    chartViewAsChart: 'View as chart',
    selectAllRows: 'Select all rows',
    selectRow: 'Select row {label}',
    sortBy: 'Sort by {label}',
    sortColumn: 'Sort',
    previousPage: 'Previous page',
    nextPage: 'Next page',
    pageOf: 'Page {page} of {total}',
    rowsSelected: '{count} rows selected',
    noRows: 'No data',
    openCalendar: 'Open calendar',
    previousMonth: 'Previous month',
    nextMonth: 'Next month',
    dateFormatHint: 'DD/MM/YYYY',
    dateInvalid: 'Invalid date',
    chooseDate: 'Choose date',
    today: 'Today',
    startDate: 'Start date',
    endDate: 'End date',
    viewAll: 'View all',
    dropzoneIdle: 'Drop a file here, or click to choose one',
    dropzoneReplace: '{size} · click or drop another file to replace it',
    amountPlus: 'plus {amount}',
    amountMinus: 'minus {amount}',
    pagination: 'Pagination',
    rowsPerPage: 'Rows per page',
    search: 'Search',
    results: 'Results',
    commandPaletteHint:
      'Type to search, use the arrow keys to move through the results and Enter to open one.',
    noResultsFor: 'No results for "{query}"',
  },
} satisfies Record<WdsLang, Record<string, string>>;

export type WdsMessages = (typeof defaults)['th'];

const LOCALE: Record<WdsLang, string> = { th: 'th-TH', en: 'en-GB' };

interface WdsI18n {
  lang: WdsLang;
  /** BCP 47 locale for Intl (th → th-TH, en → en-GB). */
  locale: string;
  t: WdsMessages;
  /** The app's default ISO 4217 currency (e.g. "THB"), used by money components that are not given one. None by default. */
  currency?: string;
}

const Ctx = createContext<WdsI18n>({ lang: 'th', locale: LOCALE.th, t: defaults.th });

export interface WdsProviderProps {
  lang?: WdsLang;
  messages?: Partial<WdsMessages>;
  currency?: string;
  children: ReactNode;
}

export function WdsProvider({ lang = 'th', messages, currency, children }: WdsProviderProps) {
  const value = useMemo(
    () => ({ lang, locale: LOCALE[lang], t: { ...defaults[lang], ...messages }, currency }),
    [lang, messages, currency],
  );
  return (
    <Ctx value={value}>
      <SharedTooltipProvider>{children}</SharedTooltipProvider>
    </Ctx>
  );
}

export const useWdsI18n = () => use(Ctx);

export const format = (template: string, vars: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
