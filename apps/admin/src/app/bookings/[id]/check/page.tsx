'use client';

import { ClockIcon, ListIcon, UserIcon } from '@pongpakbn/icons';
import { Button, EmptyState, Field, Input, SegmentedControl } from '@pongpakbn/ui';
import type { CheckInput, Item } from '@rkn/shared';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { Header } from '../../../_components/Header';
import { SlidingPill } from '../../../_components/Motion';
import {
  ActionBar,
  CountField,
  done,
  Muted,
  Page,
  Panel,
  Problem,
  ruled,
  TextLink,
  Waiting,
} from '../../../_components/ui';
import { useBooking, useCheckStay, useItems } from '../../../_lib/api';
import { shortDate } from '../../../_lib/format';

type Issue = CheckInput['issues'][number];

/** จัดของตามที่เก็บ เดินเช็กทีละจุดได้ */
function zonesOf(items: Item[]): [string, Item[]][] {
  const zones = new Map<string, Item[]>();
  for (const item of items) {
    const zone = item.location || 'ไม่ได้ระบุที่';
    zones.set(zone, [...(zones.get(zone) ?? []), item]);
  }
  return [...zones];
}

export default function CheckPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const booking = useBooking(id);
  const items = useItems();
  const save = useCheckStay(id);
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
    <Page>
      <Header
        back={{ href: `/bookings/${id}`, label: 'การจอง' }}
        title="เช็กของหลังลูกค้าออก"
        description={b && `${b.guestName} ${shortDate(b.checkIn)} ถึง ${shortDate(b.checkOut)}`}
      />
      {!b || !list ? (
        <Waiting
          error={booking.error ?? items.error}
          retry={() => {
            void booking.refetch();
            void items.refetch();
          }}
        />
      ) : b.check ? (
        <EmptyState variant="cleared" title="เช็กของการจองนี้ไปแล้ว" description="ดูผลได้ในหน้าการจอง" />
      ) : b.erased ? (
        <EmptyState
          icon={<UserIcon />}
          title="ลบข้อมูลลูกค้าแล้ว เช็กของไม่ได้"
          description="ถ้ามีของหายหรือเสีย แก้ในหน้าทรัพย์สินแทน"
        />
      ) : b.status !== 'checked_out' ? (
        <EmptyState icon={<ClockIcon />} title="เช็กของได้หลังกดว่าลูกค้าออกแล้ว" />
      ) : list.length === 0 ? (
        <EmptyState
          title="ยังไม่มีของในรายการเช็ก"
          primaryAction={<TextLink href="/assets">เพิ่มในทรัพย์สิน</TextLink>}
        />
      ) : (
        <>
          <Muted>กดเฉพาะชิ้นที่หายหรือเสีย</Muted>
          {zonesOf(list).map(([zone, inZone]) => (
            <Panel key={zone} flush icon={<ListIcon />} title={zone}>
              <ul className={ruled}>
                {inZone.map((i) => {
                  const issue = issues[i.id];
                  return (
                    <li key={i.id} className="flex flex-col gap-stack-md px-inset-lg py-inset-md">
                      <div className="flex flex-wrap items-center justify-between gap-inline-md">
                        <span>
                          <b className="text-label-lg">{i.name}</b>
                          <Muted>มี {i.quantity}</Muted>
                        </span>
                        {i.quantity > 0 ? (
                          <SlidingPill>
                            <SegmentedControl
                              aria-label={i.name}
                              value={issue?.problem ?? 'ok'}
                              onValueChange={(v) => set(i.id, v === 'ok' ? null : { problem: v })}
                              options={[
                                { value: 'ok', label: 'ครบ' },
                                { value: 'missing', label: 'หาย' },
                                { value: 'broken', label: 'เสีย' },
                              ]}
                            />
                          </SlidingPill>
                        ) : (
                          <Muted>ไม่มีของ</Muted>
                        )}
                      </div>
                      {issue && (
                        <>
                          <CountField
                            label={issue.problem === 'missing' ? 'หายกี่ชิ้น' : 'เสียกี่ชิ้น'}
                            value={issue.quantity}
                            min={1}
                            max={i.quantity}
                            onChange={(quantity) => set(i.id, { quantity })}
                          />
                          <Field label="โน้ต" markOptional>
                            <Input
                              value={issue.note}
                              maxLength={200}
                              onChange={(e) => set(i.id, { note: e.target.value })}
                            />
                          </Field>
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ))}
          <Problem>{save.error?.message}</Problem>
          <ActionBar
            title={found.length === 0 ? 'ของครบทุกรายการ' : `พบปัญหา ${found.length} อย่าง`}
            hint="ของหายหักจำนวนให้ ของเสียเปิดงานซ่อมให้"
          >
            <Button asChild variant="secondary">
              <Link href={`/bookings/${id}`}>ไว้ทีหลัง</Link>
            </Button>
            <Button
              loading={save.isPending}
              onClick={() =>
                save.mutate(
                  { issues: found },
                  {
                    onSuccess: () => {
                      done('บันทึกการเช็กของแล้ว');
                      router.replace(`/bookings/${id}`);
                    },
                  },
                )
              }
            >
              {found.length === 0 ? 'ของครบ' : 'บันทึก'}
            </Button>
          </ActionBar>
        </>
      )}
    </Page>
  );
}
