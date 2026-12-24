'use client';

import { EmptyState, PageHeader } from '@pongpakbn/ui';
import { TEXT_SOURCE_LABEL, type TextRow } from '@rkn/shared';
import { useDeferredValue, useMemo, useState } from 'react';
import { type ListColumn, ListTable } from '../_components/ListTable';
import {
  ConfirmButton,
  doneErasing,
  Muted,
  Page,
  RouterLink,
  TextLink,
  Waiting,
} from '../_components/ui';
import { useClearText, useTexts } from '../_lib/api';
import { actionTitle, actorName, dateTime } from '../_lib/format';

const kindText = (r: TextRow) =>
  r.action
    ? `${TEXT_SOURCE_LABEL[r.source]}: ${actionTitle(r.action)}`
    : TEXT_SOURCE_LABEL[r.source];
const actorText = (r: TextRow) => (r.actor ? actorName(r.actor) : '');

function ClearButton({ row }: { row: TextRow }) {
  const clear = useClearText();
  const { source, id, stamp } = row;
  return (
    <ConfirmButton
      title="ล้างข้อความนี้"
      description={`"${row.text}" จะหายไปและเอากลับมาไม่ได้ วันที่ ยอดเงิน และชนิดรายการยังอยู่`}
      confirm="ล้างข้อความ"
      onConfirm={async () => {
        doneErasing('ล้างข้อความแล้ว', await clear.mutateAsync({ source, id, stamp }));
      }}
    >
      ล้าง
    </ConfirmButton>
  );
}

const COLUMNS: ListColumn<TextRow>[] = [
  {
    id: 'at',
    header: 'เมื่อ',
    value: (r) => r.at,
    text: (r) => dateTime(r.at),
    cell: (r) => <span className="whitespace-nowrap">{dateTime(r.at)}</span>,
  },
  { id: 'kind', header: 'เรื่อง', value: kindText },
  {
    id: 'text',
    header: 'ข้อความ',
    value: (r) => r.text,
    cell: (r) => (
      <span className="flex items-center justify-between gap-inline-md">
        <span className="min-w-0 whitespace-pre-line break-words">{r.text}</span>
        <ClearButton row={r} />
      </span>
    ),
  },
  {
    id: 'booking',
    header: 'การจอง',
    value: (r) => r.bookingId ?? '',
    cell: (r) =>
      r.bookingId && <TextLink href={`/bookings/${r.bookingId}`}>{r.bookingId}</TextLink>,
    hideOnMobile: true,
  },
  { id: 'actor', header: 'คนที่พิมพ์', value: actorText, hideOnMobile: true },
];

export default function HistoryPage() {
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search.trim());
  const texts = useTexts(q);
  const rows = useMemo(() => texts.data?.rows, [texts.data]);
  return (
    <Page>
      <PageHeader
        className="mb-0"
        back={{ href: '/settings?tab=log', label: 'คนและประวัติ', as: RouterLink }}
        title="ล้างข้อความในประวัติ"
        description="ข้อความเก่าที่ไม่มีหน้าจอให้แก้แล้ว ใช้ลบชื่อเล่นหรือเรื่องของคนที่ขอให้ลบข้อมูล"
      />
      {!rows ? (
        <Waiting error={texts.error} retry={() => void texts.refetch()} />
      ) : (
        <>
          <ListTable
            caption="ข้อความในประวัติ"
            rows={rows}
            columns={COLUMNS}
            getRowId={(r) => `${r.source}:${r.id}`}
            pageSize={20}
            search={{
              label: 'ค้นหาข้อความ',
              placeholder: 'ชื่อ ข้อความ เลขที่จอง หรือคนที่พิมพ์',
              value: search,
              onChange: setSearch,
            }}
            narrowed={!!q}
            noResults="ไม่พบข้อความที่ค้นหา"
            empty={<EmptyState size="sm" title="ไม่มีข้อความให้ล้าง" />}
          />
          {texts.data?.more && (
            <Muted>แสดงแค่ {rows.length} รายการล่าสุด พิมพ์ค้นหาเพื่อดูรายการที่เก่ากว่านี้</Muted>
          )}
        </>
      )}
    </Page>
  );
}
