import { Skeleton, Stack } from '@menu-it/ui';

export default function DashboardModuleLoading() {
  return (
    <div style={{ maxWidth: 1600, margin: '0 auto', padding: '8px 0' }}>
      <Stack gap="lg">
        <div>
          <Skeleton height={34} width={280} />
          <div style={{ height: 8 }} />
          <Skeleton height={18} width={420} />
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
