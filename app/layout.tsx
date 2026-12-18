import './globals.css';
import type { ReactNode } from 'react';

export const metadata = {
  title: 'Pickwise demo: selections, allowances, change orders',
  description: 'Concept demo: live allowance math, homeowner e-sign approvals that create change orders, install packet, CSV import.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
