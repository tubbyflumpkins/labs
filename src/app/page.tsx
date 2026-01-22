import ShelfVisualizer from '@/components/ShelfVisualizer';

export default function ShelfPage() {
  return (
    <div>
      <h1 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '32px' }}>
        Shelf Generator
      </h1>
      <ShelfVisualizer />
    </div>
  );
}
