import { useId, useRef, useState } from 'react';
import { uploadFile } from '../../../../api/filesApi';
import vi from '../../../../i18n/vi';
import { getFieldErrors } from '../../../../utils/apiErrors';
import { FIELD_KEYS, mergeScans, normalizeName, parseCardText, parseMrz, parseQrPayload } from './cccd';
import { buildChecks, emptyEkyc, similarity } from './ekycValidation';
import { detectCardFace, rankOrientations, readQr, recognizeText } from './engines';
import { compressCanvas, EKYC_ACCEPT, fileToCanvas } from './imageTools';
import LivenessScanner from './LivenessScanner';
import './Ekyc.css';

const t = vi.ekyc;

/**
 * Dữ liệu chỉ sống trong phiên trình duyệt (không gửi server):
 *  - ảnh xem trước theo id tệp đã tải lên
 *  - vector đặc trưng ảnh chân dung trên CCCD (để so với khuôn mặt quét webcam)
 */
const previews = new Map();
const cardDescriptors = new Map();

class EkycError extends Error {}

const titleCase = (name) =>
  normalizeName(name)
    .toLocaleLowerCase('vi')
    .replace(/(^|\s)(\p{L})/gu, (_, space, ch) => space + ch.toLocaleUpperCase('vi'));

/** Gộp lại kết quả quét; giữ nguyên các ô người dùng đã sửa tay */
const remerge = (ekyc, scans) => {
  const { values, sources, idReadings } = mergeScans(scans);
  const manual = new Set(ekyc.manualEdits);
  const next = { ...ekyc, scans, idReadings, front: { ...ekyc.front }, back: { ...ekyc.back }, fieldSources: { ...ekyc.fieldSources } };
  for (const [group, keys] of Object.entries(FIELD_KEYS)) {
    for (const key of keys) {
      if (manual.has(key)) continue;
      const hasSide = group === 'front' ? scans.front : scans.back || scans.front;
      next[group][key] = hasSide ? values[key] ?? '' : '';
      next.fieldSources[key] = values[key] ? sources[key] : undefined;
    }
  }
  next.sources = { qr: Boolean(scans.front?.qr || scans.back?.qr), ocr: Boolean(scans.front?.ocr || scans.back?.ocr) };
  return next;
};

// ---------------- Ô ảnh (cột trái) ----------------

