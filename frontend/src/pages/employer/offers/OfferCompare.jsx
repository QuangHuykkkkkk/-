import vi from '../../../i18n/vi';
import { formatDate, formatSalary } from '../../../utils/format';
import './Offers.css';

const t = vi.offerManage;
const FIELDS = ['positionTitle', 'salaryAmount', 'salaryNote', 'workLocation', 'startDate', 'scheduleNote', 'content', 'conditionsNote'];

const display = (offer, field) => {
  if (field === 'salaryAmount') return offer.salaryAmount === null ? '—' : formatSalary(offer.salaryAmount, offer.salaryAmount, offer.salaryUnit);
  if (field === 'startDate') return offer.startDate ? formatDate(offer.startDate) : '—';
  return offer[field] || '—';
};

/**
 * So sánh hai phiên bản liền nhau: bản cũ và bản mới cạnh nhau, mục khác nhau được tô màu.
 * newer.changedFields do API tính (so với bản liền trước); đơn vị lương đổi cũng tính là đổi mức lương.
 */
export default function OfferCompare({ older, newer }) {
  const changed = new Set(newer.changedFields ?? FIELDS.filter((f) => display(older, f) !== display(newer, f)));
  if (changed.has('salaryUnit')) changed.add('salaryAmount');
  const count = FIELDS.filter((f) => changed.has(f)).length;
  return (
    <>
      <p className="small text-body-secondary">{count ? t.changedCount(count) : t.noChange}</p>
      <div className="table-responsive">
        <table className="table table-bordered align-top offer-compare mb-0">
          <thead>
            <tr>
              <th scope="col" style={{ width: '18%' }}>
                <span className="visually-hidden">{t.history}</span>
              </th>
              <th scope="col">{vi.offerLetter.version(older.versionNo)}</th>
              <th scope="col">{vi.offerLetter.version(newer.versionNo)}</th>
            </tr>
          </thead>
          <tbody>
            {FIELDS.map((f) => {
              const diff = changed.has(f);
              return (
                <tr key={f} className={diff ? 'is-changed' : undefined}>
                  <th scope="row" className="small fw-semibold">
                    {t.fields[f]}
                    {diff && <span className="visually-hidden"> (đã thay đổi)</span>}
                  </th>
                  <td className={diff ? 'offer-compare-old' : undefined} style={{ whiteSpace: 'pre-line' }}>
                    {display(older, f)}
                  </td>
                  <td className={diff ? 'offer-compare-new' : undefined} style={{ whiteSpace: 'pre-line' }}>
                    {display(newer, f)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
