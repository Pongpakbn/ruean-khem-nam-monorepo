import { addDays, addMonths } from '@rkn/shared';

export const monthStart = (date: string) => `${date.slice(0, 7)}-01`;
export const monthRange = (month: string) => ({
  from: month,
  to: addDays(addMonths(month, 1), -1),
});
export const isMonth = (v: string | null): v is string => !!v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
