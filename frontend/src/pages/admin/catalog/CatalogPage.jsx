import { useSearchParams } from 'react-router-dom';
import PageHeader from '../../../components/common/PageHeader';
import useDocumentTitle from '../../../hooks/useDocumentTitle';
import vi from '../../../i18n/vi';
import CatalogTableTab from './CatalogTableTab';
import { TABS } from './catalogConfig';
import LocationsTab from './LocationsTab';
import './CatalogPage.css';

const t = vi.catalog;

/**
 * /admin/danh-muc — quản lý danh mục dùng chung.
 * Tab đang chọn lưu trên URL (?tab=), nên Back và chia sẻ link đều đúng.
 */
export default function CatalogPage() {
  useDocumentTitle(t.title);
  const [searchParams, setSearchParams] = useSearchParams();
  const active = TABS.find((tab) => tab.slug === searchParams.get('tab')) ?? TABS[0];

  return (
    <>
      <PageHeader
        title={t.title}
        subtitle={t.subtitle}
        breadcrumbs={[{ label: vi.dashboard.adminArea, to: '/admin' }, { label: t.title }]}
      />

      <ul className="nav nav-tabs catalog-tabs mb-3" role="tablist" aria-label={t.tabsLabel}>
        {TABS.map((tab) => {
          const selected = tab.slug === active.slug;
          return (
            <li className="nav-item" role="presentation" key={tab.slug}>
              <button
                type="button"
                role="tab"
                id={`catalog-tab-${tab.slug}`}
                aria-selected={selected}
                aria-controls="catalog-panel"
                className={`nav-link ${selected ? 'active' : ''}`}
                onClick={() => !selected && setSearchParams({ tab: tab.slug })}
              >
                {t.types[tab.type].tab}
              </button>
            </li>
          );
        })}
      </ul>

      <div id="catalog-panel" role="tabpanel" aria-labelledby={`catalog-tab-${active.slug}`}>
        {active.type === 'locations' ? <LocationsTab /> : <CatalogTableTab key={active.type} type={active.type} />}
      </div>
    </>
  );
}
