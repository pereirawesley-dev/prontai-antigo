// assets/js/public.js
// Versão Final Auditada 1.5 (Com Encurtador Inteligente)

// --- CONSTANTES E ESTADO ---
let publicPrompts = [];
let publicBlog = [];
let publicOffset = 0;
const publicLimit = 12;
let publicSeed = Math.floor(Math.random() * 100000);
let currentPromptViewId = null;
let activePublicTag = '';
let activeBlogTag = '';
let searchTimeout;
let currentRating = 0;
let promptToSaveId = null;

// --- UTILITÁRIOS GLOBAIS ---

window.copyPrompt = async function(id, text, btn) {
    try {
        await navigator.clipboard.writeText(text);
        const originalHTML = btn.innerHTML;
        const isIconOnly = btn.classList.contains('btn-copy-sm') === false; 
        
        if (isIconOnly) {
             btn.innerHTML = '<i class="ph ph-check" style="color:var(--success)"></i>';
        } else {
             btn.innerHTML = '<i class="ph ph-check"></i> Copiado!';
             btn.style.color = 'var(--success)';
             btn.style.borderColor = 'var(--success)';
        }

        setTimeout(() => {
            btn.innerHTML = originalHTML;
            btn.style.color = '';
            btn.style.borderColor = '';
        }, 2000);
        
        if(id) fetch(`${API_URL}?action=increment_usage`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({id}) });
    } catch (err) { 
        if(typeof Sonner !== 'undefined') Sonner.notify('Erro ao copiar.', 'error'); 
    }
};

window.toggleSave = async function(promptId, btn) {
    // Verifica login
    if (!window.currentUser || !window.currentUser.logged_in) { 
        window.openAuthModal('login'); 
        return; 
    }

    try {
        btn.disabled = true; 
        
        // Faz a requisição
        const res = await fetch(`${API_URL}?action=toggle_save`, {
            method: 'POST',
            headers: { 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({prompt_id: promptId})
        });
        
        const data = await res.json();
        const icon = btn.querySelector('i');

        if (data.status === 'saved') {
            // --- CENÁRIO: SALVOU ---
            btn.classList.add('liked'); 
            if(icon) icon.className = 'ph-fill ph-bookmark-simple';
            
            // Correção aqui (sem o 'I' no final)
            btn.setAttribute('aria-label', 'Remover dos favoritos');

            if(typeof userSavedIds !== 'undefined') userSavedIds.push(promptId);
            if(typeof Sonner !== 'undefined') Sonner.notify('Salvo em Geral!');
            
        } else {
            // --- CENÁRIO: REMOVEU ---
            btn.classList.remove('liked');
            if(icon) icon.className = 'ph ph-bookmark-simple';

            btn.setAttribute('aria-label', 'Salvar nos favoritos');

            if(typeof userSavedIds !== 'undefined') userSavedIds = userSavedIds.filter(id => id !== promptId);
            if(typeof Sonner !== 'undefined') Sonner.notify('Removido de Geral.');
        }

    } catch(e) { 
        console.error("Erro no toggleSave:", e); // Log para ajudar a debugar se acontecer de novo
        if(typeof Sonner !== 'undefined') Sonner.notify('Erro ao salvar.', 'error'); 
    } finally { 
        btn.disabled = false; 
    }
};

// --- ROTEAMENTO (ROUTER) ---
window.handleInitialRouting = function() {
    let path = window.location.pathname.replace(/\/$/, "") || "/";

    if (path.startsWith('/dashboard')) {
        if (!window.currentUser || !window.currentUser.logged_in) {
            // Adicionado 'false' aqui
            window.showPublicView('hero', false);
            window.openAuthModal('login');
            return;
        }
        if(typeof toggleDashboard === 'function') toggleDashboard(true);

        const dashRoutes = {
            '/dashboard/prompts':      'dash-prompts',
            '/dashboard/blog':         'dash-blog',
            '/dashboard/usuarios':     'dash-users',
            '/dashboard/meus-prompts': 'dash-my-prompts',
            '/dashboard/colecoes':     'dash-collections',
            '/dashboard/perfil':       'dash-profile',
            '/dashboard/biblioteca':   'dash-library'
        };

        const matchedKey = Object.keys(dashRoutes).find(key => path.includes(key));

        if (matchedKey && typeof showDashView === 'function') {
            // Adicionado 'false' aqui para evitar duplicar histórico na dash
            showDashView(dashRoutes[matchedKey], null, false);
            // history.replaceState(null, document.title, path); // Opcional, o false já resolve
        } else {
            if (typeof showDashView === 'function') {
                const isAdmin = window.currentUser.user && (window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin);
                showDashView('dash-home', null, false);
            }
        }
        return;
    }

    if (path.includes('/colecao/')) {
        const parts = path.split('/');
        const colId = parts.find(p => /^\d+$/.test(p));
        if (colId) { loadPublicCollection(colId); return; }
    }

    if (path.includes('/prompt/')) {
        const parts = path.split('/');
        const pId = parts.find(p => /^\d+$/.test(p));
        // Você já tinha 'false' aqui, mantive
        if (pId && typeof loadPromptView === 'function') { loadPromptView(pId, false); return; }
    }

    if (path.includes('/blog/artigo/')) {
        const slug = path.split('/blog/artigo/')[1];
        // Você já tinha 'false' aqui, mantive
        if (slug) { loadArticleView(null, false, slug); return; }
    }
    
    // --- AQUI ESTAVA O PROBLEMA ---
    // Adicionei ', false' em todas essas chamadas:
    if (path === '/blog')        { showPublicView('blog', false); return; }
    if (path === '/faq')         { showPublicView('faq', false); return; }
    if (path === '/termos')      { showPublicView('terms', false); return; }
    if (path === '/privacidade') { showPublicView('privacy', false); return; }
    if (path === '/diretrizes')  { showPublicView('guidelines', false); return; }
    
    // Home também precisa do false
    showPublicView('hero', false);
};

window.loadPublicCollection = async function(colId) {
    window.resetAllViews();
    const hero = document.getElementById('hero-section');
    if(hero) hero.classList.add('hidden');

    let container = document.getElementById('public-collection-view');
    if (!container) {
        container = document.createElement('section');
        container.id = 'public-collection-view';
        container.className = 'grid-section fade-in';
        document.querySelector('.main-layout-wrapper').appendChild(container);
    }
    
    container.classList.remove('hidden');
    container.innerHTML = '<div style="text-align:center; padding:80px;"><i class="ph ph-spinner ph-spin" style="font-size:2.5rem; color:var(--primary);"></i></div>';

    try {
        const res = await fetch(`${API_URL}?action=get_public_collection&id=${colId}`);
        const data = await res.json();

        if (!data.success) {
            container.innerHTML = `
                <div style="text-align:center; padding:80px; display:flex; flex-direction:column; align-items:center; gap:20px;">
                    <i class="ph ph-lock-key" style="font-size:3rem; color:var(--text-muted);"></i>
                    <h3>Conteúdo Indisponível</h3>
                    <p style="color:var(--text-muted);">Esta coleção é privada ou não existe.</p>
                    <button class="btn-primary" onclick="showPublicView('hero')">Voltar ao Início</button>
                </div>`;
            return;
        }

        const col = data.data.collection;
        const items = data.data.items;

        container.innerHTML = `
            <div class="collection-public-header" style="text-align:center; margin-bottom:50px; padding: 40px 20px; background: linear-gradient(180deg, var(--bg-card) 0%, transparent 100%); border-radius: 20px;">
                <span class="badge cat" style="background: var(--primary); color: white; margin-bottom: 15px; display: inline-block;">Coleção Pública</span>
                <h1 style="font-size: 2.8rem; margin: 10px 0; letter-spacing: -1px;">${window.escapeHtml(col.name)}</h1>
                <p style="color:var(--text-muted); font-size: 1.1rem;">
                    Curadoria selecionada por <strong style="color:var(--text-main);">${window.escapeHtml(col.author)}</strong>
                </p>
                <div style="margin-top: 20px; font-size: 0.9rem; color: var(--text-muted);">
                    <i class="ph-fill ph-cards"></i> ${items.length} Prompts selecionados
                </div>
            </div>
            <div class="prompt-grid" id="public-col-grid"></div>
        `;

        const grid = document.getElementById('public-col-grid');
        if (items.length === 0) {
            grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; color: var(--text-muted);">Esta coleção está vazia.</div>`;
            return;
        }

        items.forEach(prompt => {
            const card = document.createElement('div');
            card.className = 'prompt-card';
            card.innerHTML = `
                <div class="card-header">
                    <span class="badge cat">${window.escapeHtml(prompt.tag || 'Geral')}</span>
                    ${prompt.status === 'approved' ? '<span class="badge verified"><i class="ph-fill ph-check-circle"></i></span>' : ''}
                </div>
                <div class="card-body">
                    <h3>${window.escapeHtml(prompt.title)}</h3>
                    <p>${window.escapeHtml(prompt.description || prompt.content.substring(0, 100) + '...')}</p>
                </div>
                <div class="card-footer">
                    <span class="author"><i class="ph ph-user"></i> ${window.escapeHtml(prompt.author || 'Anon')}</span>
                    <button class="btn-icon" onclick="loadPromptView(${prompt.id})"><i class="ph-bold ph-arrow-right"></i></button>
                </div>
            `;
            grid.appendChild(card);
        });

    } catch (e) {
        console.error(e);
        container.innerHTML = '<div style="text-align:center; padding:40px;">Erro ao carregar coleção.</div>';
    }
};

window.showPublicView = function(viewName, pushState = true) {
    // ============================================================
    // 1. TROCA DE CONTAINERS PRINCIPAIS (A Correção Real)
    // ============================================================
    
    // Esconde o Container do Dashboard
    const dashContainer = document.getElementById('dashboard-container');
    if (dashContainer) {
        dashContainer.classList.add('hidden');
        // Força bruta para garantir que saia do fluxo
        dashContainer.style.display = 'none'; 
    }

    // Mostra o Container Público (A Home/Site)
    const publicContainer = document.getElementById('public-container');
    if (publicContainer) {
        publicContainer.classList.remove('hidden');
        publicContainer.style.removeProperty('display'); // Remove qualquer display:none residual
    }

    // ============================================================
    // 2. LIMPEZA DE ESTADOS (Scroll e Menus)
    // ============================================================

    // Destrava o Scroll (Essencial ao voltar do Dash)
    document.body.style.overflow = '';      
    document.body.style.overflowY = 'auto'; 

    // Fecha Sidebar Admin (se estiver aberta)
    const sidebar = document.getElementById('main-sidebar');
    const overlay = document.querySelector('.sidebar-overlay');
    if (sidebar) sidebar.classList.remove('active');
    if (overlay) overlay.classList.remove('active');

    // Fecha Sidebar Pública (se estiver aberta)
    const pubSidebar = document.querySelector('.public-sidebar');
    const offOverlays = document.querySelectorAll('.offcanvas-overlay');
    if(pubSidebar) pubSidebar.classList.remove('active');
    offOverlays.forEach(o => o.classList.remove('active'));

    // ============================================================
    // 3. ROTEAMENTO DE CONTEÚDO
    // ============================================================

    window.resetAllViews(); // Oculta todas as seções internas primeiro

    let title = "Prontai | Prompts Inteligentes";
    
    // Mapeamento de Views
    if (viewName === 'hero') {
        const hero = document.getElementById('hero-section');
        const prompts = document.getElementById('prompts-section');
        if (hero) hero.classList.remove('hidden');
        if (prompts) prompts.classList.remove('hidden');
    }
    else if (viewName === 'blog') {
        const blog = document.getElementById('blog-section');
        if (blog) blog.classList.remove('hidden');
        title = "Blog | Prontai";
        // Recarrega blog se necessário
        if(typeof window.loadPublicBlog === 'function') window.loadPublicBlog();
    }
    else if (viewName === 'faq') {
        document.getElementById('faq-section')?.classList.remove('hidden');
        title = "Perguntas Frequentes | Prontai";
    }
    else if (viewName === 'collections') {
        document.getElementById('collections-public-section')?.classList.remove('hidden');
        title = "Minhas Coleções | Prontai";
        if(typeof loadPublicCollectionsView === 'function') window.loadPublicCollectionsView();
    }
    else if (viewName === 'terms') {
        document.getElementById('terms-section')?.classList.remove('hidden');
        title = "Termos de Uso | Prontai";
    }
    else if (viewName === 'privacy') {
        document.getElementById('privacy-section')?.classList.remove('hidden');
        title = "Política de Privacidade | Prontai";
    }
    else if (viewName === 'guidelines') {
        document.getElementById('guidelines-section')?.classList.remove('hidden');
        title = "Diretrizes da Comunidade | Prontai";
    }

    // Atualiza Título
    document.title = title;

    // Atualiza URL
    if (pushState) {
        const routes = {
            'hero': '/', 'blog': '/blog', 'faq': '/faq', 'collections': '/colecoes',
            'terms': '/termos', 'privacy': '/privacidade', 'guidelines': '/diretrizes'
        };
        if(routes[viewName]) {
            window.history.pushState({}, '', routes[viewName]);
        }
    }

    // Reseta menu ativo no topo
    document.querySelectorAll('.nav-links .nav-link').forEach(link => link.classList.remove('active'));
    
    // Volta ao topo da página
    window.scrollTo(0, 0);
};

window.resetAllViews = function() {
    const sections = [
        'hero-section', 'prompts-section', 'blog-section', 'collections-public-section', 
        'article-view-section', 'prompt-view-section', 'faq-section', 'terms-section', 
        'privacy-section', 'guidelines-section', 'public-collection-view'
    ];
    sections.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.add('hidden');
    });
    currentPromptViewId = null;
    window.scrollTo(0,0);
};

