import GooseDesigner from '@/components/aircraft/GooseDesigner';

export const metadata = { title: 'Labs - Grumman Goose' };

export default function GoosePage() {
  return (
    <div>
      <h1 style={{ fontSize: '24px', fontWeight: 600, marginBottom: '8px' }}>Grumman Goose</h1>
      <p style={{ fontSize: '14px', color: 'rgba(44,44,44,0.7)', marginBottom: '24px', maxWidth: '720px', lineHeight: 1.5 }}>
        A skeletal scale model of the Grumman G-21A / JRF-5 Goose, cut from 1/4 in Baltic birch and slotted together with no
        fasteners. Every joint is generated from where two parts cross in the assembled model. The cowls are 3D printed.
      </p>
      <GooseDesigner />
    </div>
  );
}
