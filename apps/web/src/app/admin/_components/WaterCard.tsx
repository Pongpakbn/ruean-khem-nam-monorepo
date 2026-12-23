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
  toast,
} from '@pongpakbn/ui';
import { type TodayView, WATER_LABEL, WATER_LEVELS, type WaterLevel } from '@rkn/shared';
import { useState } from 'react';
import { useReportWater } from '../_lib/api';
import { actorName, dateTime } from '../_lib/format';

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
                toast({ tone: 'success', title: 'อัปเดตสภาพน้ำแล้ว' });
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

export function WaterCard({ water }: { water: Water }) {
  const [open, setOpen] = useState(false);
  return (
    <SectionCard
      title="สภาพน้ำ"
      action={
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
          อัปเดต
        </Button>
      }
    >
      {water ? (
        <div>
          <p className="text-heading-md">{WATER_LABEL[water.level]}</p>
          {water.note && <p className="text-body-md">{water.note}</p>}
          <p className="text-body-sm text-text-secondary">
            {dateTime(water.at)} {actorName(water.actor)}
          </p>
        </div>
      ) : (
        <p className="text-body-md text-text-secondary">ยังไม่เคยอัปเดต</p>
      )}
      <Modal open={open} onOpenChange={setOpen}>
        {open && <WaterForm water={water} onDone={() => setOpen(false)} />}
      </Modal>
    </SectionCard>
  );
}
