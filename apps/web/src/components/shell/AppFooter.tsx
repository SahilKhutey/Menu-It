import { appConfig } from '@/config/app.config';

export interface AppFooterProps {
  year?: number;
}

export function AppFooter({ year = new Date().getFullYear() }: AppFooterProps) {
  return (
    <footer className="app-shell__footer">
      <span>{appConfig.name}</span>
      <span>
        © {year} {appConfig.name}
      </span>
    </footer>
  );
}
