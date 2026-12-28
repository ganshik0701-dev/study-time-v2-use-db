let audio: AudioContext | null = null;

/** 브라우저 정책 때문에 버튼을 누를 때 미리 준비해야 한다. */
export function prepareSound() {
  try {
    audio ??= new AudioContext();
    void audio.resume();
  } catch {
    audio = null;
  }
}

// v1의 알림음: 공부 끝 E5-G#5-B5, 휴식 끝 C5-E5-G5
const NOTES = { focus: [659.25, 830.61, 987.77], break: [523.25, 659.25, 783.99] };

function playChime(phase: 'focus' | 'break') {
  if (!audio) return;
  const ctx = audio;
  NOTES[phase].forEach((freq, i) => {
    const at = ctx.currentTime + i * 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.18, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.6);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.6);
  });
}

export function notificationState(): NotificationPermission | 'unsupported' {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

export async function askNotification() {
  if (notificationState() === 'default') await Notification.requestPermission();
  return notificationState();
}

export function alertEnd(
  phase: 'focus' | 'break',
  options: { id: string; name: string | null; sound: boolean; notify: boolean },
) {
  const ring = () => {
    if (options.sound) playChime(phase);
    if (options.notify && notificationState() === 'granted') {
      try {
        new Notification(phase === 'focus' ? '카드 한 장을 쌓았어요' : '휴식이 끝났어요', {
          body: phase === 'focus' ? `${options.name ?? '공부'} 끝. 잠깐 쉬어요.` : '다음 카드를 시작해 보세요.',
          icon: '/icon-192.png',
          tag: `st2-${options.id}-${phase}`,
        });
      } catch {
        // 일부 모바일 브라우저는 이 방식을 지원하지 않는다.
      }
    }
  };
  // 여러 탭이 동시에 끝을 알아채도 한 탭에서만 알린다.
  if (!navigator.locks) return ring();
  void navigator.locks.request(`st2.ring.${options.id}.${phase}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    ring();
    await new Promise((r) => setTimeout(r, 3000));
  });
}
