// 숨겨진 탭에서도 시간이 늦어지지 않도록 Worker에서 신호를 보낸다.
setInterval(() => postMessage(0), 250);
