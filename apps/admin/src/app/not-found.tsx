import { PageHeader } from '@pongpakbn/ui';
import { Page, RouterLink } from './_components/ui';

export default function NotFound() {
  return (
    <Page>
      <PageHeader
        back={{ href: '/', label: 'แดชบอร์ด', as: RouterLink }}
        title="ไม่พบหน้านี้"
        description="ลิงก์อาจผิดหรือหน้านี้ถูกเอาออกแล้ว"
      />
    </Page>
  );
}
