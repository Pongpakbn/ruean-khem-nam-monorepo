'use client';

import { MinusIcon, PlusIcon } from '@pongpakbn/icons';
import {
  Alert,
  AmountInput,
  Badge,
  Button,
  type ButtonProps,
  ConfirmDialog,
  cn,
  ErrorState,
  Field,
  FileDropzone,
  IconButton,
  type LinkComponent,
  Modal,
  ModalCancel,
  ModalContent,
  ModalFooter,
  ModalForm,
  ModalHeader,
  ModalTitle,
  Radio,
  RadioGroup,
  Skeleton,
  toast,
} from '@pongpakbn/ui';
import { type BookingSource, type BookingStatus, STATUS_LABEL } from '@rkn/shared';
import Link from 'next/link';
import { type MouseEvent, type ReactNode, useId, useState } from 'react';
import { fileUrl, messageOf } from '../_lib/api';
import { phoneText } from '../_lib/format';
import { BADGE_OF, toneOf } from '../_lib/statusLook';

/** ลิงก์ของ Next.js รับ href ได้กว้างกว่าที่ design system กำหนดไว้ */
export const RouterLink = Link as unknown as LinkComponent;

let last: ReturnType<typeof toast> | undefined;
/** ทำสำเร็จ มีทีละอันและหายเร็ว บนมือถือจะได้ไม่บังปุ่มนาน */
export const done = (title: string) => {
  last?.dismiss();
  last = toast({ tone: 'success', title, duration: 3000 });
};
export const failed = (error: unknown) =>
  toast({ tone: 'danger', title: 'ทำไม่สำเร็จ', description: messageOf(error) });

/** บันทึกได้แต่มีเรื่องที่ต้องอ่าน จึงไม่ใช้แบบที่หายเร็ว */
export const doneWith = ({ title, description }: { title: string; description?: string }) =>
  description ? toast({ tone: 'warning', title, description }) : done(title);

/** ลบแล้วแต่จดรายการไม่ได้ ต้องบอกทันที เพราะกู้ไฟล์สำรองเก่าแล้วข้อมูลจะกลับมา */
export const doneErasing = (title: string, { listed }: { listed: boolean }) =>
  listed
    ? done(title)
    : toast({
        tone: 'warning',
        title: `${title} แต่จดรายการลบไม่ได้`,
        description: 'ถ้ากู้ไฟล์สำรองตอนนี้ ข้อมูลนี้อาจกลับมา ดูวิธีแก้ที่แดชบอร์ด',
      });

/** คัดลอกข้อความไปวางในแชตของลูกค้า */
export async function copyForGuest(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    done('คัดลอกแล้ว วางในแชตของลูกค้าได้เลย');
  } catch {
    failed(new Error('คัดลอกไม่ได้ ลองเปิดในเบราว์เซอร์อื่น'));
  }
}

/** กรอบเดียวกันทุกหน้า กว้างเต็มจอ แต่ละส่วนห่างกันมากกว่าการ์ดในส่วนเดียวกัน จึงเห็นว่าอะไรเป็นเรื่องเดียวกัน */
export const Page = ({ children }: { children: ReactNode }) => (
  <main className="flex w-full flex-col gap-stack-lg p-inset-md md:p-inset-lg">{children}</main>
);

/** เนื้อหาหลักซ้าย เรื่องรองขวา มือถือเรียงลงมา */
export const Split = ({ children }: { children: ReactNode }) => (
  <div className="grid items-start gap-inline-lg lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
    {children}
  </div>
);

export const Column = ({ children }: { children: ReactNode }) => (
  <div className="flex min-w-0 flex-col gap-inline-lg">{children}</div>
);

export const TextLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link
    href={href}
    className="wds-focus-ring rounded-control-sm text-text-link underline underline-offset-2"
  >
    {children}
  </Link>
);

/** ลบข้อมูลลูกค้าแล้วไม่มีเบอร์ให้โทร */
export const PhoneLink = ({ phone }: { phone: string }) =>
  phone && (
    <a
      href={`tel:${phone}`}
      className="wds-focus-ring whitespace-nowrap rounded-control-sm text-text-link underline underline-offset-2"
    >
      โทร {phoneText(phone)}
    </a>
  );

export const Muted = ({ children }: { children: ReactNode }) => (
  <p className="text-body-sm text-text-secondary">{children}</p>
);

/** ช่องตารางที่มีเรื่องหลักกับรายละเอียดข้างใต้ มือถือตารางเป็นรายการที่ค่าชิดขวา จึงต้องชิดขวาทั้งสองบรรทัด */
export const Stacked = ({ children }: { children: ReactNode }) => (
  <span className="flex flex-col items-end text-end sm:items-start sm:text-start">{children}</span>
);