// --- HOME PÚBLICA (PROMPTS) ---

window.fetchTags = async function() {
    try {
        const res = await fetch(`${API_URL}?action=get_tags`);
        const tags = await res.json();
        
        const publicContainer = document.querySelector('#hero-section .tags-container');
        if(publicContainer) {
            let html = `<button class="tag-pill ${activePublicTag === '' ? 'active' : ''}" onclick="filterPublicTag('', this)">Todos</button>`;
            tags.forEach(tag => {
                const isActive = activePublicTag === tag ? 'active' : '';
                const tagSafe = decodeHtmlEntities(tag).replace(/'/g, "\\'"); 
                html += `<button class="tag-pill ${isActive}" onclick="filterPublicTag('${tagSafe}', this)">${escapeHtml(tag)}</button>`;
            });
            publicContainer.innerHTML = html;
        }

        const dashContainer = document.querySelector('#dash-prompts .tags-list-container');
        if(dashContainer) {
            let html = `<button class="tag-pill ${typeof activeDashTag !== 'undefined' && activeDashTag === '' ? 'active' : ''}" onclick="filterDashTag('', this)" style="border-style: dashed;">Todos</button>`;
            tags.forEach(tag => {
                const isActive = typeof activeDashTag !== 'undefined' && activeDashTag === tag ? 'active' : '';
                html += `<button class="tag-pill ${isActive}" onclick="filterDashTag('${escapeHtml(tag)}', this)">${escapeHtml(tag)}</button>`;
            });
            dashContainer.innerHTML = html;
        }

        const editorSelect = document.getElementById('prompt-tag');
        if(editorSelect) {
            const currentVal = editorSelect.value; 
            let options = `<option value="Geral">Geral</option>`;
            tags.forEach(tag => {
                if(tag !== 'Geral') options += `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`;
            });
            editorSelect.innerHTML = options;
            if(currentVal) editorSelect.value = currentVal;
        }
    } catch (e) { console.error("Erro tags:", e); }
};

window.renderSkeletonGrid = function(count) {
    const grid = document.getElementById('public-prompts-grid');
    if (!grid) return;
    
    let html = '';
    for(let i=0; i<count; i++) {
        html += `
        <div class="prompt-card skeleton-card">
            <div class="card-header-top">
                <div class="skeleton skeleton-header"></div>
            </div>
            <div style="margin-top:10px;">
                <div class="skeleton skeleton-title"></div>
                <div class="skeleton skeleton-text"></div>
                <div class="skeleton skeleton-text short"></div>
            </div>
            <div class="skeleton skeleton-footer"></div>
        </div>`;
    }
    // Se for append, adiciona ao final. Se não, substitui tudo.
    if(publicOffset === 0) grid.innerHTML = html;
    else grid.insertAdjacentHTML('beforeend', html);
};

window.loadPublicPrompts = async function(append = false) {
    if (!append) { 
        publicOffset = 0; 
        publicSeed = Math.floor(Math.random() * 100000); 
    }
    
    // 1. Renderiza Skeletons ANTES do fetch para segurar a altura
    // Só renderiza se não tiver prompts (primeira carga) ou se for carregar mais
    const grid = document.getElementById('public-prompts-grid');
    if (grid && (append || grid.children.length === 0)) {
        window.renderSkeletonGrid(publicLimit); 
    }

    const search = document.getElementById('public-search').value;
    const model = document.getElementById('public-model-filter') ? document.getElementById('public-model-filter').value : ''; 
    const sort = document.getElementById('public-sort-filter') ? document.getElementById('public-sort-filter').value : 'newest';

    const params = new URLSearchParams({
        action: 'prompts', limit: publicLimit, offset: publicOffset,
        search: search, tag: activePublicTag, model: model, sort: sort,
        status: 'approved', seed: publicSeed
    });

    try {
        const res = await fetch(`${API_URL}?${params.toString()}`);
        const data = await res.json();
        
        // Remove os skeletons antes de renderizar o real
        const skeletons = document.querySelectorAll('.skeleton-card');
        skeletons.forEach(el => el.remove());

        if (append) publicPrompts = [...publicPrompts, ...data.data];
        else publicPrompts = data.data;
        
        window.renderPublicPrompts(append);
        
        const loadMoreBtn = document.getElementById('load-more-public');
        if(loadMoreBtn) loadMoreBtn.classList.toggle('hidden', publicPrompts.length >= data.count);
        
        publicOffset += data.data.length;
    } catch (e) { 
        console.error(e); 
        // Remove skeletons em caso de erro para não ficar travado
        document.querySelectorAll('.skeleton-card').forEach(el => el.remove());
    }
};

window.renderPublicPrompts = function(append) {
    const grid = document.getElementById('public-prompts-grid');
    if (!grid) return;
    if (!append) grid.innerHTML = '';
    
    if (publicPrompts.length === 0 && !append) {
        grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">Nenhum prompt encontrado.</div>`;
        return;
    }

    // 1. Verificações de Acesso
    const isLoggedIn = (window.currentUser && window.currentUser.logged_in === true);
    
    // Lógica do Paywall (Mesma do loadPromptView)
    const FREE_LIMIT = 6;
    const currentViews = parseInt(localStorage.getItem('prontai_free_views') || '0');
    const isLimitReached = currentViews >= FREE_LIMIT;
    const remaining = Math.max(0, FREE_LIMIT - currentViews);

    const promptsToRender = append ? publicPrompts.slice(publicOffset) : publicPrompts;

    promptsToRender.forEach(p => {
        const isSaved = typeof userSavedIds !== 'undefined' && Array.isArray(userSavedIds) && userSavedIds.includes(p.id);
        let badgeHTML = p.is_admin != 1 ? `<span class="badge community" style="margin-bottom: 8px;">Comunidade</span>` : '';
        const originClass = p.is_admin == 1 ? 'origin-admin' : 'origin-community';
        const iconClass = isSaved ? 'ph-fill ph-bookmark-simple' : 'ph ph-bookmark-simple';
        const previewId = `pub-preview-${p.id}`; 
        
        let contentHTML = '';
        let footerActionsHTML = '';
        // Ação de clique no título/botão varia conforme o limite
        // Se logado OU tem créditos: abre o prompt. Se não: pede login.
        const actionOnClick = (isLoggedIn || !isLimitReached) ? `loadPromptView(${p.id})` : `window.openAuthModal('register')`;

        if (isLoggedIn) {
            // --- USUÁRIO LOGADO: Vê tudo liberado ---
            contentHTML = `<div class="prompt-preview" id="${previewId}" onclick="this.classList.toggle('expanded')">${DOMPurify.sanitize(p.content)}</div>`;
            
            footerActionsHTML = `
                <div style="display:flex; gap:8px; align-items:center;">
                    <button class="btn-icon-action" onclick="document.getElementById('${previewId}').classList.toggle('expanded')" title="Expandir"><i class="ph ph-arrows-out-simple"></i></button>
                    <button class="btn-copy-sm" onclick="copyPrompt(${p.id}, '${escapeHtml(p.content).replace(/'/g, "\\'")}', this)"><i class="ph ph-copy"></i> Copiar</button>
                </div>
            `;
        } else {
            // --- USUÁRIO VISITANTE: Conteúdo Blurrado (Proteção) ---
            
            // Define o texto do botão baseado no limite
            let btnLabel = '';
            let btnIcon = '';
            
            if (isLimitReached) {
                btnLabel = 'Cadastre-se para ver';
                btnIcon = 'ph-lock-key';
            } else {
                btnLabel = `Ver Grátis (${remaining} restam)`;
                btnIcon = 'ph-eye';
            }

            // AQUI ESTÁ A MUDANÇA: Adicionamos data-id="${p.id}" no botão
            contentHTML = `
                <div class="prompt-lock-wrapper">
                    <div class="prompt-preview locked-content">${DOMPurify.sanitize(p.content)}</div>
                    <div class="lock-overlay">
                        <button class="btn-lock-cta" data-id="${p.id}" onclick="${actionOnClick}">
                            <i class="ph-bold ${btnIcon}"></i> ${btnLabel}
                        </button>
                    </div>
                </div>
            `;

            footerActionsHTML = `
                <div style="display:flex; gap:8px; align-items:center;">
                    <span class="badge" style="background:var(--bg-input); color:var(--text-muted); font-weight:500; font-size:0.75rem; border:1px solid var(--border-color);"><i class="ph-fill ph-lock-key"></i> ${isLimitReached ? 'Membros' : 'Preview'}</span>
                </div>
            `;
        }

        const card = document.createElement('div');
        card.className = `prompt-card ${originClass}`;
        
        const ariaLabel = isSaved ? 'Remover dos favoritos' : 'Salvar nos favoritos';

        card.innerHTML = `
            <div class="card-header-top">
                <div>
                    ${badgeHTML}
                    <h3 class="card-title" onclick="${actionOnClick}">${escapeHtml(p.title)}</h3>
                </div>
                
                <button class="btn-like-card ${isSaved ? 'liked' : ''}" 
                        onclick="openCollectionSelector(${p.id}, this)" 
                        aria-label="${ariaLabel}">
                    <i class="${iconClass}"></i>
                </button>
            </div>
            <div class="card-meta"><i class="ph ph-tag"></i> ${escapeHtml(decodeHtmlEntities(p.tag))}</div>
            
            ${contentHTML}
            
            <div class="card-footer">
                <span style="font-size: 0.85rem; color: var(--text-muted); display: flex; align-items: center; gap: 4px;">
                    <i class="ph ph-copy-simple"></i> ${p.usage_count} usos
                </span>
                ${footerActionsHTML}
            </div>`;
        grid.appendChild(card);
    });
};

window.debounceSearchPublic = function() {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => window.loadPublicPrompts(), 400);
};

