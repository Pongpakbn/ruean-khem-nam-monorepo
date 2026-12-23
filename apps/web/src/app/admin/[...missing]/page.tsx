import { PageHeader } from '@pongpakbn/ui';
import { Page, RouterLink } from '../_components/ui';

export default function MissingPage() {
  return (
    <Page>
      <PageHeader
        back={{ href: '/admin', label: 'แดชบอร์ด', as: RouterLink }}
        title="ไม่พบหน้านี้"
        description="ลิงก์อาจผิดหรือหน้านี้ถูกเอาออกแล้ว"
      />
    </Page>
  );
}
