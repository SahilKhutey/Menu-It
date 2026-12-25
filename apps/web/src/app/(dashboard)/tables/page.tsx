import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, Grid } from '@menu-it/ui';
import { PageContainer } from '@/components/shell';

export default function TablesModulePage() {
  return (
    <PageContainer
      title="Tables & Dining Sessions"
      description="Manage floor plans, table capacity, dine-in sessions, and table QR codes."
      actions={
        <Link href="/operations/floors" className="primary-button">
          Manage Floor Plans
        </Link>
      }
    >
      <Grid minColumnWidth="280px" gap="md">
        <Link href="/operations/floors">
          <Card>
            <CardHeader>
              <CardTitle>Floor Plans &amp; Tables</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Create dining areas, configure table numbers and seating capacities, and assign QR
                codes.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/operations">
          <Card>
            <CardHeader>
              <CardTitle>Live Table &amp; Session Board</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Monitor active dining sessions, open/close tables, and track table-side orders.
              </p>
            </CardContent>
          </Card>
        </Link>
        <Link href="/publishing/qr-codes">
          <Card>
            <CardHeader>
              <CardTitle>Table QR Codes</CardTitle>
            </CardHeader>
            <CardContent>
              <p
                style={{ margin: 0, color: 'var(--muted-foreground)', fontSize: 'var(--text-sm)' }}
              >
                Generate and download printable QR codes linked directly to specific branches and
                tables.
              </p>
            </CardContent>
          </Card>
        </Link>
      </Grid>
    </PageContainer>
  );
}
