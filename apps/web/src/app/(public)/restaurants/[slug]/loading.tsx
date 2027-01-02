import { Container, Skeleton, Stack } from '@menu-it/ui';
import { PublicLayout } from '@/components/layout';

export default function PublicRestaurantLoading() {
  return (
    <PublicLayout>
      <Container size="lg" style={{ padding: '28px 20px 64px' }}>
        <Stack gap="lg">
          <Skeleton height={180} />
          <Skeleton height={44} />
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
              gap: 14,
            }}
          >
            <Skeleton height={130} />
            <Skeleton height={130} />
            <Skeleton height={130} />
            <Skeleton height={130} />
          </div>
        </Stack>
      </Container>
    </PublicLayout>
  );
}
