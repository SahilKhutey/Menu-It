import Link from 'next/link';
import { appConfig } from '@/config/app.config';

export interface AppFooterProps {
  year?: number;
}

export function AppFooter({ year = new Date().getFullYear() }: AppFooterProps) {
  return (
    <footer className="app-shell__footer">
      <nav aria-label="Footer links" style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <Link href="/about">About</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>
      <span>
        © {year} {appConfig.name}
      </span>
    </footer>
  );
}
