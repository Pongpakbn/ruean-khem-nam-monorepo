'use client';

import {
  type CustomerDetail,
  type CustomerEdit,
  customerEditSchema,
  HEARD_LABEL,
  type HeardFrom,
} from '@rkn/shared';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { BookingRow } from '../../_components/BookingRow';
import { ErrorText, useToast, Waiting } from '../../_components/ui';
import { messageOf, useCustomer, useEditCustomer } from '../../_lib/api';
import { baht, longDate, phoneText, useNow } from '../../_lib/format';

const HEARD = Object.entries(HEARD_LABEL) as [HeardFrom, string][];

function EditForm({ customer: c }: { customer: CustomerDetail }) {
  // เก็บเฉพาะช่องที่กำลังแก้ ช่องอื่นตามค่าล่าสุด
  const [draft, setDraft] = useState<Partial<CustomerEdit>>({});
  const [error, setError] = useState('');
  const save = useEditCustomer(c.id);
  const toast = useToast();
  const now: CustomerEdit = {
    name: c.name,
    phone: c.phone,
    note: c.note,
    heardFrom: c.heardFrom,
    ...draft,
  };
  const up = (o: Partial<CustomerEdit>) => {
    setError('');
    setDraft((d) => ({ ...d, ...o }));
  };
  const changed = (Object.keys(draft) as (keyof CustomerEdit)[]).some((k) => draft[k] !== c[k]);
  function submit(e: FormEvent) {
    e.preventDefault();
    const checked = customerEditSchema.safeParse(now);
    if (!checked.success) return setError(checked.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง');
    save.mutate(checked.data, {
      onSuccess: () => {
        setDraft({});
        toast('บันทึกแล้ว');
      },
      onError: (err) => setError(messageOf(err)),
    });
  }
  return (
    <form className="group" onSubmit={submit} noValidate>
      <h2>ข้อมูลลูกค้า</h2>
      <label className="field">
        ชื่อ
        <input value={now.name} maxLength={100} onChange={(e) => up({ name: e.target.value })} />
      </label>
      <label className="field">
        เบอร์โทร
        <input type="tel" value={now.phone} onChange={(e) => up({ phone: e.target.value })} />
      </label>
      <label className="field">
        โน้ต
        <textarea
          rows={3}
          maxLength={1000}
          placeholder="เช่น ชอบมากับเพื่อนกลุ่มใหญ่ แพ้อาหารทะเล"
          value={now.note}
          onChange={(e) => up({ note: e.target.value })}
        />
      </label>
      <fieldset className="field">
        <legend>รู้จักเราจาก</legend>
        <div className="chips">
          {HEARD.map(([k, text]) => (
            <button
              key={k}
              type="button"
              aria-pressed={now.heardFrom === k}
              onClick={() => up({ heardFrom: now.heardFrom === k ? null : k })}
            >
              {text}
            </button>
          ))}
        </div>
      </fieldset>
      <ErrorText>{error}</ErrorText>
      {changed && (
        <button type="submit" className="primary" disabled={save.isPending}>
          บันทึก
        </button>
      )}
    </form>
  );
}

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const now = useNow();
  const customer = useCustomer(id);
  const c = customer.data;
  return (
    <main className="narrow detail">
      <Link className="back" href="/admin/customers">
        ‹ ลูกค้า
      </Link>
      {!c ? (
        <Waiting error={customer.error} retry={() => void customer.refetch()} />
      ) : (
        <article className="panel">
          <header>
            <h1>{c.name}</h1>
            <p className="contact">
              <a className="button" href={`tel:${c.phone}`}>
                โทร {phoneText(c.phone)}
              </a>
            </p>
          </header>
          <div className="info">
            <dl className="facts">
              <dt>มาแล้ว</dt>
              <dd>{c.visits} ครั้ง</dd>
              <dt>มาล่าสุด</dt>
              <dd>{c.lastVisit ? longDate(c.lastVisit) : 'ยังไม่เคยมา'}</dd>
              <dt>ไม่มา</dt>
              <dd>{c.noShows} ครั้ง</dd>
              <dt>ยกเลิกเอง</dt>
              <dd>{c.cancels} ครั้ง</dd>
              <dt>จ่ายแล้วรวม</dt>
              <dd>
                <strong>{baht(c.spent)}</strong>
              </dd>
            </dl>
            <section>
              <h2>การจองทั้งหมด</h2>
              <ul className="list">
                {c.bookings.map((b) => (
                  <BookingRow key={b.id} b={b} now={now} />
                ))}
              </ul>
            </section>
          </div>
          <div className="side">
            <EditForm customer={c} />
          </div>
        </article>
      )}
    </main>
  );
}
