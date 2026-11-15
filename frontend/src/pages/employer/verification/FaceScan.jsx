import { useEffect, useRef, useState } from 'react';
import * as employerApi from '../../../api/employerApi';
import vi from '../../../i18n/vi';

const t = vi.verification.face;
const COUNTDOWN = 3;
const STEP_ICONS = { front: 'bi-person-bounding-box', left: 'bi-arrow-left-circle-fill', right: 'bi-arrow-right-circle-fill' };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Chụp một khung hình từ video (KHÔNG lật gương — server tính hướng quay đầu theo ảnh gốc) */
const captureFrame = (video) =>
  new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('capture failed'))), 'image/jpeg', 0.92);
  });

const cameraErrorMessage = (error) => {
  if (!window.isSecureContext) return t.insecure;
  if (error?.name === 'NotAllowedError' || error?.name === 'SecurityError') return t.permissionDenied;
  if (error?.name === 'NotFoundError' || error?.name === 'OverconstrainedError') return t.noCamera;
  return error?.message && error.status !== undefined ? error.message : t.cameraError;
};

/**
 * Quét khuôn mặt bằng camera:
 *   1. "Mở camera" → xem trước, đặt mặt vào khung oval.
 *   2. "Bắt đầu quét" → server cấp 3 động tác ngẫu nhiên, mỗi động tác đếm ngược 3 giây rồi tự chụp.
 * Kết quả: onChange({ token, steps, blobs, expiresAt }) — blobs đúng thứ tự steps.
 * Component cha gửi kết quả lên server để đối chiếu với ảnh trên CCCD.
 *
 * @param {object} props
 * @param {object|null} props.value
 * @param {(result: object|null) => void} props.onChange
 * @param {boolean} [props.disabled]
 */
