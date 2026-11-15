import vi from '../../i18n/vi';

/**
 * Danh sách xếp hạng dạng thanh ngang — mỗi dòng: tên, thanh tỉ lệ, giá trị (nhãn trực tiếp, không cần chú giải).
 * @param {object} props
 * @param {{ key: string|number, label: string, value: number }[]} props.items  Đã sắp xếp giảm dần
 * @param {number} [props.limit]
 */
export default function RankedBars({ items, limit }) {
  const list = limit ? items.slice(0, limit) : items;
  if (!list.length) return <p className="small text-body-secondary mb-0">{vi.admin.stats.noData}</p>;
  const max = Math.max(...list.map((i) => i.value), 1);
  return (
    <ul className="list-unstyled mb-0 d-flex flex-column gap-2">
      {list.map((item) => (
        <li key={item.key} className="small">
          <div className="d-flex justify-content-between gap-2">
            <span className="text-truncate">{item.label}</span>
            <span className="fw-semibold">{item.value}</span>
          </div>
          <div className="bg-body-tertiary rounded" style={{ height: 8 }} aria-hidden="true">
            <div className="bg-primary rounded" style={{ height: 8, width: `${(item.value / max) * 100}%`, opacity: 0.85 }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
