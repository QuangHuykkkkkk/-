import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import vi from '../../../../i18n/vi';
import { EKYC_CHALLENGES, FACE_MAX_DISTANCE, similarity } from './ekycValidation';
import { describeFace, detectLiveFaces, faceDistance, headPose, loadFaceApi } from './engines';
import { snapshotVideo } from './imageTools';

const t = vi.ekyc.scanner;

const ICONS = { left: 'bi-arrow-left', right: 'bi-arrow-right', up: 'bi-arrow-up', down: 'bi-arrow-down' };

/** Ngưỡng tư thế — tính lệch so với tư thế "nhìn thẳng" đo được lúc đầu của chính người dùng */
const CFG = Object.freeze({
  yawDelta: 0.13,
  pitchDelta: 0.07,
  centerYaw: 0.07,
  centerPitch: 0.045,
  holdFrames: 3,
  alignFrames: 8,
  captureFrames: 6,
  challengeTimeoutMs: 12_000,
  totalTimeoutMs: 120_000,
  minFaceSize: 0.2,
  maxFaceSize: 0.7,
  /** Khuôn mặt đầu phiên và lúc chụp phải là cùng một người */
  sameIdentityMax: 0.5,
});

/** Trộn ngẫu nhiên thứ tự thử thách — chống phát lại video quay sẵn */
const shuffle = (items) => {
  const arr = [...items];
  const rand = new Uint32Array(arr.length);
  crypto.getRandomValues(rand);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = rand[i] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
};

/** Đọc hướng dẫn bằng giọng tiếng Việt (nếu máy có giọng vi-VN) */
const speak = (text) => {
  const synth = window.speechSynthesis;
  if (!synth) return;
  const voice = synth.getVoices().find((v) => v.lang?.toLowerCase().startsWith('vi'));
  if (!voice) return;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 1.05;
  synth.speak(utterance);
};

const cameraError = (error) => {
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return t.errors.denied;
    case 'NotFoundError':
    case 'OverconstrainedError':
      return t.errors.notFound;
    case 'NotReadableError':
    case 'AbortError':
      return t.errors.busy;
    default:
      return t.errors.generic;
  }
};

/**
 * Máy trạng thái của một phiên quét: align → (challenge → recenter) × 4 → capture.
 * Mỗi khung hình: đúng 1 khuôn mặt, đúng vị trí/kích thước; thử thách phải giữ đủ N khung liên tiếp, có giới hạn thời gian.
 */
class LivenessSession {
  constructor({ video, cardDescriptor, onUpdate, onSpeak, onFinish, onFail }) {
    Object.assign(this, { video, cardDescriptor, onUpdate, onSpeak, onFinish, onFail });
    this.order = shuffle(EKYC_CHALLENGES);
    this.index = 0;
    this.done = [];
    this.samples = [];
    this.hold = 0;
    this.phase = 'align';
    this.running = false;
    this.startedAt = performance.now();
    this.phaseStartedAt = this.startedAt;
  }