export default function FaceScan({ value, onChange, disabled = false }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const cancelledRef = useRef(false);
  const [phase, setPhase] = useState('idle'); // idle | opening | preview | scanning | error
  const [error, setError] = useState('');
  const [steps, setSteps] = useState([]);
  const [current, setCurrent] = useState(0);
  const [countdown, setCountdown] = useState(null);
  const [thumbs, setThumbs] = useState([]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(
    () => () => {
      cancelledRef.current = true;
      stopCamera();
    },
    [],
  );

  // Gắn luồng camera vào thẻ <video> khi nó xuất hiện
  useEffect(() => {
    if ((phase === 'preview' || phase === 'scanning') && videoRef.current && streamRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [phase]);

  // Ảnh thu nhỏ của lần quét
  useEffect(() => {
    if (!value?.blobs) {
      setThumbs([]);
      return undefined;
    }
    const urls = value.blobs.map((blob) => URL.createObjectURL(blob));
    setThumbs(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [value]);

  const openCamera = async () => {
    cancelledRef.current = false;
    setError('');
    setPhase('opening');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (cancelledRef.current) return stopCamera();
      setPhase('preview');
    } catch (err) {
      stopCamera();
      setPhase('error');
      setError(cameraErrorMessage(err));
    }
    return undefined;
  };

  const closeCamera = () => {
    stopCamera();
    setPhase('idle');
  };

  const startScan = async () => {
    setError('');
    onChange(null);
    try {
      // Chỉ xin phiên quét khi người dùng đã sẵn sàng (phiên có hạn 3 phút)
      const session = await employerApi.startLiveness();
      if (cancelledRef.current) return;
      setSteps(session.steps);
      setCurrent(0);
      setPhase('scanning');
      await sleep(400);
      const video = videoRef.current;
      if (!video) throw new Error('video not mounted');

      const blobs = [];
      for (const [index] of session.steps.entries()) {
        setCurrent(index);
        for (let n = COUNTDOWN; n > 0; n -= 1) {
          setCountdown(n);
          await sleep(900);
          if (cancelledRef.current) return;
        }
        setCountdown(0);
        await sleep(250);
        blobs.push(await captureFrame(video));
        await sleep(500);
      }

      stopCamera();
      setCountdown(null);
      setPhase('idle');
      onChange({ token: session.token, steps: session.steps, blobs, expiresAt: session.expiresAt });
    } catch (err) {
      stopCamera();
      setCountdown(null);
      setPhase('error');
      setError(cameraErrorMessage(err));
    }
  };

  const cameraOn = phase === 'preview' || phase === 'scanning';
  const step = steps[current];
  let countdownText = '';
  if (countdown > 0) countdownText = countdown;
  else if (countdown === 0) countdownText = t.holdStill;

  return (
    <div>
      {cameraOn ? (
        <div className="position-relative mx-auto rounded-4 overflow-hidden bg-dark mb-3" style={{ maxWidth: 480, aspectRatio: '4 / 3' }}>
          <video ref={videoRef} playsInline muted className="w-100 h-100" style={{ objectFit: 'cover', transform: 'scaleX(-1)' }} />
          {/* Khung oval hướng dẫn đặt mặt */}
          <div
            className="position-absolute top-50 start-50 translate-middle border border-3 border-light rounded-circle"
            style={{ width: '48%', height: '78%', boxShadow: '0 0 0 2000px rgba(0,0,0,.35)' }}
            aria-hidden="true"
          />
          <div className="position-absolute bottom-0 start-0 end-0 p-3 text-center text-white" style={{ background: 'rgba(0,0,0,.55)' }}>
            {phase === 'preview' ? (
              <div className="fw-semibold">{t.previewHint}</div>
            ) : (
              <>
                <div className="small opacity-75">
                  {t.stepLabel(current + 1)}/{steps.length}
                </div>
                <div className="fs-5 fw-semibold" aria-live="assertive">
                  <i className={`bi ${STEP_ICONS[step]} me-2`} aria-hidden="true" />
                  {t.instructions[step]}
                </div>
                <div className="fs-3 fw-bold">{countdownText}</div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div
          className="rounded-4 bg-body-tertiary d-flex flex-column align-items-center justify-content-center text-body-tertiary mb-3 mx-auto"
          style={{ maxWidth: 480, aspectRatio: '4 / 3' }}
          aria-hidden="true"
        >
          {thumbs.length > 0 ? (
            <img
              src={thumbs[value.steps.indexOf('front')] ?? thumbs[0]}
              alt=""
              className="w-100 h-100 rounded-4"
              style={{ objectFit: 'cover', transform: 'scaleX(-1)' }}
            />
          ) : (
            <>
              <i className="bi bi-person-video fs-1" />
              <span className="small mt-1">{t.cameraOff}</span>
            </>
          )}
        </div>
      )}

      {thumbs.length > 0 && !cameraOn && (
        <div className="d-flex flex-wrap gap-2 mb-3">
          {thumbs.map((url, i) => (
            <figure key={url} className="mb-0 text-center">
              <img
                src={url}
                alt={t.instructions[value.steps[i]]}
                className="rounded border"
                style={{ width: 96, height: 72, objectFit: 'cover', transform: 'scaleX(-1)' }}
              />
              <figcaption className="small text-body-secondary">{t.instructions[value.steps[i]]}</figcaption>
            </figure>
          ))}
        </div>
      )}

      {error && (
        <div className="alert alert-danger py-2 small" role="alert">
          {error}
        </div>
      )}

      <div className="d-flex flex-wrap gap-2">
        {!cameraOn && (
          <button type="button" className="btn btn-primary" onClick={openCamera} disabled={disabled || phase === 'opening'}>
            {phase === 'opening' ? (
              <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
            ) : (
              <i className="bi bi-camera-video me-2" aria-hidden="true" />
            )}
            {phase === 'opening' ? t.starting : value ? t.restart : t.openCamera}
          </button>
        )}
        {phase === 'preview' && (
          <>
            <button type="button" className="btn btn-primary" onClick={startScan} disabled={disabled}>
              <i className="bi bi-person-bounding-box me-2" aria-hidden="true" />
              {t.start}
            </button>
            <button type="button" className="btn btn-outline-secondary" onClick={closeCamera}>
              {t.closeCamera}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
