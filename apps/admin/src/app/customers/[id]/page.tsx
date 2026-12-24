'use client';

import {
  Alert,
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
  eraseBlocker,
  HEARD_LABEL,
  type HeardFrom,
  phoneSchema,
} from '@rkn/shared';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { BookingList } from '../../_components/BookingList';
import {
  Column,
  done,
  Facts,
  FormDialog,
  Muted,
  Page,
  RouterLink,
  Split,
  TextLink,
  Waiting,
} from '../../_components/ui';
import { messageOf, useCustomer, useEditCustomer, useEraseCustomer } from '../../_lib/api';
import { baht, longDate, phoneText, shortDate, useNow } from '../../_lib/format';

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

/** ลบแล้วกู้ไม่ได้ จึงให้พิมพ์เบอร์ที่ลูกค้าบอกมาเทียบก่อน กันลบผิดคน */
function EraseDialog({ customer: c, onClose }: { customer: CustomerDetail; onClose: () => void }) {
  const router = useRouter();
  const erase = useEraseCustomer(c.id);
  const [typed, setTyped] = useState('');
  const phone = phoneSchema.safeParse(typed).data;
  const unpaid = c.bookings.filter((b) => b.status === 'checked_out' && b.balance > 0);
  function submit() {
    if (!phone) return;
    erase.mutate(phone, {
      onSuccess: () => {
        done('ลบข้อมูลลูกค้าแล้ว');
        router.replace('/customers');
      },
    });
  }
  return (
    <FormDialog
      title={`ลบข้อมูลของ ${c.name}`}
      submit="ลบถาวร"
      size="md"
      danger
      onSubmit={submit}
      onClose={onClose}
      blocked={phone !== c.phone}
      busy={erase.isPending}
      error={erase.error && messageOf(erase.error)}
      errorTitle="ยังไม่ได้ลบ"
    >
      <Alert tone="danger" title="ลบแล้วเอากลับมาไม่ได้">
        ชื่อ เบอร์ โน้ต รูปสลิป และเลขอ้างอิงการโอนจะหายจากทั้ง {c.bookings.length} การจอง
        ลิงก์การจองของลูกค้าจะเปิดไม่ได้ เหลือแค่วันที่ ที่พัก และยอดเงินไว้คิดรายรับ ถ้ายังไม่ได้เช็กของหลังลูกค้าออก
        ให้เช็กก่อนลบ
      </Alert>
      {unpaid.length > 0 && (
        <Alert tone="warning" title="ลูกค้ายังจ่ายไม่ครบ">
          ค้าง {baht(unpaid.reduce((sum, b) => sum + b.balance, 0))} ลบแล้วจะตามเก็บไม่ได้
        </Alert>
      )}
      <Muted>
        โน้ตที่ไม่ได้อยู่กับการจอง เช่น รายจ่ายหรือเหตุผลปิดวัน ระบบลบให้เฉพาะเบอร์และชื่อที่มีนามสกุล ที่ต้องตรวจเองคือชื่อเล่น
        ชื่อที่พิมพ์ติดกับคำอื่น และชื่อหรือเบอร์ที่ตอนนี้มีลูกค้าอีกคนใช้อยู่ ส่วนข้อความใน LINE และไฟล์สำรองเก่ายังมีข้อมูลนี้อยู่
      </Muted>
      <Field label="พิมพ์เบอร์ของลูกค้าคนนี้เพื่อยืนยัน" hint="ถามเบอร์ที่ใช้จองจากคนที่ขอให้ลบ">
        <Input
          type="tel"
          autoComplete="off"
          value={typed}
          onChange={(e) => {
            erase.reset();
            setTyped(e.target.value);
          }}
        />
      </Field>
    </FormDialog>
  );
}

function Erase({ customer: c }: { customer: CustomerDetail }) {
  const [asking, setAsking] = useState(false);
  const blocked = c.bookings.flatMap((b) => {
    const reason = eraseBlocker(b);
    return reason ? [{ id: b.id, checkIn: b.checkIn, reason }] : [];
  });
  return (
    <SectionCard title="ลบข้อมูลตามที่ลูกค้าขอ">
      {blocked.length > 0 ? (
        <Alert tone="info" variant="outline" title="ยังลบไม่ได้ จัดการรายการนี้ให้จบก่อน">
          <ul>
            {blocked.map((b) => (
              <li key={b.id}>
                <TextLink href={`/bookings/${b.id}`}>{b.id}</TextLink> เข้าพัก {shortDate(b.checkIn)}{' '}
                {b.reason}
              </li>
            ))}
          </ul>
        </Alert>
      ) : (
        <Muted>ลบทุกอย่างที่บอกว่าเป็นใคร เหลือวันที่และยอดเงินไว้คิดรายรับ</Muted>
      )}
      <Button
        variant="danger"
        size="sm"
        className="self-start"
        disabled={blocked.length > 0}
        onClick={() => setAsking(true)}
      >
        ลบข้อมูลลูกค้า
      </Button>
      {asking && <EraseDialog customer={c} onClose={() => setAsking(false)} />}
    </SectionCard>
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
        back={{ href: '/customers', label: 'ลูกค้า', as: RouterLink }}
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
            <Erase customer={c} />
          </Column>
        </Split>
      )}
      {editing && c && <EditDialog customer={c} onClose={() => setEditing(false)} />}
    </Page>
  );
}
