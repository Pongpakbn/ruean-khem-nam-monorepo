'use client';

import {
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionCard,
  Select,
  Textarea,
} from '@pongpakbn/ui';
import {
  type CustomerDetail,
  type CustomerEdit,
  customerEditSchema,
  HEARD_LABEL,
  type HeardFrom,
} from '@rkn/shared';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { BookingList } from '../../_components/BookingList';
import {
  Column,
  done,
  Facts,
  FormDialog,
  Page,
  RouterLink,
  Split,
  Waiting,
} from '../../_components/ui';
import { messageOf, useCustomer, useEditCustomer } from '../../_lib/api';
import { baht, longDate, phoneText, useNow } from '../../_lib/format';

const UNKNOWN = 'unknown';
const HEARD = [
  { value: UNKNOWN, label: 'ไม่ทราบ' },
  ...Object.entries(HEARD_LABEL).map(([value, label]) => ({ value, label })),
];

function EditDialog({ customer: c, onClose }: { customer: CustomerDetail; onClose: () => void }) {
  const [start] = useState<CustomerEdit>({
    name: c.name,
    phone: c.phone,
    note: c.note,
    heardFrom: c.heardFrom,
  });
  const [d, setD] = useState(start);
  const [error, setError] = useState('');
  const save = useEditCustomer(c.id);
  const up = (o: Partial<CustomerEdit>) => {
    setError('');
    setD((p) => ({ ...p, ...o }));
  };
  const changed = (Object.keys(d) as (keyof CustomerEdit)[]).some((k) => d[k] !== start[k]);
  function submit() {
    const checked = customerEditSchema.safeParse(d);
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(checked.data, {
      onSuccess: () => {
        done('บันทึกแล้ว');
        onClose();
      },
      onError: (e) => setError(messageOf(e)),
    });
  }
  return (
    <FormDialog
      title="แก้ข้อมูลลูกค้า"
      submit="บันทึก"
      size="md"
      onSubmit={submit}
      onClose={onClose}
      dirty={changed}
      blocked={!changed}
      busy={save.isPending}
      error={error}
    >
      <Field label="ชื่อ">
        <Input value={d.name} maxLength={100} onChange={(e) => up({ name: e.target.value })} />
      </Field>
      <Field label="เบอร์โทร">
        <Input type="tel" value={d.phone} onChange={(e) => up({ phone: e.target.value })} />
      </Field>
      <Field label="โน้ต" markOptional>
        <Textarea
          rows={3}
          maxLength={1000}
          placeholder="เช่น ชอบมากับเพื่อนกลุ่มใหญ่ แพ้อาหารทะเล"
          value={d.note}
          onChange={(e) => up({ note: e.target.value })}
        />
      </Field>
      <Field label="รู้จักเราจาก">
        <Select
          options={HEARD}
          value={d.heardFrom ?? UNKNOWN}
          onValueChange={(v) => up({ heardFrom: v === UNKNOWN ? null : (v as HeardFrom) })}
        />
      </Field>
    </FormDialog>
  );
}

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const customer = useCustomer(id);
  const [editing, setEditing] = useState(false);
  const c = customer.data;
  return (
    <Page>
      <PageHeader
        className="mb-0"
        back={{ href: '/admin/customers', label: 'ลูกค้า', as: RouterLink }}
        title={c?.name ?? 'ลูกค้า'}
        description={
          c && (
            <a
              href={`tel:${c.phone}`}
              className="wds-focus-ring rounded-control-sm text-text-link underline underline-offset-2"
            >
              โทร {phoneText(c.phone)}
            </a>
          )
        }
        action={
          c && (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              แก้ข้อมูล
            </Button>
          )
        }
      />
      {!c ? (
        <Waiting error={customer.error} retry={() => void customer.refetch()} />
      ) : (
        <Split>
          <SectionCard title="การจองทั้งหมด">
            {c.bookings.length > 0 ? (
              <BookingList bookings={c.bookings} now={now} />
            ) : (
              <EmptyState size="sm" title="ยังไม่มีการจอง" />
            )}
          </SectionCard>
          <Column>
            <SectionCard title="ประวัติ">
              <Facts
                rows={[
                  ['มาแล้ว', `${c.visits} ครั้ง`],
                  ['มาล่าสุด', c.lastVisit ? longDate(c.lastVisit) : 'ยังไม่เคยมา'],
                  ['ไม่มา', `${c.noShows} ครั้ง`],
                  ['ยกเลิกเอง', `${c.cancels} ครั้ง`],
                  ['จ่ายแล้วรวม', <b key="spent">{baht(c.spent)}</b>],
                  ['รู้จักเราจาก', c.heardFrom ? HEARD_LABEL[c.heardFrom] : 'ไม่ทราบ'],
                  !!c.note && ['โน้ต', c.note],
                ]}
              />
            </SectionCard>
          </Column>
        </Split>
      )}
      {editing && c && <EditDialog customer={c} onClose={() => setEditing(false)} />}
    </Page>
  );
}
