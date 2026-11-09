import { Link } from 'react-router-dom';
import { SUPPORT_CONTACT } from '../config';
import vi from '../i18n/vi';
import Brand from './Brand';

/** Footer trang công khai và khu sinh viên. */
export default function SiteFooter() {
  return (
    <footer className="border-top bg-body-tertiary mt-auto">
      <div className="app-container py-5">
        <div className="row g-4">
          <div className="col-12 col-md-5">
            <Brand className="mb-3" />
            <p className="text-body-secondary small mb-0 mt-3" style={{ maxWidth: 380 }}>
              {vi.footer.aboutText}
            </p>
          </div>
          <div className="col-6 col-md-4">
            <h2 className="h6 fw-semibold">{vi.footer.linksTitle}</h2>
            <ul className="list-unstyled small d-grid gap-2 mb-0">
              <li><Link to="/gioi-thieu">{vi.footer.about}</Link></li>
              <li><Link to="/an-toan-tim-viec">{vi.footer.safety}</Link></li>
              <li><Link to="/dieu-khoan">{vi.footer.terms}</Link></li>
              <li><Link to="/chinh-sach-rieng-tu">{vi.footer.privacy}</Link></li>
            </ul>
          </div>
          <div className="col-6 col-md-3">
            <h2 className="h6 fw-semibold">{vi.footer.contactTitle}</h2>
            <ul className="list-unstyled small d-grid gap-2 mb-0">
              <li><Link to="/lien-he">{vi.footer.contact}</Link></li>
              <li>
                <a href={`mailto:${SUPPORT_CONTACT.email}`}>{SUPPORT_CONTACT.email}</a>
              </li>
              <li className="text-body-secondary">{SUPPORT_CONTACT.phone}</li>
            </ul>
          </div>
        </div>
        <p className="small text-body-secondary mb-0 mt-4">{vi.footer.copyright(new Date().getFullYear())}</p>
      </div>
    </footer>
  );
}
