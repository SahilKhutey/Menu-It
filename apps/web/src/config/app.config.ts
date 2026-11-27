export interface AppConfig {
  name: string;
  shortName: string;
  tagline: string;
  defaultHomeHref: string;
  dashboardHomeHref: string;
}

export const appConfig: AppConfig = {
  name: 'Menu-It',
  shortName: 'MENU-IT',
  tagline: 'Hospitality Operations & Digital Menu Platform',
  defaultHomeHref: '/',
  dashboardHomeHref: '/dashboard/organizations',
};
