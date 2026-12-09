// Service worker mínimo: o jogo é online, então tudo vem sempre do servidor (sem cache),
// assim cada atualização que você manda pro GitHub já aparece no APK.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{e.respondWith(fetch(e.request))});