  start() {
    this.running = true;
    this.onUpdate({ phase: 'align', order: this.order, done: [], direction: null, instruction: t.align, hint: '', tone: 'neutral', timeLeft: null });
    this.onSpeak(t.align);
    this.tick();
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  async tick() {
    if (!this.running) return;
    if (this.video.readyState >= 2) {
      try {
        const faces = await detectLiveFaces(this.video);
        if (this.running) await this.handle(faces);
      } catch (error) {
        console.error('[eKYC] Lỗi nhận diện khung hình', error);
      }
    }
    if (this.running) this.timer = setTimeout(() => this.tick(), 40);
  }

  hint(text, tone = 'warning') {
    this.onUpdate({ hint: text, tone });
  }

  fail(message) {
    this.stop();
    this.onFail(message);
  }

  async handle(faces) {
    const now = performance.now();
    if (now - this.startedAt > CFG.totalTimeoutMs) return this.fail(t.totalTimeout);
    if (faces.length === 0) {
      this.hold = 0;
      return this.hint(t.noFace);
    }
    if (faces.length > 1) {
      this.hold = 0;
      return this.hint(t.manyFaces, 'danger');
    }
    const { detection, landmarks } = faces[0];
    const { box } = detection;
    const vw = this.video.videoWidth || 1;
    const vh = this.video.videoHeight || 1;
    const frame = {
      size: box.width / vw,
      centered: Math.abs((box.x + box.width / 2) / vw - 0.5) < 0.17 && Math.abs((box.y + box.height / 2) / vh - 0.5) < 0.2,
      pose: headPose(landmarks),
    };
    switch (this.phase) {
      case 'align':
        return this.align(frame);
      case 'challenge':
        return this.challenge(frame, now);
      case 'recenter':
        return this.recenter(frame, now);
      case 'capture':
        return this.capture(frame);
      default:
        return undefined;
    }
  }

  framingProblem({ size, centered }) {
    if (!centered) return t.center;
    if (size < CFG.minFaceSize) return t.closer;
    if (size > CFG.maxFaceSize) return t.farther;
    return '';
  }

  delta({ pose }) {
    return { dy: pose.yaw - this.baseline.yaw, dp: pose.pitch - this.baseline.pitch };
  }

  isCentered(frame) {
    const { dy, dp } = this.delta(frame);
    return Math.abs(dy) < CFG.centerYaw && Math.abs(dp) < CFG.centerPitch;
  }

  async align(frame) {
    const problem = this.framingProblem(frame) || (Math.abs(frame.pose.yaw - 0.5) > 0.12 ? t.lookStraight : '');
    if (problem) {
      this.samples = [];
      return this.hint(problem);
    }
    this.samples.push(frame.pose);
    this.onUpdate({ hint: t.hold, tone: 'success', timeLeft: this.samples.length / CFG.alignFrames });
    if (this.samples.length < CFG.alignFrames) return undefined;

    const avg = (key) => this.samples.reduce((sum, p) => sum + p[key], 0) / this.samples.length;
    this.baseline = { yaw: avg('yaw'), pitch: avg('pitch') };
    this.startDescriptor = await describeFace(this.video);
    if (!this.startDescriptor) {
      this.samples = [];
      return undefined;
    }
    return this.nextChallenge();
  }

  nextChallenge() {
    const dir = this.order[this.index];
    this.phase = 'challenge';
    this.hold = 0;
    this.phaseStartedAt = performance.now();
    this.onUpdate({ phase: 'challenge', direction: dir, instruction: t.directions[dir], hint: '', tone: 'neutral', timeLeft: 1 });
    this.onSpeak(t.directions[dir]);
  }

  challenge(frame, now) {
    const dir = this.order[this.index];
    const elapsed = now - this.phaseStartedAt;
    if (elapsed > CFG.challengeTimeoutMs) return this.fail(t.timeout(t.directions[dir].toLowerCase()));
    if (frame.size < CFG.minFaceSize * 0.7) return this.hint(t.closer);

    const { dy, dp } = this.delta(frame);
    const met = { left: dy > CFG.yawDelta, right: dy < -CFG.yawDelta, up: dp < -CFG.pitchDelta, down: dp > CFG.pitchDelta }[dir];
    const opposite = { left: dy < -CFG.yawDelta, right: dy > CFG.yawDelta, up: dp > CFG.pitchDelta, down: dp < -CFG.pitchDelta }[dir];
    const timeLeft = 1 - elapsed / CFG.challengeTimeoutMs;
    if (opposite) {
      this.hold = 0;
      return this.onUpdate({ hint: t.wrongWay, tone: 'danger', timeLeft });
    }
    this.hold = met ? this.hold + 1 : 0;
    this.onUpdate({ hint: met ? t.good : '', tone: met ? 'success' : 'neutral', timeLeft });
    if (this.hold < CFG.holdFrames) return undefined;

    this.done.push(dir);
    this.index += 1;
    this.phase = 'recenter';
    this.hold = 0;
    this.phaseStartedAt = now;
    this.onUpdate({ done: [...this.done], direction: null, instruction: t.recenter, hint: '', tone: 'success', timeLeft: null });
    this.onSpeak(t.recenter);
    return undefined;
  }

  recenter(frame, now) {
    if (now - this.phaseStartedAt > CFG.challengeTimeoutMs) return this.fail(t.timeout(t.lookStraight.toLowerCase()));
    this.hold = this.isCentered(frame) ? this.hold + 1 : 0;
    if (this.hold < CFG.holdFrames) return undefined;
    if (this.index < this.order.length) return this.nextChallenge();

    this.phase = 'capture';
    this.hold = 0;
    this.onUpdate({ phase: 'capture', direction: null, instruction: t.capture, hint: '', tone: 'neutral', timeLeft: null });
    this.onSpeak(t.capture);
    return undefined;
  }

  async capture(frame) {
    const problem = this.framingProblem(frame) || (this.isCentered(frame) ? '' : t.lookStraight);
    if (problem) {
      this.hold = 0;
      return this.hint(problem);
    }
    this.hold += 1;
    this.onUpdate({ hint: t.hold, tone: 'success', timeLeft: this.hold / CFG.captureFrames });
    if (this.hold < CFG.captureFrames) return undefined;

    this.phase = 'processing';
    this.onUpdate({ phase: 'processing', instruction: t.processing, hint: '', timeLeft: null });
    const canvas = snapshotVideo(this.video);
    const descriptor = await describeFace(canvas);
    if (!descriptor) {
      this.phase = 'capture';
      this.hold = 0;
      return undefined;
    }
    if (faceDistance(descriptor, this.startDescriptor) > CFG.sameIdentityMax) return this.fail(t.identityChanged);

    const distance = faceDistance(descriptor, this.cardDescriptor);
    this.stop();
    return this.onFinish({
      canvas,
      distance,
      matched: distance <= FACE_MAX_DISTANCE,
      challenges: [...this.done],
      livenessPassed: this.done.length === EKYC_CHALLENGES.length,
      completedAt: new Date().toISOString(),
    });
  }
}

/**
 * Hộp thoại quét khuôn mặt bằng webcam: hướng dẫn quay trái / phải / ngẩng / cúi theo thứ tự ngẫu nhiên,
 * kiểm tra người thật, chụp ảnh chính diện rồi so khớp với ảnh chân dung trên CCCD.
 *
 * @param {object} props
 * @param {Float32Array} props.cardDescriptor   Vector đặc trưng ảnh chân dung trên CCCD
 * @param {(result: object) => Promise<void>} props.onComplete  Nhận { canvas, distance, matched, challenges, livenessPassed, completedAt }
 * @param {() => void} props.onClose
 */
export default function LivenessScanner({ cardDescriptor, onComplete, onClose }) {
  const titleId = useId();
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const sessionRef = useRef(null);
  const closeRef = useRef(null);
  const [voice, setVoice] = useState(() => Boolean(window.speechSynthesis));
  const voiceRef = useRef(voice);
  const [ui, setUi] = useState({ phase: 'loading', instruction: t.loading, order: [], done: [] });
  const [result, setResult] = useState(null);

  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  voiceRef.current = voice;
  const update = useCallback((patch) => setUi((prev) => ({ ...prev, ...patch })), []);
  const say = useCallback((text) => voiceRef.current && speak(text), []);

  const runIdRef = useRef(0);

  const stopAll = useCallback(() => {
    runIdRef.current += 1; // huỷ lần start() đang chạy dở
    sessionRef.current?.stop();
    sessionRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  const finish = useCallback(
    async (outcome) => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      update({ phase: 'uploading', instruction: t.uploading, direction: null, hint: '' });
      try {
        await onCompleteRef.current(outcome);
        setResult({ ...outcome, photoUrl: outcome.canvas.toDataURL('image/jpeg', 0.85) });
        update({ phase: outcome.matched ? 'success' : 'mismatch', instruction: outcome.matched ? t.success : t.mismatch });
        say(outcome.matched ? t.success : t.mismatch);
      } catch {
        update({ phase: 'failed', error: t.errors.upload });
      }
    },
    [say, update],
  );

  const start = useCallback(async () => {
    stopAll();
    const runId = runIdRef.current;
    const cancelled = () => runId !== runIdRef.current;
    setResult(null);
    update({ phase: 'loading', instruction: t.loading, error: '', hint: '', done: [], order: [], direction: null, tone: 'neutral', timeLeft: null });
    try {
      await loadFaceApi();
    } catch {
      if (!cancelled()) update({ phase: 'failed', error: t.errors.models });
      return;
    }
    if (cancelled()) return;
    update({ phase: 'camera', instruction: t.camera });
    if (!navigator.mediaDevices?.getUserMedia) {
      update({ phase: 'failed', error: t.errors.unsupported });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false,
      });
      if (cancelled()) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play();
    } catch (error) {
      if (!cancelled()) update({ phase: 'failed', error: cameraError(error) });
      return;
    }
    if (cancelled()) return;
    const session = new LivenessSession({
      video: videoRef.current,
      cardDescriptor,
      onUpdate: update,
      onSpeak: say,
      onFinish: finish,
      onFail: (message) => {
        update({ phase: 'failed', error: message, direction: null, hint: '' });
        say(message);
      },
    });
    sessionRef.current = session;
    session.start();
  }, [cardDescriptor, finish, say, stopAll, update]);

