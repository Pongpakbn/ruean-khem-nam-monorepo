'use client';

import { BedDoubleIcon, HistoryIcon } from '@pongpakbn/icons';
import {
  Alert,
  Button,
  Disclosure,
  EmptyState,
  Field,
  Input,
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
  type OldCustomer,
  phoneSchema,
} from '@rkn/shared';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { BookingList } from '../../_components/BookingList';
import { Header } from '../../_components/Header';
import {
  Choices,
  Column,
  doneErasing,
  doneWith,
  Facts,
  FormDialog,
  Muted,
  Page,
  Panel,
  Split,
  TextLink,
  Waiting,
} from '../../_components/ui';
import {
  messageOf,
  useCustomer,
  useEditCustomer,
  useEraseCustomer,
  useOldCustomers,
} from '../../_lib/api';
import { baht, customerSaved, longDate, phoneText, shortDate, useNow } from '../../_lib/format';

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
  const router = useRouter();
  const up = (o: Partial<CustomerEdit>) => {
    setError('');
    setD((p) => ({ ...p, ...o }));
  };
  const changed = (Object.keys(d) as (keyof CustomerEdit)[]).some((k) => d[k] !== start[k]);
  function submit() {
    const checked = customerEditSchema.safeParse(d);
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(checked.data, {
      onSuccess: (saved) => {
        doneWith(customerSaved(c.id, saved));
        onClose();
        // เบอร์ที่ใส่เป็นของลูกค้าที่มีอยู่แล้ว การจองย้ายไปรวมกับคนนั้น
        if (saved.id !== c.id) router.replace(`/customers/${saved.id}`);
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

interface Answer {
  /** ว่างคือยังไม่ได้เลือก ระบบไม่เลือกให้ */
  who: 'same' | 'different' | '';
  name: string;
  note: string;
}

/** รายชื่อเดิมที่การจองของลูกค้าคนนี้เคยอยู่ และตอนนี้มีการจองอื่นใช้อยู่ */
function OldCustomerChoice({
  old,
  answer,
  onChange,
}: {
  old: OldCustomer;
  answer: Answer;
  onChange: (a: Answer) => void;
}) {
  return (
    <section
      aria-label={`รายชื่อเดิม ${old.name}`}
      className="flex flex-col gap-stack-md rounded-container-lg border border-border-default p-inset-md"
    >
      <Facts
        rows={[
          ['ชื่อเดิม', old.name],
          ['เบอร์', phoneText(old.phone)],
          !!old.note && ['โน้ต', old.note],
          [
            'การจองที่อยู่ในรายชื่อนี้',
            <ul key="bookings">
              {old.bookings.map((b) => (
                <li key={b.id}>
                  {b.guestName} เข้าพัก {shortDate(b.checkIn)}
                </li>
              ))}
            </ul>,
          ],
        ]}
      />
      <Choices
        label="การจองพวกนี้เป็นของใคร"
        options={[
          ['same', 'คนเดียวกัน ลบด้วย'],
          ['different', 'คนละคน เก็บไว้'],
        ]}
        value={answer.who}
        onChange={(who) => onChange({ ...answer, who })}
      />
      {answer.who === 'same' && old.blocked.length > 0 && (
        <Alert tone="warning" title="ยังลบไม่ได้ จัดการรายการนี้ให้จบก่อน">
          {old.blocked.join(', ')}
        </Alert>
      )}
      {answer.who === 'different' && (
        <>
          <Field label="ชื่อของคนที่ใช้เบอร์นี้ตอนนี้" hint="ใช้แทนชื่อเดิม">
            <Input
              value={answer.name}
              maxLength={100}
              onChange={(e) => onChange({ ...answer, name: e.target.value })}
            />
          </Field>
          <Field label="โน้ตของคนนี้" hint="โน้ตเดิมที่ไม่ได้อยู่ในช่องนี้จะถูกลบ" markOptional>
            <Textarea
              rows={2}
              maxLength={1000}
              value={answer.note}
              onChange={(e) => onChange({ ...answer, note: e.target.value })}
            />
          </Field>
        </>
      )}
    </section>
  );
}

/** ลบแล้วกู้ไม่ได้ จึงให้พิมพ์เบอร์ที่ลูกค้าบอกมาเทียบก่อน กันลบผิดคน */
function EraseDialog({ customer: c, onClose }: { customer: CustomerDetail; onClose: () => void }) {
  const router = useRouter();
  const erase = useEraseCustomer(c.id);
  const [typed, setTyped] = useState('');
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const same = Object.keys(answers)
    .map(Number)
    .filter((id) => answers[id]?.who === 'same');
  const old = useOldCustomers(c.id, same);
  const answerOf = (o: OldCustomer): Answer => answers[o.id] ?? { who: '', ...o.suggested };
  const list = old.data ?? [];
  const decided =
    old.isSuccess &&
    !old.isPlaceholderData &&
    list.every((o) => {
      const { who, name } = answerOf(o);
      return who === 'same' ? o.blocked.length === 0 : who === 'different' && name.trim() !== '';
    });
  const phone = phoneSchema.safeParse(typed).data;
  function submit() {
    if (!phone) return;
    const others = list.map((o) => {
      const { who, name, note } = answerOf(o);
      return who === 'same'
        ? { id: o.id, same: true as const }
        : { id: o.id, same: false as const, name, note };
    });
    erase.mutate(
      { phone, others },
      {
        onSuccess: (result) => {
          doneErasing('ลบข้อมูลลูกค้าแล้ว', result);
          router.replace('/customers');
        },
      },
    );
  }
  return (
    <FormDialog
      title={`ลบข้อมูลของ ${c.name}`}
      submit="ลบถาวร"
      size="md"
      danger
      onSubmit={submit}
      onClose={onClose}
      dirty={typed !== '' || Object.keys(answers).length > 0}
      blocked={phone !== c.phone || !decided}
      busy={erase.isPending}
      error={erase.error && messageOf(erase.error)}
      errorTitle="ยังไม่ได้ลบ"
    >
      <Alert tone="danger" title="ลบแล้วเอากลับมาไม่ได้">
        ชื่อ เบอร์ โน้ต รูปสลิป และเลขอ้างอิงการโอนจะหายจากทั้ง {c.bookings.length} การจอง
        ลิงก์การจองของลูกค้าจะเปิดไม่ได้ เหลือแค่วันที่ ที่พัก และยอดเงินไว้คิดรายรับ ถ้ายังไม่ได้เช็กของหลังลูกค้าออก
        ให้เช็กก่อนลบ
      </Alert>
      {old.isPending || old.isLoadingError ? (
        <Waiting error={old.error} retry={() => void old.refetch()} lines={2} />
      ) : (
        list.length > 0 && (
          <>
            <Alert tone="warning" title="เบอร์เดิมของลูกค้าคนนี้มีการจองอื่นอยู่">
              การจองของ {c.name} เคยอยู่ในรายชื่อข้างล่างก่อนเปลี่ยนเบอร์ ชื่อและโน้ตเดิมจึงอาจยังค้างอยู่
              บอกว่าเป็นคนเดียวกันไหม ถ้าไม่แน่ใจ โทรถามก่อนลบ
            </Alert>
            {list.map((o) => (
              <OldCustomerChoice
                key={o.id}
                old={o}
                answer={answerOf(o)}
                onChange={(a) => {
                  erase.reset();
                  setAnswers((all) => ({ ...all, [o.id]: a }));
                }}
              />
            ))}
          </>
        )
      )}
      <Muted>
        โน้ตที่ไม่ได้อยู่กับการจอง เช่น รายจ่ายหรือเหตุผลปิดวัน ระบบลบให้เฉพาะเบอร์และชื่อที่มีนามสกุล ที่ต้องตรวจเองคือชื่อเล่น
        ชื่อที่พิมพ์ติดกับคำอื่น และชื่อหรือเบอร์ที่ตอนนี้มีลูกค้าอีกคนใช้อยู่ ค้นและล้างทีละรายการได้ที่{' '}
        <TextLink href="/history/clear">ล้างข้อความในบันทึก</TextLink> ส่วนข้อความใน LINE
        และไฟล์สำรองเก่ายังมีข้อมูลนี้อยู่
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
    // ลบแล้วกู้ไม่ได้ พับไว้ไม่ให้กดโดนง่าย
    <Disclosure summary="ลบข้อมูลตามที่ลูกค้าขอ">
      {/* Disclosure ไม่เว้นระยะระหว่างลูกให้ ไม่ครอบแล้วปุ่มติดกับข้อความ */}
      <div className="flex flex-col gap-stack-md">
        {blocked.length > 0 ? (
          <Alert tone="info" variant="outline" title="ยังลบไม่ได้ จัดการรายการนี้ให้จบก่อน">
            <ul>
              {blocked.map((b) => (
                <li key={b.id}>
                  <TextLink href={`/bookings/${b.id}`}>{b.id}</TextLink> เข้าพัก{' '}
                  {shortDate(b.checkIn)} {b.reason}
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
      </div>
    </Disclosure>
  );
}

const Total = ({ label, value }: { label: string; value: string }) => (
  <div className="flex min-w-0 flex-col items-center rounded-control-md bg-background-subtle p-inset-sm">
    <span className="text-caption text-text-secondary">{label}</span>
    <b className="text-label-lg tabular-nums">{value}</b>
  </div>
);

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const customer = useCustomer(id);
  const [editing, setEditing] = useState(false);
  const c = customer.data;
  return (
    <Page>
      <Header
        back={{ href: '/customers', label: 'ลูกค้า' }}
        title={c?.name ?? 'ลูกค้า'}
        description={
          c &&
          (c.phone ? (
            <a
              href={`tel:${c.phone}`}
              className="wds-focus-ring rounded-control-sm text-text-link underline underline-offset-2"
            >
              โทร {phoneText(c.phone)}
            </a>
          ) : (
            'ยังไม่รู้เบอร์ กดแก้ข้อมูลเพื่อใส่เบอร์'
          ))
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
          <Panel icon={<BedDoubleIcon />} flush title="การจองทั้งหมด">
            {c.bookings.length > 0 ? (
              <BookingList bookings={c.bookings} now={now} />
            ) : (
              <div className="p-inset-lg">
                <EmptyState size="sm" title="ยังไม่มีการจอง" />
              </div>
            )}
          </Panel>
          <Column>
            <Panel icon={<HistoryIcon />} title="ประวัติ">
              <div className="flex gap-inline-sm [&>*]:flex-1">
                <Total label="มาแล้ว" value={`${c.visits} ครั้ง`} />
                <Total label="จ่ายแล้วรวม" value={baht(c.spent)} />
              </div>
              <Facts
                rows={[
                  ['มาล่าสุด', c.lastVisit ? longDate(c.lastVisit) : 'ยังไม่เคยมา'],
                  ['ไม่มา', `${c.noShows} ครั้ง`],
                  ['ยกเลิกเอง', `${c.cancels} ครั้ง`],
                  ['รู้จักเราจาก', c.heardFrom ? HEARD_LABEL[c.heardFrom] : 'ไม่ทราบ'],
                  !!c.note && ['โน้ต', c.note],
                ]}
              />
            </Panel>
            <Erase customer={c} />
          </Column>
        </Split>
      )}
      {editing && c && <EditDialog customer={c} onClose={() => setEditing(false)} />}
    </Page>
  );
}
