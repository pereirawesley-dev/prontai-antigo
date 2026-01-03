// sw.js - Service Worker do Prontai
const CACHE_NAME = 'prontai-v1';

// Arquivos vitais que queremos cachear imediatamente
const ASSETS_TO_CACHE = [
    '/',
    '/index.php',
    '/assets/css/style.css',
    '/assets/js/app.js',
    '/assets/js/auth.js',
    '/assets/js/admin.js',
    '/assets/js/media.js',
    '/assets/js/editor.js',
    '/assets/js/public.js',
    '/assets/favicon.png',
    // Adicione seus ícones PWA aqui se já tiver criado
    // '/assets/icon-192.png',
    // '/assets/icon-512.png',
    // Fontes externas (opcional, melhora muito a performance)
    'https://unpkg.com/@phosphor-icons/web',
    'https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.0.8/purify.min.js'
];

// 1. Instalação: Baixa e salva os arquivos vitais
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            console.log('[SW] Caching App Shell');
            return cache.addAll(ASSETS_TO_CACHE);
        })
    );
    self.skipWaiting(); // Ativa imediatamente, não espera fechar a aba
});

// 2. Ativação: Limpa caches antigos se mudarmos a versão (v1 -> v2)
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keyList) => {
            return Promise.all(keyList.map((key) => {
                if (key !== CACHE_NAME) {
                    console.log('[SW] Removendo cache antigo', key);
                    return caches.delete(key);
                }
            }));
        })
    );
    return self.clients.claim();
});

// 3. Interceptação de Pedidos (Fetch)
self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // ESTRATÉGIA A: Network Only (Nunca cacheia API)
    // Se for uma chamada para a API ou Admin, vai direto para a internet
    if (url.pathname.includes('api.php') || url.pathname.includes('card.php')) {
        return; // O navegador cuida do fetch normal
    }

    // ESTRATÉGIA B: Stale-While-Revalidate (Para arquivos estáticos)
    // 1. Entrega o que tem no cache (super rápido)
    // 2. Vai na internet buscar uma versão nova
    // 3. Atualiza o cache para a próxima vez
    event.respondWith(
        caches.match(event.request).then((cachedResponse) => {
            const fetchPromise = fetch(event.request).then((networkResponse) => {
                // Se a resposta for válida, atualiza o cache
                if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                    const responseToCache = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseToCache);
                    });
                }
                return networkResponse;
            }).catch(() => {
                // Se estiver offline e não tiver cache, falha silenciosamente ou mostra página offline
            });

            // Retorna o cache se existir, senão espera a rede
            return cachedResponse || fetchPromise;
        })
    );
});