export const StatusBadge = ({ status }: { status: BookingStatus }) => (
  <Badge {...BADGE_OF[toneOf(status)]}>{STATUS_LABEL[status]}</Badge>
);

/** ลูกค้าจองเอง ที่บ้านยังไม่เคยคุยด้วย */
export const WebBadge = ({ source }: { source: BookingSource }) =>
  source === 'web' && <Badge tone="info">จากเว็บ</Badge>;

/** รายการมีเส้นคั่นระหว่างแถว เส้นจางใช้เฉพาะใต้หัวกล่อง */
export const ruled = 'flex flex-col divide-y divide-border-subtle';

/** กดแล้วเปิดในหน้าเดิม แต่ยังเป็นลิงก์ กด Cmd หรือ Ctrl ค้างไว้จึงเปิดแท็บใหม่ได้ */
export const openHere = (onOpen?: () => void) => (e: MouseEvent) => {
  if (!onOpen || e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  onOpen();
};

/** พื้น กรอบ และเงาของกล่องทุกใบในหลังบ้าน */
export const CARD =
  'rounded-container-lg border border-border-subtle bg-surface-card shadow-raised';

/** แถวการ์ดตัวเลข ใส่ให้ StatGrid ให้มุมและเงาเท่ากับกล่องอื่น บรรทัดใต้ตัวเลขเริ่มระดับเดียวกันทุกใบ */
export const STAT_GRID =
  'gap-inline-lg [&>*]:justify-start [&>*]:rounded-container-lg [&>*]:shadow-raised sm:[&>*]:p-inset-lg';

/**
 * กล่องของหนึ่งเรื่อง หัวคั่นด้วยเส้นจาง
 * flush: เนื้อหาเป็นแถวเต็มความกว้าง แต่ละแถวเว้นขอบเอง ไม่ใส่คือเนื้อหามีขอบให้
 */
export function Panel({
  title,
  hint,
  icon,
  action,
  flush = false,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  action?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  // จอแคบ ฟอร์มกับปฏิทินต้องการความกว้างมากกว่าขอบ
  const side = flush ? 'px-inset-lg' : 'px-inset-md sm:px-inset-lg';
  return (
    <section aria-labelledby={id} className={cn(CARD, flush && 'overflow-hidden')}>
      <header
        className={cn(
          'flex flex-wrap items-center gap-x-inline-sm gap-y-stack-xs fade-line bg-bottom py-inset-md',
          side,
        )}
      >
        <span aria-hidden="true" className="flex text-text-secondary [&_svg]:size-icon-md">
          {icon}
        </span>
        <h2 id={id} className="text-label-lg">
          {title}
        </h2>
        {hint && <p className="text-caption text-text-secondary">{hint}</p>}
        {action && <div className="ms-auto">{action}</div>}
      </header>
      {flush ? (
        children
      ) : (
        <div className={cn('flex flex-col gap-stack-md py-inset-lg', side)}>{children}</div>
      )}
    </section>
  );
}

/** ตัวอักษรแรกของชื่อ ข้ามคำว่าคุณและสระนำหน้า */
export const initialOf = (name: string) =>
  name.replace(/^คุณ\s*/, '').match(/[ก-ฮA-Za-z]/)?.[0] ?? '?';

/** วงกลมหน้าแถว ให้ไล่สายตาหาชื่อได้เร็ว */
export const Avatar = ({ children }: { children: ReactNode }) => (
  <span
    aria-hidden="true"
    className="flex size-control-md shrink-0 items-center justify-center rounded-pill bg-action-primary-subtle text-label-lg text-action-primary-subtle-foreground [&_svg]:size-icon-md"
  >
    {children}
  </span>
);

/** หนึ่งเรื่องหนึ่งแถวใน Panel ชื่อกดเปิดดู ปุ่มอยู่ขวาให้ทำต่อได้เลย */
export const TaskRow = ({
  leading,
  href,
  onOpen,
  title,
  badge,
  children,
  actions,
}: {
  leading: ReactNode;
  href: string;
  onOpen?: () => void;
  title: string;
  badge?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) => (
  <li className="flex items-center gap-inline-md px-inset-lg py-inset-md">
    {leading}
    <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-center gap-x-inline-sm gap-y-stack-xs">
        <Link
          href={href}
          onClick={openHere(onOpen)}
          className="wds-focus-ring rounded-control-sm text-label-lg hover:underline"
        >
          {title}
        </Link>
        {badge}
      </p>
      <div className="text-body-sm text-text-secondary">{children}</div>
    </div>
    {actions && <div className="flex shrink-0 items-center gap-inline-xs">{actions}</div>}
  </li>
);

/** หัวข้อซ้าย ค่าขวา */
export const Facts = ({ rows }: { rows: (readonly [string, ReactNode] | false)[] }) => (
  <dl className={ruled}>
    {rows
      .filter((r) => r !== false)
      .map(([k, v]) => (
        <div
          key={k}
          className="flex items-baseline justify-between gap-inline-lg py-inset-sm first:pt-0 last:pb-0"
        >
          <dt className="shrink-0 text-body-sm text-text-secondary">{k}</dt>
          <dd className="min-w-0 whitespace-pre-line break-words text-end text-body-md tabular-nums">
            {v}
          </dd>
        </div>
      ))}
  </dl>
);

/** ระหว่างโหลดหรือโหลดไม่ได้ */
export function Waiting({
  error,
  retry,
  lines = 5,
}: {
  error: Error | null;
  retry: () => void;
  lines?: number;
}) {
  if (!error) return <Skeleton lines={lines} />;
  return <ErrorState size="sm" live title="โหลดไม่ได้" description={error.message} onRetry={retry} />;
}

export const Problem = ({
  children,
  title = 'ยังไม่ได้บันทึก',
}: {
  children: ReactNode;
  title?: string;
}) =>
  children ? (
    <Alert tone="danger" role="alert" title={title}>
      {children}
    </Alert>
  ) : null;

/** ฟอร์มในหน้าต่าง เปิดอยู่ตราบที่ถูกวาด ปิดตอนที่กรอกค้างไว้จะถามก่อน */
export function FormDialog({
  title,
  submit,
  onSubmit,
  onClose,
  children,
  error,
  errorTitle,
  start,
  size = 'sm',
  danger = false,
  dirty = false,
  busy = false,
  blocked = false,
}: {
  title: string;
  /** ข้อความบนปุ่มบันทึก */
  submit: string;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
  error?: ReactNode;
  errorTitle?: string;
  /** ปุ่มฝั่งซ้ายของแถวล่าง เช่น ลบ */
  start?: ReactNode;
  size?: 'sm' | 'md';
  danger?: boolean;
  dirty?: boolean;
  busy?: boolean;
  blocked?: boolean;
}) {
  return (
    <Modal open onOpenChange={(open) => !open && onClose()}>
      <ModalContent size={size} aria-describedby={undefined} dirty={dirty}>
        <ModalHeader>
          <ModalTitle>{title}</ModalTitle>
        </ModalHeader>
        <ModalForm
          noValidate
          disabled={busy}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
          footer={
            <ModalFooter>
              {start && <div className="me-auto">{start}</div>}
              <ModalCancel>ปิด</ModalCancel>
              <Button
                type="submit"
                variant={danger ? 'danger' : 'primary'}
                disabled={blocked}
                loading={busy}
              >
                {submit}
              </Button>
            </ModalFooter>
          }
        >
          {children}
          <Problem title={errorTitle}>{error}</Problem>
        </ModalForm>
      </ModalContent>
    </Modal>
  );
}

/** ปุ่มที่ย้อนไม่ได้ ถามก่อนทำ */
export function ConfirmButton({
  title,
  description,
  confirm,
  onConfirm,
  ...button
}: Omit<ButtonProps, 'title' | 'onClick'> & {
  title: string;
  description: string;
  confirm: string;
  onConfirm: () => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string>();
  return (
    <>
      <Button variant="ghost" size="sm" {...button} onClick={() => setOpen(true)} />
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        tone="danger"
        title={title}
        description={description}
        confirmLabel={confirm}
        errorMessage={problem}
        onConfirm={async () => {
          try {
            await onConfirm();
          } catch (e) {
            setProblem(messageOf(e));
            throw e;
          }
        }}
      />
    </>
  );
}

/** เลือกหนึ่งอย่างในฟอร์ม เห็นทุกตัวเลือก */
export const Choices = <T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T | '';
  onChange: (v: T) => void;
}) => (
  <RadioGroup
    legend={label}
    variant="card"
    orientation="horizontal"
    value={value}
    onValueChange={(v) => onChange(v as T)}
  >
    {options.map(([v, text]) => (
      <Radio key={v} value={v} label={text} />
    ))}
  </RadioGroup>
);

/** จำนวนเต็มบาท */
export const AmountField = ({
  label,
  hint,
  optional,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  optional?: boolean;
  value: string;
  onChange: (v: string) => void;
}) => (
  <Field label={label} hint={hint} markOptional={optional}>
    <AmountInput decimalScale={0} value={value} onValueChange={(v) => onChange(v.value)} />
  </Field>
);

/** ปุ่มลดและเพิ่มทีละหนึ่ง */
export const Count = ({
  value,
  less,
  more,
  min = 0,
  max = Number.POSITIVE_INFINITY,
  busy = false,
  onChange,
}: {
  value: number;
  /** ชื่อปุ่มสำหรับโปรแกรมอ่านจอ */
  less: string;
  more: string;
  min?: number;
  max?: number;
  busy?: boolean;
  onChange: (n: number) => void;
}) => (
  <span className="inline-flex items-center gap-inline-xs">
    <IconButton
      variant="secondary"
      size="sm"
      tooltip={false}
      label={less}
      icon={<MinusIcon />}
      disabled={busy || value <= min}
      onClick={() => onChange(value - 1)}
    />
    <output aria-live="polite" className="w-control-sm text-center text-label-lg tabular-nums">
      {value}
    </output>
    <IconButton
      variant="secondary"
      size="sm"
      tooltip={false}
      label={more}
      icon={<PlusIcon />}
      disabled={busy || value >= max}
      onClick={() => onChange(value + 1)}
    />
  </span>
);

export const CountField = ({
  label,
  hint,
  ...count
}: {
  label: string;
  hint?: string;
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
}) => (
  <fieldset className="flex items-center justify-between gap-inline-md">
    <legend className="sr-only">{label}</legend>
    <span aria-hidden="true" className="flex flex-col">
      <span className="text-label-md">{label}</span>
      {hint && <span className="text-caption text-text-secondary">{hint}</span>}
    </span>
    <Count less={`ลด${label}`} more={`เพิ่ม${label}`} {...count} />
  </fieldset>
);

/** รูปเล็ก กดแล้วดูเต็ม */
export function Photo({ id, alt }: { id: string; alt: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="wds-focus-ring block w-full overflow-hidden rounded-container-sm border border-border-default"
      >
        <img
          src={fileUrl(id)}
          alt={alt}
          loading="lazy"
          className="aspect-[4/3] w-full object-cover"
        />
      </button>
      <Modal open={open} onOpenChange={setOpen}>
        <ModalContent size="lg" aria-describedby={undefined}>
          <ModalHeader>
            <ModalTitle>{alt}</ModalTitle>
          </ModalHeader>
          <div className="min-h-0 overflow-y-auto">
            <img src={fileUrl(id)} alt={alt} className="w-full rounded-container-sm" />
          </div>
        </ModalContent>
      </Modal>
    </>
  );
}

/** ลากรูปมาวาง เลือกจากเครื่อง หรือถ่ายใหม่ */
export const PhotoField = ({
  label,
  hint,
  optional = false,
  photo,
  busy,
  onPick,
}: {
  label: string;
  hint?: string;
  /** อยู่ในฟอร์มที่บันทึกได้โดยไม่ใส่รูป */
  optional?: boolean;
  /** รูปที่มีอยู่แล้ว */
  photo?: { id: string; alt: string } | null;
  busy: boolean;
  onPick: (file: File) => void;
}) => (
  <Field label={label} hint={hint} markOptional={optional} disabled={busy}>
    <div className={cn('grid gap-inline-sm', photo && 'grid-cols-2')}>
      {photo && <Photo id={photo.id} alt={photo.alt} />}
      <FileDropzone
        accept="image/*"
        file={null}
        hint={busy ? 'กำลังส่งรูป' : photo ? 'ใส่รูปใหม่แทนรูปเดิม' : undefined}
        onFileChange={(file) => file && onPick(file)}
      />
    </div>
  </Field>
);

/** แถบสรุปกับปุ่มหลัก ติดขอบล่างจอตลอด */
export const ActionBar = ({
  title,
  hint,
  children,
}: {
  title: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
}) => (
  <div className="sticky z-sticky flex flex-wrap items-center justify-between gap-inline-md rounded-container-lg border border-border-default bg-surface-raised p-inset-md shadow-overlay max-md:bottom-above-nav md:bottom-inset-md">
    <p aria-live="polite" className="flex min-w-0 flex-col">
      <b className="text-label-lg tabular-nums">{title}</b>
      {hint && <span className="text-body-sm text-text-secondary">{hint}</span>}
    </p>
    <div className="flex items-center gap-inline-sm">{children}</div>
  </div>
);

/** ใส่ที่ตาราง คู่กับ RowLink ให้กดตรงไหนของแถวก็เปิดได้ */
export const rowsPressable = '[&_tbody_tr]:relative [&_li]:relative';

const stretched =
  "wds-focus-ring rounded-control-sm text-start after:absolute after:inset-0 after:content-['']";

export const RowLink = ({
  href,
  onClick,
  note,
  children,
}: {
  href?: string;
  onClick?: () => void;
  note?: ReactNode;
  children: ReactNode;
}) => (
  <span className="flex flex-col items-start">
    {href ? (
      <Link href={href} className={stretched}>
        {children}
      </Link>
    ) : onClick ? (
      <button type="button" onClick={onClick} className={stretched}>
        {children}
      </button>
    ) : (
      children
    )}
    {note && <span className="whitespace-nowrap text-caption text-text-secondary">{note}</span>}
  </span>
);
