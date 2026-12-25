import { Header } from './_components/Header';
import { Page } from './_components/ui';

export default function NotFound() {
  return (
    <Page>
      <Header
        back={{ href: '/', label: 'แดชบอร์ด' }}
        title="ไม่พบหน้านี้"
        description="ลิงก์อาจผิดหรือหน้านี้ถูกเอาออกแล้ว"
      />
    </Page>
  );
}
