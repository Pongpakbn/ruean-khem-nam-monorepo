import { daysBetween } from '@rkn/shared';

const format = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('th-TH', { ...o, timeZone: 'UTC' });
  return (date: string) => f.format(new Date(`${date}T00:00:00Z`));
};
export const monthName = format({ month: 'long', year: 'numeric' });
export const longDate = format({ weekday: 'long', day: 'numeric', month: 'long' });

export const nightsText = (checkIn: string, checkOut: string) =>
  `${daysBetween(checkIn, checkOut)} คืน`;
