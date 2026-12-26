/// <reference lib="webworker" />
import {
  type OfflineMessage,
  OfflineStore,
  type PublishedFile,
} from '@infrastructure/offline/OfflineStore';

declare const self: ServiceWorkerGlobalScope & {
  /** A montagem troca isto pela lista de todos os arquivos publicados. */
  readonly __WB_MANIFEST: readonly PublishedFile[];
};

const store = new OfflineStore(
  self.__WB_MANIFEST,
  self.registration.scope,
  self.caches,
  (request) => fetch(request),
);

self.addEventListener('install', (event) => {
  event.waitUntil(store.installCore());
});

self.addEventListener('activate', (event) => {
  // Assumir a página já aberta: assim o primeiro mundo é guardado na primeira visita.
  event.waitUntil(store.removeOld().then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  const response = store.respond(event.request);
  if (response) event.respondWith(response);
});

self.addEventListener('message', (event) => {
  const message = event.data as OfflineMessage;
  switch (message.type) {
    case 'keep_world':
      event.waitUntil(store.keepWorld(message.world, message.audio));
      break;
    case 'activate':
      event.waitUntil(self.skipWaiting());
      break;
  }
});