window.filterPublicTag = function(tag, btn) {
    activePublicTag = tag;
    if (tag) window.location.hash = encodeURIComponent(tag);
    else history.pushState("", document.title, window.location.pathname + window.location.search);

    document.querySelectorAll('.tags-container .tag-pill').forEach(b => b.classList.remove('active'));
    if(btn) btn.classList.add('active');
    window.loadPublicPrompts();
};

window.loadMorePublic = function() { window.loadPublicPrompts(true); };

// --- BLOG PÚBLICO ---

window.loadPublicBlog = async function() {
    try {
        const res = await fetch(`${API_URL}?action=posts&status=published`);
        let allPosts = await res.json();
        if(activeBlogTag) allPosts = allPosts.filter(p => p.category === activeBlogTag);

        publicBlog = allPosts; 
        const grid = document.getElementById('public-blog-grid');
        if(!grid) return;
        
        grid.innerHTML = '';

        if(publicBlog.length === 0) {
            grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">Nenhum artigo encontrado.</div>`;
            return;
        }

        publicBlog.forEach(post => {
            const card = document.createElement('div');
            card.className = 'blog-card';
            
            const thumbUrl = post.cover_image || ''; 
            let imgHTML;
            if (thumbUrl) {
                imgHTML = `<img src="${thumbUrl}" alt="${escapeHtml(post.title)}" class="blog-thumb-img" loading="lazy" onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                           <div class="blog-fallback-thumb" style="display:none;"><i class="ph ph-article" style="font-size: 3rem; opacity: 0.5;"></i></div>`;
            } else {
                imgHTML = `<div class="blog-fallback-thumb"><i class="ph ph-article" style="font-size: 3rem; opacity: 0.5;"></i></div>`;
            }

            const div = document.createElement("div");
            div.innerHTML = post.content;
            const summary = (div.textContent || div.innerText || "").substring(0, 110) + '...';

            card.innerHTML = `
                <div class="blog-thumb-wrapper">
                    ${imgHTML}
                    <span class="blog-card-tag">${escapeHtml(post.category)}</span>
                </div>
                <div class="blog-card-body">
                    <h3 class="card-title" onclick="loadArticleView(${post.id})">${escapeHtml(post.title)}</h3>
                    ${post.subtitle ? `<p>${escapeHtml(post.subtitle)}</p>` : `<p>${summary}</p>`}
                    <div class="blog-card-footer">
                        <span>${formatDateBR(post.created_at)}</span>
                        <button class="btn-read-more" onclick="loadArticleView(${post.id})">
                            Ler Artigo <i class="ph-bold ph-arrow-right"></i>
                        </button>
                    </div>
                </div>`;
            grid.appendChild(card);
        });
    } catch (e) { console.error(e); }
};

window.filterPublicBlogTag = function(tag, btn) {
    activeBlogTag = tag;
    const container = document.querySelector('#blog-section .tags-container');
    if(container) container.querySelectorAll('.tag-pill').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    window.loadPublicBlog();
};

window.decodeHTML = function(html) {
    const txt = document.createElement('textarea');
    txt.innerHTML = html;
    return txt.value;
};

// --- VISUALIZADOR DE ARTIGO (BLOG) ---