  useEffect(() => {
    start();
    closeRef.current?.focus();
    return stopAll;
  }, [start, stopAll]);

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.classList.add('overflow-hidden');
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.classList.remove('overflow-hidden');
    };
  }, [onClose]);

  const live = ['align', 'challenge', 'recenter', 'capture'].includes(ui.phase);
  const busy = ['loading', 'camera', 'processing', 'uploading'].includes(ui.phase);
  const showResult = ['success', 'mismatch'].includes(ui.phase);

  return createPortal(
    <div className="ekyc-overlay" role="dialog" aria-modal="true" aria-labelledby={titleId}>
      <div className="ekyc-scanner card shadow-lg">
        <div className="card-header bg-body d-flex align-items-center gap-2">
          <h2 id={titleId} className="h6 fw-bold mb-0 me-auto">
            <i className="bi bi-person-bounding-box me-2" aria-hidden="true" />
            {t.title}
          </h2>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={() => {
              setVoice((v) => !v);
              window.speechSynthesis?.cancel();
            }}
            aria-pressed={voice}
            aria-label={voice ? t.voiceOn : t.voiceOff}
            title={voice ? t.voiceOn : t.voiceOff}
          >
            <i className={`bi ${voice ? 'bi-volume-up' : 'bi-volume-mute'}`} aria-hidden="true" />
          </button>
          <button ref={closeRef} type="button" className="btn-close" aria-label={t.close} onClick={onClose} />
        </div>

        <div className="card-body">
          <div className={`ekyc-stage tone-${ui.tone ?? 'neutral'}`}>
            {showResult && result && <img className="ekyc-video is-mirrored" src={result.photoUrl} alt="" />}
            <video ref={videoRef} className={`ekyc-video is-mirrored ${showResult ? 'd-none' : ''}`} playsInline muted />

            <div className="ekyc-oval" aria-hidden="true" />
            {ui.direction && (
              <div className={`ekyc-arrow ekyc-arrow-${ui.direction}`} aria-hidden="true">
                <i className={`bi ${ICONS[ui.direction]}`} />
              </div>
            )}
            {busy && (
              <div className="ekyc-stage-busy">
                <span className="spinner-border text-light" aria-hidden="true" />
              </div>
            )}
            {live && ui.timeLeft != null && (
              <div className="ekyc-timer" aria-hidden="true">
                <div style={{ width: `${Math.max(0, Math.min(1, ui.timeLeft)) * 100}%` }} />
              </div>
            )}
          </div>

          <div className="text-center mt-3" aria-live="polite">
            <div className={`ekyc-instruction ${ui.phase === 'mismatch' ? 'text-danger' : ui.phase === 'success' ? 'text-success' : ''}`}>
              {ui.phase === 'success' && <i className="bi bi-patch-check-fill me-2" aria-hidden="true" />}
              {ui.phase !== 'failed' && ui.instruction}
            </div>
            {live && <div className={`ekyc-hint text-${ui.tone === 'neutral' ? 'body-secondary' : ui.tone}`}>{ui.hint || ' '}</div>}
            {showResult && result && (
              <div className="small text-body-secondary mt-1">{vi.ekyc.faceSimilarity(similarity(result.distance))}</div>
            )}
          </div>

          {ui.order.length > 0 && !showResult && (
            <ol className="ekyc-challenges" aria-label={vi.ekyc.faceChallenges}>
              {ui.order.map((dir) => {
                const isDone = ui.done.includes(dir);
                const isCurrent = ui.direction === dir;
                return (
                  <li key={dir} className={`${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}>
                    <i className={`bi ${isDone ? 'bi-check-lg' : ICONS[dir]}`} aria-hidden="true" />
                    {t.directionShort[dir]}
                    {isDone && <span className="visually-hidden"> ✓</span>}
                  </li>
                );
              })}
            </ol>
          )}

          {ui.phase === 'align' && (
            <ul className="small text-body-secondary mb-0 mt-3">
              {t.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          )}

          {ui.phase === 'failed' && (
            <div className="alert alert-danger d-flex align-items-start gap-2 mt-3 mb-0" role="alert">
              <i className="bi bi-exclamation-triangle-fill" aria-hidden="true" />
              <span>{ui.error}</span>
            </div>
          )}
        </div>

        <div className="card-footer bg-body d-flex justify-content-end gap-2">
          {['failed', 'mismatch'].includes(ui.phase) && (
            <button type="button" className="btn btn-primary" onClick={start}>
              <i className="bi bi-arrow-repeat me-1" aria-hidden="true" />
              {t.retry}
            </button>
          )}
          {ui.phase === 'success' ? (
            <button type="button" className="btn btn-success" onClick={onClose}>
              <i className="bi bi-check-lg me-1" aria-hidden="true" />
              {t.done}
            </button>
          ) : (
            <button type="button" className="btn btn-outline-secondary" onClick={onClose}>
              {t.close}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
