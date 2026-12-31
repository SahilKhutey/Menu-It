import { Skeleton, Stack } from '@menu-it/ui';

export default function DashboardModuleLoading() {
  return (
    <div style={{ maxWidth: 1600, margin: '0 auto', padding: '8px 0' }}>
      <Stack gap="lg">
        <div>
          <div style={{ maxWidth: 280, width: '100%' }}>
            <Skeleton height={34} width="100%" />
          </div>
          <div style={{ height: 8 }} />
          <div style={{ maxWidth: 420, width: '100%' }}>
            <Skeleton height={18} width="100%" />
          </div>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 16,
          }}
        >
          <Skeleton height={108} />
          <Skeleton height={108} />
          <Skeleton height={108} />
        </div>
        <Skeleton height={240} />
      </Stack>
    </div>
  );
}