window.loadArticleView = async function(postId, pushState = true, slugFromUrl = null) {
    window.resetAllViews();

    if (typeof publicBlog === 'undefined' || publicBlog.length === 0) {
        await window.loadPublicBlog();
    }
    
    let post = null;
    if (postId) {
        post = publicBlog.find(p => p.id == postId);
    } 
    else if (slugFromUrl) {
        post = publicBlog.find(p => p.slug === slugFromUrl);
    }
    
    if (!post) { 
        console.warn("Artigo não encontrado:", slugFromUrl);
        window.showPublicView('blog'); 
        return; 
    }
    
    document.title = `${post.title} | Blog Prontai`; 

    if (pushState) {
        window.history.pushState({}, '', `/blog/artigo/${post.slug}`);
    }

    const container = document.getElementById('article-full-content');
    
    let heroImageHTML = '';
    if (post.cover_image) {
        heroImageHTML = `<img src="${post.cover_image}" alt="${escapeHtml(post.title)}" class="article-hero-image fade-in">`;
    }
    
    const firstName = post.first_name || '';
    const lastName = post.last_name || '';
    const username = post.username || 'Admin';
    const fullName = (firstName ? `${firstName} ${lastName}`.trim() : username) || post.author || 'Admin';
    const bio = post.bio || "Membro da comunidade Prontai.";

    const initial = fullName.charAt(0).toUpperCase();
    let avatarHTML;
    if (post.avatar) {
        avatarHTML = `
            <div style="position: relative; width: 100%; height: 100%; border-radius: 50%; overflow: hidden; background: var(--primary);">
                <img src="${post.avatar}" alt="${escapeHtml(fullName)}" 
                     style="width: 100%; height: 100%; object-fit: cover;"
                     onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div style="display:none; width: 100%; height: 100%; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 1.2rem;">
                    ${initial}
                </div>
            </div>`;
    } else {
        avatarHTML = `
            <div style="width: 100%; height: 100%; border-radius: 50%; background: var(--primary); display: flex; align-items: center; justify-content: center; color: white; font-weight: bold; font-size: 1.2rem;">
                ${initial}
            </div>`;
    }
    
    let socialsHTML = '';
    if (post.author_socials) {
        try {
            const links = typeof post.author_socials === 'string' ? JSON.parse(post.author_socials) : post.author_socials;
            if(links.twitter) socialsHTML += `<a href="${links.twitter}" target="_blank" rel="noopener noreferrer" class="author-social-link"><i class="ph ph-x-logo"></i></a>`;
            if(links.linkedin) socialsHTML += `<a href="${links.linkedin}" target="_blank" rel="noopener noreferrer" class="author-social-link"><i class="ph ph-linkedin-logo"></i></a>`;
            if(links.website) socialsHTML += `<a href="${links.website}" target="_blank" rel="noopener noreferrer" class="author-social-link"><i class="ph ph-globe"></i></a>`;
            
        } catch(e) {}
    }

    const authorBoxHTML = `
        <div class="author-bio-box">
            <div class="author-bio-avatar">${avatarHTML}</div>
            <div class="author-bio-content">
                <h4 id="article-author-name">Sobre ${escapeHtml(fullName)}</h4>
                <p id="article-author-bio" class="author-bio-text">${escapeHtml(bio)}</p>
                <div class="author-social-links">${socialsHTML}</div>
            </div>
        </div>`;

    const pageUrl = encodeURIComponent(window.location.href);
    const pageTitle = encodeURIComponent(post.title);

    let rawContent = window.decodeHTML(post.content);
    const cleanContent = DOMPurify.sanitize(rawContent, {
        ADD_ATTR: ['style', 'target'], 
        ADD_TAGS: ['iframe'] 
    });

    // --- ATUALIZAÇÃO: USANDO ENCURTADOR NO BLOG ---
    
    const shareButtonsHTML = `
        <div class="share-buttons" style="margin-bottom: 40px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap;">
            <span style="font-weight: 600; font-size: 0.9rem; color: var(--text-muted);">Compartilhar:</span>
            
            <a href="https://api.whatsapp.com/send?text=${pageTitle}%20${pageUrl}" target="_blank" rel="noopener noreferrer" class="btn-icon-action" style="background: #25D366; color: white; border: none; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%;" aria-label="Compartilhar no WhatsApp">
                <i class="ph-fill ph-whatsapp-logo" style="font-size: 1.2rem;"></i>
            </a>

            <a href="https://twitter.com/intent/tweet?text=${pageTitle}&url=${pageUrl}" target="_blank" rel="noopener noreferrer" class="btn-icon-action" style="background: #000; color: white; border: 1px solid #333; width: 36px; height: 36px; display: flex; align-items: center; justify-content: center; border-radius: 50%;" aria-label="Compartilhar no X (Twitter)">
                <i class="ph-fill ph-x-logo" style="font-size: 1.1rem;"></i>
            </a>

            <button onclick="shareSmart(window.location.href, '${window.escapeHtml(post.title)}')" class="btn-outline" style="height: 36px; padding: 0 15px; border-radius: 18px; font-size: 0.85rem; display: flex; align-items: center; gap: 6px;" aria-label="Copiar Link Curto">
                <i class="ph ph-link"></i> Copiar Link
            </button>
        </div>`;

    container.innerHTML = `
        <nav class="breadcrumb">
            <a href="/" onclick="showPublicView('hero'); return false;">Início</a>
            <i class="ph-bold ph-caret-right sep"></i>
            <a href="/blog" onclick="showPublicView('blog'); return false;">Blog</a>
            <i class="ph-bold ph-caret-right sep"></i>
            <span class="current">${escapeHtml(post.title)}</span>
        </nav>
        ${heroImageHTML}
        <header class="article-header">
            <h1 class="article-title">${escapeHtml(post.title)}</h1>
            ${post.subtitle ? `<h2 class="article-subtitle">${escapeHtml(post.subtitle)}</h2>` : ''}
             <div class="article-meta">
                <span><i class="ph ph-user"></i> ${escapeHtml(fullName)}</span> • 
                <span><i class="ph ph-calendar"></i> ${formatDateBR(post.created_at)}</span>
            </div>
        </header>
        <div class="article-content">${cleanContent}</div>
        ${authorBoxHTML}
        ${shareButtonsHTML}
        <div class="blog-comments-section" id="blog-comments-container">
            <h3 style="margin-bottom: 20px; font-size: 1.4rem;">Comentários</h3>
            <div class="comment-form-box">
                ${(typeof currentUser !== 'undefined' && currentUser && currentUser.logged_in) ? `
                    <textarea id="blog-new-comment" placeholder="O que você achou deste artigo?" rows="3"></textarea>
                    <div style="text-align: right; margin-top: 10px;">
                        <button class="btn btn-sm" onclick="submitPostComment(${post.id})">Publicar</button>
                    </div>
                ` : `
                    <div style="padding: 20px; text-align: center; border: 1px dashed var(--border);">
                        <button class="btn-outline btn-sm" onclick="openAuthModal()">Faça login para comentar</button>
                    </div>
                `}
            </div>
            <div id="blog-comments-list" style="margin-top: 30px;">
                <p style="color: var(--text-muted);">Carregando...</p>
            </div>
        </div>`;
    
    document.getElementById('article-view-section').classList.remove('hidden');
    window.loadPostComments(post.id);
    window.scrollTo(0,0);
};

// --- VISUALIZADOR DE PROMPT (PV) ---

