import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { WdsProvider } from '../i18n/provider.tsx';
import { expectNoAxeViolations } from '../test/axe.ts';
import { AmountInput } from './amount-input.tsx';
import { Field } from './field.tsx';
import { Input } from './input.tsx';
import { Textarea } from './textarea.tsx';

describe('Field + Input', () => {
  it('associates label, hint and error; marks invalid', () => {
    render(
      <Field label="อีเมล" hint="ใช้สำหรับใบเสร็จ" error="กรอกอีเมลให้ถูกต้อง" required>
        <Input type="email" />
      </Field>,
    );
    const input = screen.getByLabelText(/อีเมล/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toBeRequired();
    expect(input).toHaveAccessibleDescription('กรอกอีเมลให้ถูกต้อง ใช้สำหรับใบเสร็จ');
    expect(screen.getByText('(จำเป็น)')).toBeInTheDocument();
  });

  it('localizes the required marker through WdsProvider', () => {
    render(
      <WdsProvider lang="en">
        <Field label="Email" required>
          <Input />
        </Field>
      </WdsProvider>,
    );
    expect(screen.getByText('(required)')).toBeInTheDocument();
  });

  it('labelHidden keeps the label for assistive tech', () => {
    render(
      <Field label="Search" labelHidden>
        <Input type="search" />
      </Field>,
    );
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeInTheDocument();
  });

  it('uses the Field id so error summaries can link to it', () => {
    render(
      <Field label="Name" id="settings-name">
        <Input />
      </Field>,
    );
    expect(screen.getByLabelText('Name')).toHaveAttribute('id', 'settings-name');
  });

  it('has no axe violations (valid, invalid, with adornments)', async () => {
    const { container } = render(
      <div>
        <Field label="Name">
          <Input />
        </Field>
        <Field label="Email" error="Invalid">
          <Input type="email" />
        </Field>
        <Field label="Site" hint="Your public URL">
          <Input prefix="https://" suffix=".example.com" />
        </Field>
        <Field label="Notes">
          <Textarea maxLength={100} showCount />
        </Field>
      </div>,
    );
    await expectNoAxeViolations(container);
  });
});

describe('Textarea', () => {
  it('shows a character count linked by aria-describedby', async () => {
    render(
      <WdsProvider lang="en">
        <Field label="Bio">
          <Textarea maxLength={10} showCount />
        </Field>
      </WdsProvider>,
    );
    await userEvent.type(screen.getByLabelText('Bio'), 'Hello');
    expect(screen.getByLabelText('Bio')).toHaveAccessibleDescription('5/10 characters');
  });
});

function Amount({ onChange = vi.fn(), lang = 'th' as const }) {
  const [value, setValue] = useState('');
  return (
    <WdsProvider lang={lang}>
      <Field label="จำนวนเงิน">
        <AmountInput
          currency="THB"
          value={value}
          onValueChange={(c) => {
            setValue(c.value);
            onChange(c);
          }}
        />
      </Field>
    </WdsProvider>
  );
}

describe('AmountInput', () => {
  it('keeps a decimal string, limits decimals, formats on blur', async () => {
    const onChange = vi.fn();
    render(<Amount onChange={onChange} />);
    const input = screen.getByLabelText('จำนวนเงิน');
    expect(input).toHaveAttribute('inputmode', 'decimal');
    await userEvent.type(input, '1234.567');
    expect(input).toHaveValue('1234.56'); // third decimal rejected
    expect(onChange).toHaveBeenLastCalledWith({ value: '1234.56', formatted: '1,234.56' });
    await userEvent.tab();
    expect(input).toHaveValue('1,234.56');
  });

  it('ignores grouping separators on paste', async () => {
    render(<Amount />);
    const input = screen.getByLabelText('จำนวนเงิน');
    await userEvent.click(input);
    await userEvent.paste('1,000.50');
    expect(input).toHaveValue('1000.50');
  });

  it('rejects letters and negatives by default', async () => {
    render(<Amount />);
    const input = screen.getByLabelText('จำนวนเงิน');
    await userEvent.type(input, '-a12');
    expect(input).toHaveValue('12');
  });

  it('shows the currency symbol and adds the currency name to the description', () => {
    render(<Amount />);
    expect(screen.getByText('฿')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByLabelText('จำนวนเงิน')).toHaveAccessibleDescription('บาท');
  });

  it('has no axe violations', async () => {
    const { container } = render(<Amount />);
    await expectNoAxeViolations(container);
  });
});
