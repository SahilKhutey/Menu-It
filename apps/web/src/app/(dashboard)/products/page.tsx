import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function ProductsModulePage() {
  return (
    <PageContainer
      title="Products & Modifiers"
      description="Manage dishes, pricing, dietary tags, variants, and add-on groups inside Menu Studio."
      actions={
        <Link href="/menus" className="primary-button">
          Open Menu Studio
        </Link>
      }
    >
      <Grid minColumnWidth="280px" gap="md">
        <Link href="/menus">
          <Card>
            <CardHeader>
              <CardTitle>Menus, Categories &amp; Dishes</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Open any menu in Menu Studio to add products, set base prices, toggle availability,
                and configure variants or add-ons.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/publishing">
          <Card>
            <CardHeader>
              <CardTitle>Publish Storefront Catalog</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Publish updated menu snapshots and verify what customers see on your public QR
                storefront.
              </p>
            </CardContent>
          </Card>
        </Link>
      </Grid>
    </PageContainer>
  );
}