function ImageSlot({ title, value, state, disabled, lockedText, error, flagged, onPick, onRemove, children }) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);
  const preview = value ? previews.get(value.id) : null;
  const processing = state?.status === 'processing';

  return (
    <section
      className={`ekyc-slot card ${error ? 'is-invalid' : ''} ${flagged ? 'is-flagged' : ''} ${dragging ? 'is-dragging' : ''} ${disabled ? 'is-disabled' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && onPick) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const file = e.dataTransfer.files?.[0];
        if (file && !disabled && !processing && onPick) onPick(file);
      }}
    >
      <div className="card-body d-flex flex-column gap-2">
        <div className="d-flex align-items-start gap-2">
          <h3 className="h6 fw-bold mb-0 me-auto">{title}</h3>
          {value && onRemove && !processing && (
            <button type="button" className="ekyc-remove" onClick={onRemove} aria-label={t.remove(title)} title={t.remove(title)}>
              <i className="bi bi-x-lg" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="ekyc-slot-preview">
          {processing ? (
            <div className="text-center small text-body-secondary px-3" role="status">
              <span className="spinner-border spinner-border-sm d-block mx-auto mb-2" aria-hidden="true" />
              {state.message}
            </div>
          ) : preview ? (
            <img src={preview} alt={title} />
          ) : value ? (
            <i className="bi bi-image fs-1 text-body-secondary" aria-hidden="true" />
          ) : (
            children ?? (
              <div className="text-center small text-body-secondary px-3">
                <i className="bi bi-person-vcard fs-1 d-block" aria-hidden="true" />
                {disabled ? lockedText : t.dropHint}
              </div>
            )
          )}
        </div>

        {state?.status === 'done' && state.message && (
          <div className="small text-success-emphasis">
            <i className="bi bi-check-circle-fill me-1" aria-hidden="true" />
            {state.message}
          </div>
        )}
        {state?.warning && (
          <div className="small text-warning-emphasis">
            <i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
            {state.warning}
          </div>
        )}
        {error && (
          <div className="small text-danger" role="alert">
            {error}
          </div>
        )}

        {onPick && (
          <div>
            <input
              ref={inputRef}
              id={inputId}
              type="file"
              className="visually-hidden"
              accept={EKYC_ACCEPT.join(',')}
              disabled={disabled || processing}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onPick(file);
              }}
            />
            <button type="button" className="btn btn-danger btn-sm" onClick={() => inputRef.current?.click()} disabled={disabled || processing}>
              <i className="bi bi-upload me-1" aria-hidden="true" />
              {value ? t.pickAgain : t.pick}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

// ---------------- Ô kết quả (cột phải) ----------------

function ResultField({ id, label, value, source, error, disabled, onChange, wide, children }) {
  return (
    <div className={wide ? 'col-12' : 'col-sm-6'}>
      <div className="ekyc-field">
        <label htmlFor={id} className="ekyc-field-label">
          {label}
          {source && <span className={`ekyc-source is-${source}`}>{t.sources[source]}</span>}
        </label>
        <div className="flex-grow-1 min-w-0">
          {children ?? (
            <input
              id={id}
              className={`form-control form-control-sm ${error ? 'is-invalid' : ''}`}
              value={value ?? ''}
              disabled={disabled}
              onChange={(e) => onChange(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${id}-error` : undefined}
            />
          )}
          {error && (
            <div id={`${id}-error`} className="invalid-feedback d-block">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const CheckIcon = ({ passed }) => {
  if (passed === null) return <i className="bi bi-dash-circle text-body-tertiary" aria-hidden="true" />;
  return passed ? <i className="bi bi-check-circle-fill text-success" aria-hidden="true" /> : <i className="bi bi-x-circle-fill text-danger" aria-hidden="true" />;
};

/**
 * Bước "Xác thực CCCD": ảnh mặt trước → mặt sau → quét khuôn mặt bằng webcam.
 * Bố cục: cột trái 3 ô ảnh, cột phải kết quả đọc được (sửa được) + kiểm tra tự động.
 *
 * @param {object} props
 * @param {object} props.data       Dữ liệu wizard (dùng ekyc, documents, representativeName, legalName, employerType)
 * @param {(fn: (prev: object) => object) => void} props.update
 * @param {(key: string) => string} props.errorOf
 * @param {Set<string>} props.flagged
 * @param {React.ReactNode} props.fixBadge
 */
export default function EkycStep({ data, update, errorOf, flagged, fixBadge }) {
  const formId = useId();
  const ekyc = data.ekyc ?? emptyEkyc();
  const documents = data.documents ?? {};
  const [slots, setSlots] = useState({});
  const [scannerOpen, setScannerOpen] = useState(false);
  const tokens = useRef({ front: 0, back: 0 });

  const setSlot = (side, patch) => setSlots((prev) => ({ ...prev, [side]: patch && { ...prev[side], ...patch } }));
  const hasFront = Boolean(documents.id_front);
  const hasBack = Boolean(documents.id_back);
  const cardDescriptor = hasFront ? cardDescriptors.get(documents.id_front.id) : null;

  const processSide = async (side, file) => {
    tokens.current[side] += 1;
    const token = tokens.current[side];
    const stale = () => token !== tokens.current[side];
    const step = (message) => !stale() && setSlot(side, { status: 'processing', message, warning: '', error: '' });
    try {
      if (!EKYC_ACCEPT.includes(file.type)) throw new EkycError(t.errors.type);
      step(t.processing.read);
      const original = await fileToCanvas(file, 2000);
      if (Math.min(original.width, original.height) < 400) throw new EkycError(t.errors.tooSmall);

      const modelsFailed = () => {
        throw new EkycError(t.errors.models);
      };
      step(t.processing.face);
      const orientations = await rankOrientations(original).catch(modelsFailed);

      // Ảnh chụp ngang / ngược: lấy chiều đầu tiên đọc được chữ của thẻ
      step(t.processing.ocr);
      let canvas;
      let reading;
      for (const candidate of orientations) {
        const text = await recognizeText(candidate).catch(modelsFailed);
        if (stale()) return;
        const { looksLikeCard, ...ocr } = parseCardText(text);
        const mrz = parseMrz(text);
        const recognized = Boolean(looksLikeCard || ocr.idNumber || mrz || (side === 'back' && ocr.issueDate));
        if (!reading || recognized) {
          canvas = candidate;
          reading = { looksLikeCard, ocr, mrz };
        }
        if (recognized) break;
      }
      const { looksLikeCard, ocr, mrz } = reading;

      step(t.processing.qr);
      const qr = parseQrPayload(await readQr(canvas));
      step(t.processing.face);
      const face = await detectCardFace(canvas).catch(modelsFailed);
      if (stale()) return;

      if (side === 'front') {
        if (!qr && !ocr.idNumber && !looksLikeCard) throw new EkycError(t.errors.notFront);
        if (!face) throw new EkycError(t.errors.noPortrait);
      } else {
        if (face && !mrz && !qr) throw new EkycError(t.errors.looksLikeFront);
        if (!qr && !mrz && !ocr.issueDate && !looksLikeCard) throw new EkycError(t.errors.notBack);
      }

      step(t.processing.upload);
      const compressed = await compressCanvas(canvas, `cccd-mat-${side === 'front' ? 'truoc' : 'sau'}`);
      const uploaded = await uploadFile(compressed, 'verification_document');
      if (stale()) return;
      previews.set(uploaded.id, URL.createObjectURL(compressed));
      if (side === 'front') cardDescriptors.set(uploaded.id, face.descriptor);

      update((prev) => {
        const current = prev.ekyc ?? emptyEkyc();
        const next = remerge(current, { ...current.scans, [side]: { qr, ocr, mrz } });
        const docs = { ...prev.documents, [`id_${side}`]: uploaded };
        if (side === 'front') {
          // Đổi ảnh mặt trước → phải quét khuôn mặt lại
          next.face = null;
          delete docs.face_photo;
        }
        return { ...prev, ekyc: next, documents: docs, idNumber: next.front.idNumber ?? '' };
      });
      // Mặt sau: thẻ CCCD 2021 không có QR (chỉ thẻ Căn cước 2024 có) → không báo thiếu QR, chỉ nhắc khi không đọc được MRZ
      let message = t.readOk.ocr;
      if (qr) message = Object.keys(ocr).length ? t.readOk.qrOcr : t.readOk.qr;
      else if (side === 'back') message = mrz ? t.readOk.backMrz : t.readOk.backOcr;
      const missingWarning = side === 'back' ? t.noMrzWarning : t.noQrWarning;
      setSlot(side, { status: 'done', message, warning: qr || mrz ? '' : missingWarning, error: '' });
    } catch (error) {
      if (stale()) return;
      const message = error instanceof EkycError ? error.message : getFieldErrors(error).file ?? error?.message ?? t.errors.generic;
      setSlot(side, { status: 'error', message: '', warning: '', error: message });
    }
  };

  const removeSide = (side) => {
    tokens.current[side] += 1;
    setSlot(side, null);
    update((prev) => {
      const current = prev.ekyc ?? emptyEkyc();
      const scans = { ...current.scans };
      delete scans[side];
      const next = remerge(current, scans);
      const docs = { ...prev.documents };
      delete docs[`id_${side}`];
      if (side === 'front') {
        next.face = null;
        delete docs.face_photo;
      }
      return { ...prev, ekyc: next, documents: docs, idNumber: next.front.idNumber ?? '' };
    });
  };

  const setField = (group, key, value) => {
    update((prev) => {
      const current = prev.ekyc ?? emptyEkyc();
      const clean = key === 'idNumber' ? value.replace(/\D/g, '').slice(0, 12) : value;
      return {
        ...prev,
        ...(key === 'idNumber' && { idNumber: clean }),
        ekyc: {
          ...current,
          [group]: { ...current[group], [key]: clean },
          manualEdits: [...new Set([...current.manualEdits, key])],
          fieldSources: { ...current.fieldSources, [key]: 'manual' },
        },
      };
    });
  };

  const handleFaceResult = async ({ canvas, distance, matched, challenges, livenessPassed, completedAt }) => {
    const file = await compressCanvas(canvas, 'khuon-mat');
    const uploaded = await uploadFile(file, 'verification_document');
    previews.set(uploaded.id, URL.createObjectURL(file));
    update((prev) => ({
      ...prev,
      documents: { ...prev.documents, face_photo: uploaded },
      ekyc: { ...(prev.ekyc ?? emptyEkyc()), face: { livenessPassed, matched, distance, challenges, completedAt } },
    }));
  };

  const checks = buildChecks(ekyc, { representativeName: data.representativeName });
  const nameError = errorOf('ekyc.fullName');
  const canUseCardName = ekyc.front.fullName && normalizeName(ekyc.front.fullName) !== normalizeName(data.representativeName);

  const field = (group, key, extra = {}) => (
    <ResultField
      id={`${formId}-${key}`}
      label={t.fields[key]}
      value={ekyc[group][key]}
      source={ekyc.fieldSources[key]}
      error={errorOf(`ekyc.${key}`)}
      disabled={group === 'front' ? !hasFront : !hasBack}
      onChange={(value) => setField(group, key, value)}
      {...extra}
    />
  );

  const face = ekyc.face;
  let faceStatus = <span className="badge text-bg-secondary">{t.faceNotStarted}</span>;
  if (face?.livenessPassed && face.matched) faceStatus = <span className="badge text-bg-success">{t.facePassed}</span>;
  else if (face) faceStatus = <span className="badge text-bg-danger">{t.faceMismatch}</span>;

  return (
    <div className={flagged.has('ekyc') || flagged.has('idNumber') ? 'needs-fix' : ''}>
      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <p className="ekyc-size-note mb-0 me-auto">
          <i className="bi bi-info-circle me-1" aria-hidden="true" />
          {t.sizeNote}
        </p>
        {(flagged.has('ekyc') || flagged.has('idNumber')) && fixBadge}
      </div>

      <div className="row g-3">
        {/* Cột trái: ảnh */}
        <div className="col-lg-5 d-grid gap-3 align-content-start">
          <ImageSlot
            title={t.slots.front}
            value={documents.id_front}
            state={slots.front}
            error={slots.front?.error || errorOf('documents.id_front')}
            flagged={flagged.has('documents.id_front')}
            onPick={(file) => processSide('front', file)}
            onRemove={() => removeSide('front')}
          />
          <ImageSlot
            title={t.slots.back}
            value={documents.id_back}
            state={slots.back}
            disabled={!hasFront}
            lockedText={t.lockedBack}
            error={slots.back?.error || errorOf('documents.id_back')}
            flagged={flagged.has('documents.id_back')}
            onPick={(file) => processSide('back', file)}
            onRemove={() => removeSide('back')}
          />
          <ImageSlot
            title={t.slots.face}
            value={documents.face_photo}
            disabled={!hasFront || !hasBack}
            error={errorOf('ekyc.face')}
            flagged={flagged.has('documents.face_photo')}
          >
            <div className="text-center small text-body-secondary px-3">
              <i className="bi bi-person-bounding-box fs-1 d-block" aria-hidden="true" />
              {!hasFront || !hasBack ? t.lockedFace : t.faceIntro}
            </div>
          </ImageSlot>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!hasFront || !hasBack}
            onClick={() => setScannerOpen(true)}
          >
            <i className="bi bi-camera-video me-1" aria-hidden="true" />
            {face ? t.rescan : t.openCamera}
          </button>
          {hasFront && hasBack && !cardDescriptor && (
            <div className="small text-warning-emphasis">{t.errors.noCardFace}</div>
          )}
        </div>

        {/* Cột phải: kết quả */}
        <div className="col-lg-7 d-grid gap-3 align-content-start">
          <section className="card ekyc-result">
            <div className="card-body">
              <h3 className="h6 fw-bold mb-3">{t.results.front}</h3>
              <div className="row g-2">
                {field('front', 'idNumber')}
                {field('front', 'fullName')}
                {field('front', 'dateOfBirth')}
                {field('front', 'gender', {
                  children: (
                    <select
                      id={`${formId}-gender`}
                      className={`form-select form-select-sm ${errorOf('ekyc.gender') ? 'is-invalid' : ''}`}
                      value={ekyc.front.gender ?? ''}
                      disabled={!hasFront}
                      onChange={(e) => setField('front', 'gender', e.target.value)}
                    >
                      <option value="">{t.genderPlaceholder}</option>
                      <option value="Nam">Nam</option>
                      <option value="Nữ">Nữ</option>
                    </select>
                  ),
                })}
                {field('front', 'placeOfResidence', { wide: true })}
                {field('front', 'placeOfOrigin')}
                {field('front', 'expiryDate')}
              </div>
              {nameError && canUseCardName && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary mt-2"
                  onClick={() =>
                    update((prev) => ({
                      ...prev,
                      representativeName: titleCase(ekyc.front.fullName),
                      ...(prev.employerType === 'individual' && { legalName: titleCase(ekyc.front.fullName) }),
                    }))
                  }
                >
                  <i className="bi bi-arrow-left-right me-1" aria-hidden="true" />
                  {t.useCardName}
                </button>
              )}
            </div>
          </section>

          <section className="card ekyc-result">
            <div className="card-body">
              <h3 className="h6 fw-bold mb-3">{t.results.back}</h3>
              <div className="row g-2">
                {field('back', 'issuedBy', { wide: true })}
                {field('back', 'issueDate')}
              </div>
            </div>
          </section>

          <section className="card ekyc-result">
            <div className="card-body">
              <h3 className="h6 fw-bold mb-3">{t.results.face}</h3>
              <div className="ekyc-field">
                <span className="ekyc-field-label">{t.fields.status}</span>
                <div>
                  {faceStatus}
                  {face && Number.isFinite(face.distance) && (
                    <div className="small text-body-secondary mt-1">{t.faceSimilarity(similarity(face.distance))}</div>
                  )}
                  {face?.livenessPassed && <div className="small text-body-secondary">{t.faceChallenges}</div>}
                </div>
              </div>
            </div>
          </section>

          <section className="card ekyc-result">
            <div className="card-body">
              <h3 className="h6 fw-bold mb-2">{t.results.checks}</h3>
              <ul className="list-unstyled mb-2 small d-grid gap-1">
                {checks.map((check) => (
                  <li key={check.key} className="d-flex gap-2">
                    <CheckIcon passed={check.passed} />
                    <span>
                      {check.label}
                      {check.detail && <span className="text-body-secondary"> · {check.detail}</span>}
                      {check.passed === null && <span className="text-body-tertiary"> · {t.checkPending}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="small text-body-secondary mb-0">{t.sourcesHint}</p>
            </div>
          </section>

          <p className="small text-body-secondary mb-0">
            <i className="bi bi-lock-fill me-1" aria-hidden="true" />
            {t.privacy}
          </p>
        </div>
      </div>

      {scannerOpen && cardDescriptor && (
        <LivenessScanner cardDescriptor={cardDescriptor} onComplete={handleFaceResult} onClose={() => setScannerOpen(false)} />
      )}
    </div>
  );
}
