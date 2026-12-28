// 게임을 시작하기 전에 막히는 곳을 알려 준다: 앱 안 브라우저, 지원하지 않는 브라우저, 카메라 거절
const ua = navigator.userAgent, apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
const kakao = /KAKAOTALK/i.test(ua), line = /\bLine\//i.test(ua);
const inApp = kakao || line || /NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|DaumApps|everytimeApp|; wv\)/i.test(ua);
const simd = () => { try { return WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])); } catch { return false; } };
const webgl = () => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } };
const able = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.Worker && window.OffscreenCanvas && window.DecompressionStream && simd() && webgl());
const better = apple ? 'Safari' : 'Chrome';
let found;
/** 막히는 이유가 있으면 안내할 말을, 없으면 null을 돌려준다. */
export function obstacle() {
  if (found !== undefined) return found;
  if (inApp) return found = { title: '기본 브라우저에서 열어 주세요', text: `지금은 ${kakao ? '카카오톡' : line ? '라인' : '다른 앱'} 안에서 열려 있어 카메라가 켜지지 않을 수 있습니다.\n${kakao || line || android ? '버튼이 듣지 않으면 주소를' : '주소를'} 복사해 ${better} 주소창에 붙여 넣어 주세요.`, outside: kakao || line || android, anyway: able() };
  if (!able()) return found = { title: '이 브라우저에서는 할 수 없습니다', text: `카메라나 손 인식에 필요한 기능이 없습니다. ${better}를 최신으로 업데이트한 뒤 주소를 붙여 넣어 열어 주세요.`, outside: false, anyway: false };
  if (!matchMedia('(any-pointer:coarse)').matches) return found = { title: '폰으로 열어 주세요', text: '폰 뒤쪽 카메라로 내 손을 비추며 하는 게임입니다. 주소를 폰으로 보내 열면 됩니다.', outside: false, anyway: true };
  return found = null;
}
export function openOutside() {
  const here = location.href.split('#')[0];
  if (kakao) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(here);
  else if (line) { const u = new URL(here); u.searchParams.set('openExternalBrowser', '1'); location.href = u.href; }
  else location.href = `intent://${here.replace(/^https?:\/\//, '')}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`;
}
export async function copyAddress() {
  const here = location.href.split('#')[0]; try { await navigator.clipboard.writeText(here); return true; } catch {}
  const t = Object.assign(document.createElement('textarea'), { value: here, readOnly: true }); t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {} t.remove(); return ok;
}
/** 카메라를 열지 못한 이유별 안내 */
export function cameraHelp(e) {
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') return '카메라가 꺼져 있습니다. ' + (apple ? '주소창의 페이지 메뉴에서 웹사이트 설정을 열어 카메라를 허용한 뒤 다시 눌러 주세요.' : '주소창 왼쪽 아이콘을 눌러 권한에서 카메라를 허용한 뒤 다시 눌러 주세요.');
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return '카메라를 찾지 못했습니다.';
  if (e.name === 'NotReadableError' || e.name === 'AbortError') return '다른 앱이 카메라를 쓰고 있는 것 같습니다. 그 앱을 닫고 다시 눌러 주세요.';
  if (e.name === 'NoCameraApi') return `이 브라우저에서는 카메라를 쓸 수 없습니다. ${better}에서 열어 주세요.`;
  return '';
}
