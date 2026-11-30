import vi from '../../i18n/vi';

/** Khung chờ: các khối xám chiều cao cho trước (px) */
export default function SkeletonBlocks({ heights = [120, 120, 120] }) {
  return (
    <div className="placeholder-glow d-grid gap-3" aria-busy="true">
      <span className="visually-hidden">{vi.common.loading}</span>
      {heights.map((height, i) => (
        <span key={i} className="placeholder w-100 rounded" style={{ height }} />
      ))}
    </div>
  );
}