window.loadPromptView = async function(id, pushState = true) {
    // --- INÍCIO: BLOCO PAYWALL (METERED) ---
    const FREE_LIMIT = 6; 
    const isLoggedIn = (window.currentUser && window.currentUser.logged_in === true);

    if (!isLoggedIn) {
        let views = parseInt(localStorage.getItem('prontai_free_views') || '0');

        if (views >= FREE_LIMIT) {
            if(typeof showToast === 'function') {
                showToast(`Você atingiu o limite de ${FREE_LIMIT} visualizações gratuitas.`, 'info');
            }
            if(typeof openAuthModal === 'function') window.openAuthModal('register');
            return; 
        }

        // Incrementa
        localStorage.setItem('prontai_free_views', views + 1);
        
        // --- AQUI: ATUALIZA O GRID IMEDIATAMENTE ---
        if(typeof window.updatePaywallUI === 'function') window.updatePaywallUI();
    }
    // --- FIM BLOCO PAYWALL ---
    currentPromptViewId = id;
    toggleDashboard(false);
    window.resetAllViews(); 
    document.getElementById('prompt-view-section').classList.remove('hidden');
    
    document.getElementById('pv-content').innerHTML = '<i class="ph ph-spinner ph-spin"></i> Carregando...';
    
    const oldModels = document.getElementById('pv-models-wrapper');
    if (oldModels) oldModels.remove();

    if (pushState) window.history.pushState({}, '', `/prompt/${id}`);
    window.scrollTo(0,0);

    try {
        const res = await fetch(`${API_URL}?action=get_prompt&id=${id}`);
        const rawText = await res.text();
        let data;
        try { data = JSON.parse(rawText); } catch(e) { throw new Error("JSON Inválido"); }

        if (data.error) {
            document.getElementById('pv-content').textContent = 'Prompt não encontrado.'; return;
        }

        document.title = `${data.title} | Prontai`; 
        document.getElementById('pv-title').textContent = decodeHtmlEntities(data.title);
        document.getElementById('pv-title-crumb').textContent = decodeHtmlEntities(data.title);

        const catCrumbEl = document.getElementById('pv-cat-crumb');
        if (catCrumbEl) {
            const link = document.createElement('a');
            const cleanTag = decodeHtmlEntities(data.tag);
            link.textContent = cleanTag; 
            link.href = `/#${encodeURIComponent(cleanTag)}`;
            link.onclick = (e) => { 
                e.preventDefault(); 
                activePublicTag = cleanTag; 
                window.loadPublicPrompts(); 
                window.showPublicView('hero', true); 
            };
            catCrumbEl.parentNode.replaceChild(link, catCrumbEl);
            link.id = 'pv-cat-crumb';
        }

        if(document.getElementById('pv-badge-cat')) document.getElementById('pv-badge-cat').textContent = decodeHtmlEntities(data.tag);
        const badgeOrigin = document.getElementById('pv-badge-origin');
        if(badgeOrigin) {
            badgeOrigin.textContent = parseInt(data.is_admin) === 1 ? 'Oficial' : 'Comunidade';
            badgeOrigin.className = parseInt(data.is_admin) === 1 ? 'badge system' : 'badge community';
        }

        if (data.compatible_models) {
            try {
                const models = typeof data.compatible_models === 'string' ? JSON.parse(data.compatible_models) : data.compatible_models;
                if (Array.isArray(models) && models.length > 0) {
                    const headerDiv = document.querySelector('.pv-header');
                    const modelsWrapper = document.createElement('div');
                    modelsWrapper.id = 'pv-models-wrapper';
                    modelsWrapper.style.cssText = 'display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; margin-bottom:16px;';

                    models.forEach(model => {
                        const badge = document.createElement('span');
                        badge.className = 'badge model';
                        let iconClass = 'ph-cpu';
                        if(model.toLowerCase().includes('gpt')) iconClass = 'ph-chat-circle-text';
                        if(model.toLowerCase().includes('midjourney') || model.toLowerCase().includes('dall-e')) iconClass = 'ph-image';
                        if(model.toLowerCase().includes('claude')) iconClass = 'ph-brain';
                        badge.innerHTML = `<i class="ph ${iconClass}"></i> ${escapeHtml(model)}`;
                        modelsWrapper.appendChild(badge);
                    });

                    const titleEl = document.getElementById('pv-title');
                    if(titleEl && titleEl.nextSibling) {
                        headerDiv.insertBefore(modelsWrapper, titleEl.nextSibling);
                    } else {
                        headerDiv.appendChild(modelsWrapper);
                    }
                }
            } catch (e) { console.error("Erro modelos:", e); }
        }

        document.getElementById('pv-date').textContent = formatDateBR(data.created_at);
        document.getElementById('pv-content').textContent = data.content; 
        document.getElementById('pv-stat-views').textContent = data.views_count || 0;
        document.getElementById('pv-stat-copies').textContent = data.usage_count || 0;
        if(document.getElementById('pv-score-val')) {
            document.getElementById('pv-score-val').textContent = data.score || 0;
        }

        document.getElementById('pv-author-name').textContent = data.creator_name || 'Anônimo';
        const avatarEl = document.getElementById('pv-author-avatar');
        if(avatarEl) avatarEl.innerHTML = data.creator_avatar ? `<img src="${data.creator_avatar}" style="width:100%;height:100%;object-fit:cover;">` : '<i class="ph ph-user"></i>';

        const rating = parseFloat(data.rating_avg) || 0;
        if(document.getElementById('pv-rating-avg')) document.getElementById('pv-rating-avg').textContent = rating > 0 ? rating.toFixed(1) : 'Novo';

        const descBlock = document.getElementById('pv-description');
        const exBlock = document.getElementById('pv-example');
        const exContainer = document.getElementById('pv-example-block');
        
        if(descBlock) descBlock.innerHTML = data.description ? escapeHtml(data.description).replace(/\n/g, '<br>') : '<em style="color:var(--text-muted)">Sem instruções adicionais.</em>';
        
        if (data.example_output && exContainer && exBlock) {
            exContainer.classList.remove('hidden');
            if(data.example_output.match(/\.(jpeg|jpg|gif|png|webp)$/i) != null) {
                exBlock.innerHTML = `<img src="${data.example_output}" style="max-width:100%; border-radius:8px;">`;
            } else {
                exBlock.textContent = data.example_output;
            }
        } else if (exContainer) {
            exContainer.classList.add('hidden');
        }

        if (data.user_interaction) {
            updateSaveButtonState(data.user_interaction.is_saved);
            
            const voteVal = data.user_interaction.user_vote;
            
            if (typeof window.updateVoteButtonsState === 'function') {
                window.updateVoteButtonsState(voteVal);
            } 
            else {
                const btnUp = document.getElementById('btn-vote-up');
                const btnDown = document.getElementById('btn-vote-down');
                if(btnUp && btnDown) {
                    btnUp.classList.remove('active', 'voted-up'); 
                    btnDown.classList.remove('active', 'voted-down');
                    
                    const iconUp = btnUp.querySelector('i');
                    const iconDown = btnDown.querySelector('i');
                    if(iconUp) iconUp.className = 'ph-bold ph-thumbs-up';
                    if(iconDown) iconDown.className = 'ph-bold ph-thumbs-down';

                    if (voteVal == 1) {
                        btnUp.classList.add('active', 'voted-up');
                        if(iconUp) iconUp.className = 'ph-fill ph-thumbs-up';
                    } else if (voteVal == -1) {
                        btnDown.classList.add('active', 'voted-down');
                        if(iconDown) iconDown.className = 'ph-fill ph-thumbs-down';
                    }
                }
            }
        }

        const relList = document.getElementById('pv-related-list');
        const relBlock = document.getElementById('pv-related-block');
        if(relList) {
            relList.innerHTML = ''; 
            if (data.related_prompts && data.related_prompts.length > 0) {
                if(relBlock) relBlock.classList.remove('hidden');
                data.related_prompts.forEach(rel => {
                    const card = document.createElement('div');
                    card.className = 'pv-related-card';
                    card.onclick = () => window.loadPromptView(rel.id); 
                    card.innerHTML = `<div><div class="pv-rel-title">${escapeHtml(rel.title)}</div><div class="pv-rel-meta"><i class="ph ph-copy-simple"></i> ${rel.usage_count} usos</div></div><i class="ph ph-caret-right" style="color:var(--text-muted);"></i>`;
                    relList.appendChild(card);
                });
            } else { if(relBlock) relBlock.classList.add('hidden'); }
        }
        window.loadPromptComments(id);
    } catch (e) { console.error(e); }
};

window.copyPromptFromView = function(btn, isSidebar = false) {
    const content = document.getElementById('pv-content').textContent;
    navigator.clipboard.writeText(content);
    const originalIcon = btn.innerHTML;
    btn.innerHTML = isSidebar ? '<i class="ph ph-check"></i> Copiado!' : '<i class="ph ph-check"></i>';
    btn.classList.add('active'); 
    if(currentPromptViewId) fetch(`${API_URL}?action=increment_usage`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({id: currentPromptViewId}) });
    setTimeout(() => { btn.innerHTML = originalIcon; btn.classList.remove('active'); }, 2000);
};

window.toggleSaveFromView = async function() {
    if (!currentPromptViewId) return; 
    const btn = document.getElementById('pv-btn-save');
    await window.toggleSave(currentPromptViewId, btn);
};

function updateSaveButtonState(isSaved) {
    const btn = document.getElementById('pv-btn-save');
    if (!btn) return;
    if (isSaved) { btn.classList.add('active'); btn.innerHTML = '<i class="ph-fill ph-bookmark-simple"></i> Salvo'; } 
    else { btn.classList.remove('active'); btn.innerHTML = '<i class="ph ph-bookmark-simple"></i> Salvar na Coleção'; }
}

