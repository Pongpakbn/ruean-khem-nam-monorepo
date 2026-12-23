'use client';

import {
  Alert,
  Button,
  Field,
  Input,
  Modal,
  ModalCancel,
  ModalContent,
  ModalFooter,
  ModalForm,
  ModalHeader,
  ModalTitle,
  Radio,
  RadioGroup,
  SectionCard,
} from '@pongpakbn/ui';
import { type TodayView, WATER_LABEL, WATER_LEVELS, type WaterLevel } from '@rkn/shared';
import { useState } from 'react';
import { useReportWater, useToday } from '../_lib/api';
import { actorName, dateTime } from '../_lib/format';
import { done, Muted, Waiting } from './ui';

type Water = TodayView['water'];

function WaterForm({ water, onDone }: { water: Water; onDone: () => void }) {
  const [level, setLevel] = useState<WaterLevel | undefined>(water?.level);
  const [note, setNote] = useState('');
  const report = useReportWater();
  return (
    <ModalContent size="sm" aria-describedby={undefined} dirty={level !== water?.level || !!note}>
      <ModalHeader>
        <ModalTitle>สภาพน้ำตอนนี้</ModalTitle>
      </ModalHeader>
      <ModalForm
        disabled={report.isPending}
        onSubmit={(e) => {
          e.preventDefault();
          if (!level) return;
          report.mutate(
            { level, note },
            {
              onSuccess: () => {
                done('อัปเดตสภาพน้ำแล้ว');
                onDone();
              },
            },
          );
        }}
        footer={
          <ModalFooter>
            <ModalCancel>ยกเลิก</ModalCancel>
            <Button type="submit" disabled={!level} loading={report.isPending}>
              บันทึก
            </Button>
          </ModalFooter>
        }
      >
        <RadioGroup
          legend="น้ำเป็นยังไง"
          variant="card"
          value={level}
          onValueChange={(v) => setLevel(v as WaterLevel)}
        >
          {WATER_LEVELS.map((l) => (
            <Radio key={l} value={l} label={WATER_LABEL[l]} />
          ))}
        </RadioGroup>
        <Field label="โน้ต" markOptional>
          <Input
            value={note}
            maxLength={200}
            placeholder="เช่น ฝนตกบนเขาเมื่อคืน"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {report.error && (
          <Alert tone="danger" role="alert" title="ยังไม่ได้บันทึก">
            {report.error.message}
          </Alert>
        )}
      </ModalForm>
    </ModalContent>
  );
}

/** อยู่ในข้อความเตือนก่อนมา และจะขึ้นบนเว็บลูกค้า */
export function WaterCard() {
  const today = useToday();
  const [open, setOpen] = useState(false);
  const water = today.data?.water ?? null;
  return (
    <SectionCard
      title="สภาพน้ำ"
      description="ใช้ในข้อความเตือนก่อนเข้าพัก ถ้าอัปเดตไว้ไม่เกิน 1 วัน"
      action={
        today.data && (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            อัปเดต
          </Button>
        )
      }
    >
      {!today.data ? (
        <Waiting error={today.error} retry={() => void today.refetch()} lines={1} />
      ) : water ? (
        <div>
          <p className="text-label-lg">{WATER_LABEL[water.level]}</p>
          {water.note && <p>{water.note}</p>}
          <Muted>
            {dateTime(water.at)} {actorName(water.actor)}
          </Muted>
        </div>
      ) : (
        <Muted>ยังไม่เคยบันทึก</Muted>
      )}
      <Modal open={open} onOpenChange={setOpen}>
        {open && <WaterForm water={water} onDone={() => setOpen(false)} />}
      </Modal>
    </SectionCard>
  );
}
