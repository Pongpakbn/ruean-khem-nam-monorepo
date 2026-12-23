'use client';

import type { CheckInput } from '@rkn/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Choices, ErrorText, Stepper, useToast, Waiting } from '../../../_components/ui';
import { useBooking, useCheckStay, useItems } from '../../../_lib/api';
import { shortDate } from '../../../_lib/format';

type Issue = CheckInput['issues'][number];

export default function CheckPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const items = useItems();
  const save = useCheckStay(id);
  const toast = useToast();
  const [issues, setIssues] = useState<Record<number, Issue>>({});
  const b = booking.data;
  const list = items.data?.filter((i) => i.inCheck);
  const found = Object.values(issues);
  const set = (itemId: number, o: Partial<Issue> | null) =>
    setIssues((all) => {
      const { [itemId]: old, ...rest } = all;
      return o === null
        ? rest
        : {
            ...rest,
            [itemId]: { itemId, problem: 'missing', quantity: 1, note: '', ...old, ...o },
          };
    });

  return (
    <main className="narrow has-bar">
      <Link className="back" href={`/admin/bookings/${id}`}>
        ‹ การจอง
      </Link>
      <h1>เช็กของหลังลูกค้าออก</h1>
      {!b || !list ? (
        <Waiting
          error={booking.error ?? items.error}
          retry={() => {
            void booking.refetch();
            void items.refetch();
          }}
        />
      ) : b.check ? (
        <p>เช็กของการจองนี้ไปแล้ว ดูผลได้ในหน้าการจอง</p>
      ) : b.status !== 'checked_out' ? (
        <p>เช็กของได้หลังกดว่าลูกค้าออกแล้ว</p>
      ) : list.length === 0 ? (
        <p>
          ยังไม่มีของในรายการเช็ก <Link href="/admin/assets">เพิ่มในทรัพย์สิน</Link>
        </p>
      ) : (
        <>
          <p className="muted">
            {b.guestName} {shortDate(b.checkIn)} ถึง {shortDate(b.checkOut)} แตะเฉพาะชิ้นที่หายหรือเสีย
          </p>
          <ul className="list check">
            {list.map((i) => {
              const issue = issues[i.id];
              return (
                <li key={i.id}>
                  <div className="row">
                    <span>
                      <b>{i.name}</b>
                      <small>
                        มี {i.quantity}
                        {i.location && ` ที่${i.location}`}
                      </small>
                    </span>
                    <Choices
                      label={i.name}
                      value={issue?.problem ?? 'ok'}
                      onChange={(v) => set(i.id, v === 'ok' ? null : { problem: v })}
                      options={
                        i.quantity > 0
                          ? [
                              ['ok', 'ครบ'],
                              ['missing', 'หาย'],
                              ['broken', 'เสีย'],
                            ]
                          : [['ok', 'ไม่มีของ']]
                      }
                    />
                  </div>
                  {issue && (
                    <div className="group">
                      <Stepper
                        label={issue.problem === 'missing' ? 'หายกี่ชิ้น' : 'เสียกี่ชิ้น'}
                        value={issue.quantity}
                        min={1}
                        max={i.quantity}
                        onChange={(quantity) => set(i.id, { quantity })}
                      />
                      <label className="field">
                        โน้ต (ไม่ใส่ก็ได้)
                        <input
                          value={issue.note}
                          maxLength={200}
                          onChange={(e) => set(i.id, { note: e.target.value })}
                        />
                      </label>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <ErrorText>{save.error?.message}</ErrorText>
          <div className="actionbar">
            <p>
              <b>{found.length === 0 ? 'ของครบทุกอย่าง' : `มีปัญหา ${found.length} อย่าง`}</b>
              <small>ของหายหักจำนวนให้ ของเสียเปิดงานซ่อมให้</small>
            </p>
            <button
              type="button"
              className="primary"
              disabled={save.isPending}
              onClick={() =>
                save.mutate(
                  { issues: found },
                  {
                    onSuccess: () => {
                      toast('บันทึกการเช็กของแล้ว');
                      router.replace(`/admin/bookings/${id}`);
                    },
                  },
                )
              }
            >
              บันทึก
            </button>
          </div>
        </>
      )}
    </main>
  );
}