window.openCollectionSelector = async function(promptId, btnElement) {
    // Verifica Login
    if (!window.currentUser || !window.currentUser.logged_in) {
        if(typeof openAuthModal === 'function') openAuthModal();
        return;
    }

    promptToSaveId = promptId;

    // 1. Cria o HTML do Modal se não existir
    if (!document.getElementById('collection-selector-modal')) {
        const modalHtml = `
            <div id="collection-selector-modal" class="modal-overlay" style="z-index: 10000;">
                <div class="modal-content" style="max-width: 400px; width: 90%;">
                    <div class="modal-header">
                        <h3>Salvar em...</h3>
                        <button class="btn-close" onclick="closeCollectionSelector()"><i class="ph ph-x"></i></button>
                    </div>
                    <div class="modal-body">
                        <div id="collection-list-container" class="collection-list-scroll">
                            <div class="loading"><i class="ph ph-spinner ph-spin"></i></div>
                        </div>
                        <div style="margin-top: 15px; border-top: 1px solid var(--border); padding-top: 15px;">
                            <button class="btn-outline btn-sm w-100" onclick="createNewCollectionQuick()">
                                <i class="ph ph-plus"></i> Nova Pasta
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', modalHtml);
    }

    // 2. Mostra o Modal
    const modal = document.getElementById('collection-selector-modal');
    modal.classList.add('active');

    // 3. Carrega as pastas do usuário
    await loadCollectionsForSelector();
};

window.closeCollectionSelector = function() {
    const modal = document.getElementById('collection-selector-modal');
    if (modal) modal.classList.remove('active');
    promptToSaveId = null;
};

window.loadCollectionsForSelector = async function() {
    const container = document.getElementById('collection-list-container');
    
    try {
        const res = await fetch(`${API_URL}?action=my_collections`);
        const data = await res.json();
        
        container.innerHTML = '';

        if (!data || data.length === 0) {
            // Se não tiver nenhuma, cria a Geral automaticamente ou mostra vazio
            container.innerHTML = '<p style="color:var(--text-muted); text-align:center;">Nenhuma pasta encontrada.</p>';
            return;
        }

        // Renderiza a lista
        data.forEach(col => {
            const div = document.createElement('div');
            div.className = 'collection-select-item';
            div.onclick = () => saveToCollection(col.id);
            div.innerHTML = `
                <div style="display:flex; align-items:center; gap:12px;">
                    <div class="folder-icon-sm"><i class="ph-fill ph-folder"></i></div>
                    <span style="font-weight:500;">${col.name}</span>
                </div>
                ${col.is_default == 1 ? '<span class="badge cat" style="font-size:0.7rem;">Geral</span>' : ''}
            `;
            container.appendChild(div);
        });

    } catch (e) {
        container.innerHTML = 'Erro ao carregar pastas.';
    }
};

window.saveToCollection = async function(colId) {
    // 1. Verifica se temos o ID global
    if (!promptToSaveId) return;

    // 2. GUARDA O ID ANTES DE FECHAR (Crucial!)
    const idToSend = promptToSaveId; 

    // 3. Fecha o modal (Isso zera o promptToSaveId global para null)
    closeCollectionSelector();
    
    try {
        const res = await fetch(`${API_URL}?action=toggle_collection_item`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken 
            },
            // 4. AQUI ESTAVA O ERRO: Use 'idToSend', NÃO 'promptToSaveId'
            body: JSON.stringify({ 
                collection_id: colId, 
                prompt_id: idToSend // <--- O print mostrava 'promptToSaveId' aqui
            })
        });
        
        const data = await res.json();

        if (data.success) {
            if (data.action === 'saved') {
                if(window.Sonner) window.Sonner.notify('Salvo na coleção!', 'success');
            } else {
                if(window.Sonner) window.Sonner.notify('Removido da coleção.', 'info');
            }
            
            // Recarrega a lista se estiver no painel
            if(document.getElementById('dash-collections-grid') && !document.getElementById('dash-collections-grid').classList.contains('hidden')) {
                window.loadUserCollectionsDash();
            }
        } else {
            if(window.Sonner) window.Sonner.notify(data.error || 'Erro.', 'error');
        }
    } catch (e) {
        if(window.Sonner) window.Sonner.notify('Erro de conexão.', 'error');
        console.error(e);
    }
};

window.createNewCollectionQuick = async function() {
    const name = prompt("Nome da nova pasta:");
    if (name) {
        try {
            await fetch(`${API_URL}?action=create_collection`, {
                method: 'POST',
                body: JSON.stringify({ name: name })
            });
            // Recarrega a lista do modal
            loadCollectionsForSelector();
        } catch (e) {}
    }
};

window.loadCollectionItems = async function(colId, colName, isPublic) {
    // 1. Alterna visualização
    const gridFolders = document.getElementById('dash-collections-grid');
    const containerItems = document.getElementById('dash-collection-items');
    
    if(gridFolders) gridFolders.classList.add('hidden');
    if(containerItems) containerItems.classList.remove('hidden');

    // 2. Renderiza o Header com o Switch de Privacidade
    window.renderCollectionHeader(colId, colName, isPublic);

    // 3. Busca os itens
    const grid = document.getElementById('col-items-grid');
    if(grid) grid.innerHTML = '<div class="loading"><i class="ph ph-spinner ph-spin"></i></div>';
    
    try {
        const res = await fetch(`${API_URL}?action=collection_items&id=${colId}`);
        const data = await res.json();
        
        if(grid) {
            grid.innerHTML = '';
            if (data.data && data.data.length > 0) {
                data.data.forEach(prompt => {
                    const card = document.createElement('div');
                    card.className = 'prompt-card-mini';
                    
                    // CORREÇÃO: Usar 'openCollectionSelector' e 'loadPromptView' que existem
                    card.innerHTML = `
                        <div class="card-body">
                            <h4>${window.escapeHtml(prompt.title)}</h4>
                            <span class="badge cat">${window.escapeHtml(prompt.tag)}</span>
                        </div>
                        <div class="card-actions">
                             <button class="btn-icon" onclick="window.openCollectionSelector(${prompt.id}, this)" title="Gerenciar Coleções">
                                <i class="ph-fill ph-bookmark-simple" style="color:var(--primary);"></i>
                             </button>
                             <button class="btn-icon" onclick="window.loadPromptView(${prompt.id})" title="Ver Detalhes">
                                <i class="ph-bold ph-arrow-right"></i>
                             </button>
                        </div>
                    `;
                    grid.appendChild(card);
                });
            } else {
                grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted);">Pasta vazia.</div>';
            }
        }
    } catch(e) { 
        if(grid) grid.innerHTML = 'Erro ao carregar itens.';
    }
};

// 2. CORREÇÃO DO SALVAMENTO (Conserta o Erro 400 da API)
window.saveToCollection = async function(colId) {
    // 1. Verifica se tem ID global
    if (!promptToSaveId) return;

    // 2. CRUCIAL: Salva o ID numa variável local ANTES de fechar o modal
    const idToSend = promptToSaveId; 

    // 3. Fecha o modal (Isso zera a variável global 'promptToSaveId' para null)
    closeCollectionSelector();
    
    try {
        const res = await fetch(`${API_URL}?action=toggle_collection_item`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrfToken 
            },
            // 4. USE A VARIÁVEL LOCAL 'idToSend' AQUI (NÃO use promptToSaveId)
            body: JSON.stringify({ 
                collection_id: colId, 
                prompt_id: idToSend 
            })
        });
        
        const data = await res.json();

        if (data.success) {
            if (data.action === 'saved') {
                if(window.Sonner) window.Sonner.notify('Salvo na coleção!', 'success');
            } else {
                if(window.Sonner) window.Sonner.notify('Removido da coleção.', 'info');
            }
            
            // Recarrega a lista se estiver no painel
            if(document.getElementById('dash-collections-grid') && !document.getElementById('dash-collections-grid').classList.contains('hidden')) {
                window.loadUserCollectionsDash();
            }
        } else {
            if(window.Sonner) window.Sonner.notify(data.error || 'Erro.', 'error');
        }
    } catch (e) {
        if(window.Sonner) window.Sonner.notify('Erro de conexão.', 'error');
        console.error(e);
    }
};

// --- NOVAS FUNÇÕES DE COMPARTILHAMENTO INTELIGENTE ---

/**
 * Compartilhamento Inteligente Universal
 * Funciona para Prompts, Blog, Coleções e Perfil.
 * @param {string|null} specificUrl - URL específica ou null para usar a página atual
 * @param {string|null} customTitle - Título para o compartilhamento mobile
 */
window.shareSmart = async function(specificUrl = null, customTitle = null) {
    // 1. Define qual URL encurtar (Parâmetro OU URL atual do navegador)
    const urlToShare = specificUrl || window.location.href;
    const pageTitle = customTitle || document.title;
    
    // Tenta achar o botão que foi clicado para dar feedback visual (opcional)
    const btnShare = event ? event.currentTarget : null; 
    const originalHtml = btnShare ? btnShare.innerHTML : '';

    if(btnShare) {
        // Feedback de carregamento (mantém ícone se for botão pequeno)
        const isIconOnly = btnShare.classList.contains('btn-icon') || btnShare.classList.contains('btn-icon-action');
        btnShare.innerHTML = isIconOnly ? '<i class="ph ph-spinner ph-spin"></i>' : '<i class="ph ph-spinner ph-spin"></i> Gerando link...';
        btnShare.disabled = true;
    }

    try {
        // 2. Chama a API para encurtar
        const res = await fetch(`${API_URL}?action=shorten_url`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: urlToShare })
        });
        
        const data = await res.json();
        const finalLink = data.success ? data.short_url : urlToShare;

        // 3. Compartilha (Nativo Mobile ou Clipboard PC)
        if (navigator.share) {
            await navigator.share({
                title: pageTitle,
                text: 'Dê uma olhada neste conteúdo do Prontai:',
                url: finalLink
            });
            if(btnShare) btnShare.innerHTML = '<i class="ph ph-share-network"></i> Enviado!';
        } else {
            await navigator.clipboard.writeText(finalLink);
            
            // Tenta usar o sistema de notificação disponível
            if(typeof showToast === 'function') showToast('Link curto copiado: ' + finalLink, 'success');
            else if(typeof Sonner !== 'undefined') Sonner.notify('Link curto copiado!', 'success');
            
            if(btnShare) btnShare.innerHTML = '<i class="ph ph-check"></i> Copiado!';
        }

    } catch (e) {
        console.error("Erro ao compartilhar:", e);
        // Fallback: copia o link original
        navigator.clipboard.writeText(urlToShare);
        if(typeof showToast === 'function') showToast('Link copiado!', 'success');
        else if(typeof Sonner !== 'undefined') Sonner.notify('Link copiado!', 'success');
    } finally {
        // Restaura botão
        if(btnShare) {
            setTimeout(() => {
                btnShare.innerHTML = originalHtml;
                btnShare.disabled = false;
            }, 2000);
        }
    }
};

// ALIAS DE COMPATIBILIDADE:
// Garante que qualquer botão antigo chamando sharePrompt() use a nova lógica
window.sharePrompt = window.shareSmart;

// --- INTERAÇÕES (COMENTÁRIOS, VOTOS) ---

window.switchPvTab = function(tab) {
    document.getElementById('pv-tab-desc').classList.toggle('hidden', tab !== 'desc');
    document.getElementById('pv-tab-comments').classList.toggle('hidden', tab !== 'comments');
    document.querySelectorAll('.pv-tab').forEach(t => t.classList.remove('active'));
    const tabs = document.querySelectorAll('.pv-tab');
    if(tab === 'desc') tabs[0].classList.add('active'); else tabs[1].classList.add('active');
};

window.loadPromptComments = async function(id) {
    const list = document.getElementById('pv-comments-list');
    const countEl = document.getElementById('pv-comment-count');
    
    if(list) list.innerHTML = '<div style="padding:20px; text-align:center; color:var(--text-muted);"><i class="ph ph-spinner ph-spin"></i> Carregando...</div>';

    try {
        const res = await fetch(`${API_URL}?action=get_comments&id=${id}`);
        const textData = await res.text();
        let comments = [];
        
        if (textData && textData.trim().length > 0) {
            try {
                const json = JSON.parse(textData);
                comments = Array.isArray(json) ? json : (json.data || []);
            } catch (err) { comments = []; }
        }

        if (countEl) countEl.textContent = comments.length;
        if(list) list.innerHTML = '';

        if (comments.length === 0) { 
            if(list) list.innerHTML = `
                <div style="display:flex; flex-direction:column; align-items:center; justify-content:center; padding:30px 20px; color:var(--text-muted); text-align:center;">
                    <i class="ph ph-chat-teardrop-text" style="font-size: 2rem; margin-bottom: 10px; opacity: 0.5;"></i>
                    <p>Seja o primeiro a comentar!</p>
                </div>`; 
            return; 
        }

        comments.forEach(c => {
            const div = document.createElement('div');
            div.className = 'comment-item';
            const avatar = c.avatar 
                ? `<img src="${c.avatar}" style="width:100%;height:100%;object-fit:cover;">` 
                : (c.username ? c.username[0].toUpperCase() : '?');
            const safeUser = DOMPurify.sanitize(c.username || 'Usuário');
            const cleanContent = DOMPurify.sanitize(c.content || '').replace(/\n/g, '<br>');
            const safeDate = c.created_at ? formatDateBR(c.created_at) : '';

            div.innerHTML = `
                <div class="comment-avatar">${avatar}</div>
                <div class="comment-box">
                    <div class="comment-header">
                        <span class="comment-author">${safeUser}</span>
                        <span class="comment-date">${safeDate}</span>
                    </div>
                    <div class="comment-text">${cleanContent}</div>
                </div>`;
            if(list) list.appendChild(div);
        });
    } catch(e) { 
        if(list) list.innerHTML = '<p style="color:var(--danger); text-align:center; padding:20px;">Erro ao carregar.</p>';
    }
};

window.setRating = function(val) {
    currentRating = val;
    const stars = document.querySelectorAll('#pv-rating-input i');
    stars.forEach((s, idx) => {
        if (idx < val) s.className = 'ph-fill ph-star'; else s.className = 'ph ph-star';
    });
    document.getElementById('pv-rating-input').style.color = 'var(--warning)';
};

window.submitComment = async function() {
    if (!currentUser) { window.openAuthModal('login'); return; }
    const text = document.getElementById('pv-new-comment').value;
    if (!text.trim() && currentRating === 0) { if(typeof Sonner !== 'undefined') Sonner.notify('Escreva algo ou dê uma nota.', 'info'); return; }
    
    if (text.trim()) await fetch(`${API_URL}?action=post_comment`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ id: currentPromptViewId, content: text }) });
    if (currentRating > 0) await fetch(`${API_URL}?action=rate_prompt`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ id: currentPromptViewId, rating: currentRating }) });
    
    if(typeof Sonner !== 'undefined') Sonner.notify('Enviado!');
    window.loadPromptView(currentPromptViewId, false);
};

window.handleVote = async function(type) {
    if (!currentUser) { window.openAuthModal('login'); return; }
    if (!currentPromptViewId) return;
    const btnUp = document.getElementById('btn-vote-up');
    const btnDown = document.getElementById('btn-vote-down');
    const scoreEl = document.getElementById('pv-score-val');
    let currentScore = parseInt(scoreEl.textContent) || 0;
    
    const wasUp = btnUp.classList.contains('active');
    const wasDown = btnDown.classList.contains('active');
    btnUp.classList.remove('active'); btnDown.classList.remove('active');

    if (type === 1) {
        if (!wasUp) { btnUp.classList.add('active'); currentScore += (wasDown ? 2 : 1); } 
        else currentScore -= 1;
    } else if (type === -1) {
        if (!wasDown) { btnDown.classList.add('active'); currentScore -= (wasUp ? 2 : 1); } 
        else currentScore += 1;
    }
    scoreEl.textContent = currentScore;

    try {
        const res = await fetch(`${API_URL}?action=vote_prompt`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ id: currentPromptViewId, type: type })
        });
        const data = await res.json();
        if (data.success) scoreEl.textContent = data.new_score;
    } catch (e) { console.error(e); }
};

// --- CONTROLE DA SIDEBAR PÚBLICA (MOBILE) ---
window.togglePublicSidebar = function() {
    const sidebar = document.querySelector('.public-sidebar');
    // Seleciona todos os overlays para garantir que feche qualquer um ativo
    const overlays = document.querySelectorAll('.offcanvas-overlay');
    
    if (sidebar) {
        const isActive = sidebar.classList.toggle('active');
        
        // Ativa/Desativa todos os overlays encontrados
        overlays.forEach(overlay => {
            if(isActive) overlay.classList.add('active');
            else overlay.classList.remove('active');
        });

        document.body.style.overflow = isActive ? 'hidden' : 'auto';
    }
};

window.submitPostComment = async function(postId) {
    const input = document.getElementById('blog-new-comment');
    if (!input) return;
    const content = input.value.trim();
    if (!content) return;

    const btn = event.target;
    const originalText = btn.innerText;
    btn.disabled = true; 
    btn.innerText = '...';

    try {
        const res = await fetch(`${API_URL}?action=add_post_comment`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ post_id: postId, content: content })
        });
        const data = await res.json();
        if (data.success) {
            input.value = '';
            if(typeof Sonner !== 'undefined') Sonner.notify('Comentário publicado!');
            window.loadPostComments(postId);
        } else {
            if(typeof Sonner !== 'undefined') Sonner.notify(data.error || 'Erro.', 'error');
        }
    } catch (e) { console.error(e); } 
    finally { btn.disabled = false; btn.innerText = originalText; }
};

window.loadPostComments = async function(postId) {
    const list = document.getElementById('blog-comments-list');
    if(!list) return;
    try {
        const res = await fetch(`${API_URL}?action=get_post_comments&post_id=${postId}`);
        const comments = await res.json();
        
        if (comments.length === 0) {
            list.innerHTML = '<p style="color:var(--text-muted); font-style: italic;">Seja o primeiro a comentar!</p>';
            return;
        }
        list.innerHTML = comments.map(c => {
            const name = c.first_name || c.username || 'Usuário';
            const clean = DOMPurify.sanitize(c.content).replace(/\n/g, '<br>');
            return `<div class="comment-item"><div class="comment-box"><span class="comment-author">${name}</span><div class="comment-text">${clean}</div></div></div>`;
        }).join('');
    } catch(e) { list.innerHTML = 'Erro ao carregar.'; }
};

// Função para abrir o modal de doação
window.openDonationModal = function() {
    
    const modalHtml = `
    <div id="donation-modal" class="modal-overlay active" style="z-index: 9999; display: flex; align-items: center; justify-content: center;" onclick="if(event.target === this) this.remove()">
        
        <div class="modal-content fade-in" style="max-width: 420px; width: 90%; text-align: center; position: relative; background: var(--bg-card); border: 1px solid var(--border); border-radius: 16px; padding: 32px;">
            
            <button onclick="document.getElementById('donation-modal').remove()" style="position: absolute; top: 16px; right: 16px; background: transparent; border: none; color: var(--text-muted); cursor: pointer; font-size: 1.2rem;">
                <i class="ph-bold ph-x"></i>
            </button>

            <div style="background: rgba(16, 185, 129, 0.1); width: 72px; height: 72px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 20px auto; color: #10b981;">
                <i class="ph-fill ph-avocado" style="font-size: 2.5rem;"></i>
            </div>
            
            <h3 style="margin-bottom: 8px; font-size: 1.5rem;">Apoie o Prontai</h3>
            <p style="color: var(--text-muted); font-size: 0.95rem; line-height: 1.5; margin-bottom: 24px;">
                Sua contribuição mantém o projeto vivo e ajuda a desenvolver novas ferramentas para a comunidade.
            </p>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; margin-bottom: 24px;">
                <button onclick="selectDonation(5)" class="btn btn-outline" style="padding: 10px; font-weight: 600;">R$ 5</button>
                <button onclick="selectDonation(15)" class="btn btn-outline" style="padding: 10px; font-weight: 600;">R$ 15</button>
                <button onclick="selectDonation(50)" class="btn btn-outline" style="padding: 10px; font-weight: 600;">R$ 50</button>
            </div>
            
            <div style="position: relative; margin-bottom: 24px;">
                <label style="font-size: 0.85rem; color: var(--text-muted); display: block; margin-bottom: 8px; text-align: left; font-weight: 500;">Ou digite outro valor:</label>
                
                <div style="position: relative;">
                    <span style="position: absolute; left: 16px; top: 50%; transform: translateY(-50%); color: var(--text-muted); font-weight: 600; font-size: 1.2rem;">R$</span>
                    <input type="number" id="custom-donation" placeholder="0,00" class="input-amount-modern" style="padding-left: 50px;">
                </div>
            </div>

            <button id="btn-pay-donation" onclick="processDonation()" class="btn btn-primary" style="width: 100%; justify-content: center; padding: 14px; font-size: 1rem; box-shadow: 0 4px 12px rgba(16, 185, 129, 0.25); background: #10b981; border: none;">
                Gerar Pix de Apoio
            </button>
            
            <p style="margin-top: 16px; font-size: 0.8rem; color: var(--text-muted); opacity: 0.7;">
                Processado via AbacatePay 🛡️
            </p>
        </div>
    </div>`;
    
    document.body.insertAdjacentHTML('beforeend', modalHtml);
    
    setTimeout(() => {
        const input = document.getElementById('custom-donation');
        if(input) input.focus();
    }, 100);
};

window.selectDonation = function(val) {
    document.getElementById('custom-donation').value = val;
};

window.processDonation = async function() {
    const amount = document.getElementById('custom-donation').value;
    const btn = document.getElementById('btn-pay-donation');
    
    if(!amount || amount < 1) return showToast('Valor mínimo de R$ 1,00', 'error');
    
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Gerando...';
    btn.disabled = true;

    try {
        const res = await fetch(`${API_URL}?action=create_donation`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'}, // Se tiver auth, adicione
            body: JSON.stringify({ amount: amount })
        });
        const data = await res.json();
        
        if (data.success) {
            // Redireciona para o checkout do AbacatePay
            window.location.href = data.payment_url;
        } else {
            showToast(data.error || 'Erro ao criar doação.', 'error');
            btn.innerHTML = 'Gerar Pix';
            btn.disabled = false;
        }
    } catch (e) {
        showToast('Erro de conexão.', 'error');
        btn.innerHTML = 'Gerar Pix';
        btn.disabled = false;
    }
};

// --- UTILIDADES ---

window.decodeHtmlEntities = function(str) {
    if (!str) return '';
    const txt = document.createElement("textarea");
    txt.innerHTML = str;
    return txt.value;
};

window.createSlug = function(str) {
    if (!str) return '';
    return str.toString().toLowerCase()
        .replace(/&/g, 'e')          
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '') 
        .replace(/\s+/g, '-')        
        .replace(/[^\w\-]+/g, '')    
        .replace(/\-\-+/g, '-')      
        .replace(/^-+/, '')          
        .replace(/-+$/, '');         
};

// --- INICIALIZAÇÃO ---

document.addEventListener('DOMContentLoaded', async () => {
    if(typeof initTheme === 'function') initTheme(); 
    
    // 1. Verifica a sessão PRIMEIRO
    if(typeof checkSession === 'function') await checkSession();
    
    // 2. AGORA sim, se estiver logado, inicia as notificações
    if (window.currentUser && window.currentUser.logged_in && typeof NotificationManager !== 'undefined') {
        notifManager = new NotificationManager();
    } else {
        // Se não estiver logado, esconde os sinos manualmente por garantia
        document.querySelectorAll('.notification-system-container').forEach(el => el.style.display = 'none');
    }
    
    // 3. Resto das inicializações
    window.handleInitialRouting();

    if (window.location.hash) {
        try {
            let tag = window.decodeHtmlEntities(decodeURIComponent(window.location.hash.substring(1)));
            if (tag) activePublicTag = tag;
        } catch(e) {}
    }
    
    if(typeof window.fetchTags === 'function') window.fetchTags();
    if(typeof window.loadPublicPrompts === 'function') window.loadPublicPrompts();
    if(typeof setupEditorPasteListener === 'function') setupEditorPasteListener();
    if(typeof setupUpload === 'function') {
        setupUpload('modal-upload-zone', 'modal-file-input', 'modal');
        setupUpload('dash-upload-zone', 'dash-file-input', 'dash');
    }
});

// --- FUNÇÃO AUXILIAR DE NAVEGAÇÃO SPA ---
window.navigateTo = function(path) {
    history.pushState(null, document.title, path);
    window.handleInitialRouting();
    window.scrollTo({top: 0, behavior: 'smooth'});
};

// --- EVENTO DE NAVEGAÇÃO (BOTÃO VOLTAR DO MOUSE/NAVEGADOR) ---
window.addEventListener('popstate', (event) => {
    window.handleInitialRouting();
});

document.addEventListener('DOMContentLoaded', () => {
    const htmlElement = document.documentElement;
    
    // Cores exatas do seu tema
    const COLORS = {
        dark: '#09090b',   // Fundo Dark (Preto Profundo)
        light: '#ffffff'   // Fundo Light (Branco Puro)
    };

    const updateMetaColor = () => {
        // Pega a meta tag ou cria se não existir
        let metaThemeColor = document.querySelector("meta[name=theme-color]");
        if (!metaThemeColor) {
            metaThemeColor = document.createElement('meta');
            metaThemeColor.name = "theme-color";
            document.head.appendChild(metaThemeColor);
        }

        // Verifica qual tema está ativo no HTML
        const currentTheme = htmlElement.getAttribute('data-theme') || 'dark';
        const newColor = currentTheme === 'dark' ? COLORS.dark : COLORS.light;
        
        // Aplica a cor
        metaThemeColor.setAttribute("content", newColor);
    };

    // Cria o observador para vigiar o atributo 'data-theme'
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            if (mutation.type === 'attributes' && mutation.attributeName === 'data-theme') {
                updateMetaColor();
            }
        });
    });

    // Inicia a vigilância no elemento <html>
    observer.observe(htmlElement, { attributes: true });

    // Executa uma vez no início para garantir a cor correta no load
    updateMetaColor();
});

// Função auxiliar para atualizar o Paywall em tempo real sem recarregar
window.updatePaywallUI = function() {
    const FREE_LIMIT = 6;
    const currentViews = parseInt(localStorage.getItem('prontai_free_views') || '0');
    const isLimitReached = currentViews >= FREE_LIMIT;
    const remaining = Math.max(0, FREE_LIMIT - currentViews);

    // Seleciona todos os botões de "Paywall" na tela
    document.querySelectorAll('.btn-lock-cta').forEach(btn => {
        const pId = btn.getAttribute('data-id');
        if (!pId) return;

        if (isLimitReached) {
            // Bloqueia
            btn.innerHTML = '<i class="ph-bold ph-lock-key"></i> Cadastre-se para ver';
            btn.setAttribute('onclick', "window.openAuthModal('register')");
        } else {
            // Atualiza contagem
            btn.innerHTML = `<i class="ph-bold ph-eye"></i> Ver Grátis (${remaining} restam)`;
            btn.setAttribute('onclick', `loadPromptView(${pId})`);
        }
    });
};

// Função de Votação (Upvote/Downvote)
window.handleVote = async function(direction) {
    // 1. Verifica Login
    if (!window.currentUser || !window.currentUser.logged_in) {
        if (window.Sonner) window.Sonner.notify('Faça login para votar.', 'error');
        else window.openAuthModal('login');
        return;
    }

    // 2. Verifica se temos um Prompt Aberto
    // (Assumindo que 'currentPromptViewId' foi definido no loadPromptView. 
    // Se não, tentamos pegar do botão 'Salvar' que costuma ter o ID ou da URL)
    let pId = window.currentPromptViewId; 
    
    // Fallback de segurança para pegar o ID se a variável global falhar
    if (!pId) {
        const urlParams = new URLSearchParams(window.location.search);
        // Tenta pegar da URL se for /prompt/ID
        const match = window.location.pathname.match(/\/prompt\/(\d+)/);
        if (match) pId = match[1];
    }

    if (!pId) {
        console.error("ID do prompt não encontrado para votação.");
        return;
    }

    // Feedback Visual Imediato (Opcional, mas bom para UX)
    const btnUp = document.getElementById('btn-vote-up');
    const btnDown = document.getElementById('btn-vote-down');
    if(btnUp) btnUp.disabled = true;
    if(btnDown) btnDown.disabled = true;

    try {
        const res = await fetch(`${API_URL}?action=vote_prompt`, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json' 
                // Se sua API exigir CSRF token, adicione aqui: 'X-CSRF-Token': csrfToken 
            },
            body: JSON.stringify({ 
                prompt_id: pId, 
                value: direction 
            })
        });

        const data = await res.json();

        if (data.success) {
            // 3. Atualiza os Números na Tela
            const scoreEl = document.getElementById('pv-score-val');
            if (scoreEl) scoreEl.textContent = data.new_score; // Sua API deve retornar o novo score total

            // 4. Atualiza o Estado Visual (Cores)
            // A API deve retornar o estado atual do usuário: 1 (up), -1 (down) ou 0 (neutro)
            updateVoteButtonsState(data.user_vote); 

            if (window.Sonner) {
                if (data.user_vote === 0) window.Sonner.notify('Voto removido.');
                else window.Sonner.notify('Voto computado!');
            }
        } else {
            if (window.Sonner) window.Sonner.notify(data.error || 'Erro ao votar.', 'error');
        }

    } catch (e) {
        console.error(e);
        if (window.Sonner) window.Sonner.notify('Erro de conexão.', 'error');
    } finally {
        if(btnUp) btnUp.disabled = false;
        if(btnDown) btnDown.disabled = false;
    }
};

// Helper para pintar os botões
window.updateVoteButtonsState = function(userVote) {
    const btnUp = document.getElementById('btn-vote-up');
    const btnDown = document.getElementById('btn-vote-down');
    
    if (!btnUp || !btnDown) return;

    // Remove classes antigas
    btnUp.classList.remove('active', 'voted-up');
    btnDown.classList.remove('active', 'voted-down');
    
    // Reseta ícones para outlined (padrão)
    const iconUp = btnUp.querySelector('i');
    const iconDown = btnDown.querySelector('i');
    if(iconUp) iconUp.className = 'ph-bold ph-thumbs-up';
    if(iconDown) iconDown.className = 'ph-bold ph-thumbs-down';

    // Aplica estado novo
    if (userVote === 1) {
        btnUp.classList.add('active', 'voted-up');
        if(iconUp) iconUp.className = 'ph-fill ph-thumbs-up'; // Ícone preenchido
    } else if (userVote === -1) {
        btnDown.classList.add('active', 'voted-down');
        if(iconDown) iconDown.className = 'ph-fill ph-thumbs-down'; // Ícone preenchido
    }
};