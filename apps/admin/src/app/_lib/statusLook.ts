import type { BookingStatus } from '@rkn/shared';

/** ความหมายของสีสถานะ ใช้ชุดเดียวทั้งป้าย ปฏิทิน และแถบ 7 คืน สีมาจาก design system */
export type StatusTone = 'waiting' | 'booked' | 'staying' | 'done' | 'ended';

export const toneOf = (status: BookingStatus): StatusTone => {
  if (status === 'pending_deposit' || status === 'pending_review') return 'waiting';
  if (status === 'confirmed') return 'booked';
  if (status === 'checked_in') return 'staying';
  return status === 'checked_out' ? 'done' : 'ended';
};

export const BADGE_OF = {
  waiting: { tone: 'warning', emphasis: 'subtle' },
  booked: { tone: 'success', emphasis: 'subtle' },
  staying: { tone: 'success', emphasis: 'solid' },
  done: { tone: 'neutral', emphasis: 'subtle' },
  ended: { tone: 'danger', emphasis: 'subtle' },
} as const satisfies Record<StatusTone, unknown>;

/** พื้น กรอบ และตัวหนังสือของช่องที่ลงสีทั้งช่อง */
export const BLOCK_OF: Record<StatusTone, string> = {
  waiting:
    'border border-feedback-warning-border bg-feedback-warning-background text-feedback-warning-foreground',
  booked:
    'border border-feedback-success-border bg-feedback-success-background text-feedback-success-foreground',
  staying:
    'border border-feedback-success-solid bg-feedback-success-solid text-feedback-success-on-solid',
  done: 'border border-border-default bg-background-subtle text-text-secondary',
  ended:
    'border border-feedback-danger-border bg-feedback-danger-background text-feedback-danger-foreground',
};

/** คืนที่ปิดรับจอง ลายทแยงแยกจากคืนที่มีแขก */
export const CLOSED_BLOCK =
  'closed-stripes border border-dashed border-border-strong text-text-secondary';
