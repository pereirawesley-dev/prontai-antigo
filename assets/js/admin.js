/**
 * js/admin.js
 * Versão Final Refatorada 1.3 (Padronizada com window.*)
 * Garantia de acesso global para todos os onclicks do HTML.
 */

// --- ESTADO LOCAL (Variáveis internas) ---
let adminPromptsData = []; 
let myPromptsData = [];    
let adminBlogData = [];    
let selectedPrompts = [];  
let activeContextCol = null; 
let dashboardCharts = { users: null, prompts: null };

// Filtros e Paginação
let dashState = {
    prompts: { offset: 0, limit: 12, status: 'all', tag: '', search: '' },
    users:   { search: '' },
    blog:    { status: 'all', search: '' },
    timeouts: { prompt: null, user: null, blog: null, dash: null }
};

let isBulkProcessing = false;

// --- 1. ROTEAMENTO E NAVEGAÇÃO ---

window.showDashView = function(viewId, btnEl, pushState = true) {
    // --- 1. LÓGICA DE OCULTAR (SUA VERSÃO ROBUSTA) ---
    const allViewIds = [
        'dash-home', 'dash-prompts', 'dash-users', 'dash-blog', 
        'dash-collections', 'dash-library', 'dash-my-prompts', 'dash-profile'
    ];

    // Garante via ID
    allViewIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.add('hidden');
            el.classList.remove('fade-in'); // Remove animação para reiniciar depois
            el.style.display = 'none';      // Força bruta visual
        }
    });

    // Garante limpeza extra via classe
    document.querySelectorAll('.dash-view').forEach(v => {
        v.classList.add('hidden');
        v.style.display = 'none';
    });
    
    // --- 2. MENU SIDEBAR ---
    document.querySelectorAll('.sidebar-btn').forEach(btn => btn.classList.remove('active'));
    
    // --- 3. MOSTRAR A VIEW ALVO ---
    const target = document.getElementById(viewId);
    if (!target) return console.warn(`View ${viewId} não encontrada.`);
    
    target.classList.remove('hidden');
    target.classList.add('fade-in'); // Adiciona animação suave
    target.style.display = '';       // Remove 'none' para o CSS assumir (block/grid)

    // === CORREÇÃO DO BUG MOBILE ===
    // Se estiver em tela pequena, fecha a sidebar automaticamente ao trocar de aba
    if (window.innerWidth <= 768) {
        window.toggleMobileSidebar(true); // Força o fechamento e destrava o scroll
    }
    // ==============================

    // --- 4. ATIVA O BOTÃO ---
    if (btnEl) {
        btnEl.classList.add('active');
    } else {
        // Tenta achar o botão pelo onclick se não foi passado o elemento
        const link = document.querySelector(`.sidebar-btn[onclick*="${viewId}"]`);
        if (link) link.classList.add('active');
    }
    
    // Atualiza título da página (opcional, se a função existir)
    if (typeof updateSidebarActiveState === 'function') {
        updateSidebarActiveState(viewId, btnEl);
    } else {
        // Fallback simples para título
        const titles = {
            'dash-home': 'Visão Geral', 'dash-prompts': 'Gerenciar Prompts', 
            'dash-users': 'Usuários', 'dash-blog': 'Blog', 
            'dash-library': 'Biblioteca', 'dash-collections': 'Coleções',
            'dash-my-prompts': 'Meus Prompts', 'dash-profile': 'Perfil'
        };
        const titleEl = document.getElementById('dash-page-title');
        if(titleEl && titles[viewId]) titleEl.textContent = titles[viewId];
    }

    // --- 5. CARREGA DADOS (SEU SWITCH) ---
    switch (viewId) {
        case 'dash-home':
            if (window.initDashboardHome) window.initDashboardHome(); // Nome corrigido para o padrão do admin.js
            break;
            
        case 'dash-prompts':
            if (window.fetchAdminPrompts) window.fetchAdminPrompts(false);
            break;

        case 'dash-my-prompts': 
            if (window.fetchMyPrompts) window.fetchMyPrompts();
            break;
            
        case 'dash-users':
            if (window.fetchAdminUsers) window.fetchAdminUsers();
            break;
            
        case 'dash-blog':
            if (window.fetchAdminBlog) window.fetchAdminBlog();
            break;
            
        case 'dash-collections':
            if (window.loadUserCollectionsDash) window.loadUserCollectionsDash();
            break;

        case 'dash-profile':
            if (window.fetchProfile) window.fetchProfile();
            break;

        case 'dash-library':
            if (window.mediaManager && typeof window.mediaManager.loadLibrary === 'function') {
                window.mediaManager.loadLibrary();
            } 
            else if (typeof window.MediaManager !== 'undefined') {
                window.mediaManager = new window.MediaManager();
                setTimeout(() => window.mediaManager.loadLibrary(), 10);
            }
            break;
    }

    // --- 6. ATUALIZA URL ---
    if (pushState) {
        const route = viewId.replace('dash-', '');
        const newUrl = route === 'home' ? '/dashboard' : `/dashboard/${route}`;
        try { history.pushState({ viewId: viewId }, '', newUrl); } catch(e){}
    }
};

window.updateSidebarMenus = function() {
    if (!window.currentUser || !window.currentUser.logged_in) return;

    const isAdmin = window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin;
    
    const adminMenu = document.getElementById('admin-menu-items');
    const userMenu = document.getElementById('user-menu-items');
    
    // Esconde tudo primeiro
    if (adminMenu) adminMenu.classList.add('hidden');
    if (userMenu) userMenu.classList.add('hidden');

    // Mostra o grupo pertinente
    if (isAdmin) {
        if (adminMenu) adminMenu.classList.remove('hidden');
    } else {
        if (userMenu) userMenu.classList.remove('hidden');
    }

    // Preenche footer da sidebar
    const u = window.currentUser.user;
    const nameEl = document.querySelector('.user-name-sm');
    const roleEl = document.querySelector('.user-role-sm');
    
    if (nameEl) nameEl.textContent = u.first_name || u.username;
    if (roleEl) roleEl.textContent = isAdmin ? 'Admin' : 'Membro';
};

// Escuta o botão "Voltar" do navegador
window.addEventListener('popstate', (event) => {
    if (event.state && event.state.viewId) {
        window.showDashView(event.state.viewId, null, false);
    }
});

// Ao carregar a página, decide qual aba abrir baseado na URL
document.addEventListener('DOMContentLoaded', () => {
    const path = window.location.pathname;
    let viewToLoad = 'dash-home';

    // Define qual aba abrir baseado na URL
    if (path.includes('/prompts')) viewToLoad = 'dash-prompts';
    else if (path.includes('/users')) viewToLoad = 'dash-users';
    else if (path.includes('/blog')) viewToLoad = 'dash-blog';
    else if (path.includes('/collections')) viewToLoad = 'dash-collections';
    else if (path.includes('/library')) viewToLoad = 'dash-library';

    // 1. Inicia na aba correta visualmente
    if (document.getElementById(viewToLoad)) {
        window.showDashView(viewToLoad, null, false);
    }

    // 2. Inicia o Calendário (Flatpickr)
    if (typeof flatpickr !== 'undefined' && typeof initDashboardDateRange === 'function') {
        initDashboardDateRange();
    }

    // 3. NOVO: Carrega os Gráficos (Stats) se estiver na Home
    // Isso resolve o problema dos gráficos vazios ao entrar
    if (viewToLoad === 'dash-home') {
        const isAdmin = window.currentUser && (window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin);
        
        if (isAdmin && document.getElementById('chart-users')) {
            // Chama sem parâmetros para pegar os últimos 30 dias (padrão do PHP)
            if (typeof window.initDashboardHome === 'function') {
                window.initDashboardHome(); 
            }
        }
    }
});

// Helper interno (não precisa necessariamente ser window, mas mantemos local para organização)
function updateSidebarActiveState(viewId, btnEl) {
    let title = 'Painel';
    if (btnEl) {
        document.querySelectorAll('.sidebar-btn').forEach(b => b.classList.remove('active'));
        btnEl.classList.add('active');
        title = btnEl.innerText.trim();
    } else {
        document.querySelectorAll('.sidebar-btn').forEach(btn => {
            btn.classList.remove('active');
            if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(viewId)) {
                btn.classList.add('active');
                title = btn.innerText.trim();
            }
        });
    }
    if (viewId === 'dash-home') title = 'Visão Geral';
    
    const pageTitle = document.getElementById('dash-page-title');
    if(pageTitle) pageTitle.textContent = title;
    document.title = `${title} | Painel Prontai`;
}

function initDashboardDateRange() {
    const dateInput = document.getElementById('dash-date-range');
    
    if (dateInput) {
        flatpickr(dateInput, {
            mode: "range",
            dateFormat: "Y-m-d",
            altInput: true,
            altFormat: "d/m/Y",
            locale: "pt",
            theme: "dark",
            onChange: function(selectedDates, dateStr, instance) {
                if (selectedDates.length === 2) {
                    
                    if (typeof window.initDashboardHome === 'function') {
                        window.initDashboardHome(dateStr);
                    }
                }
            }
        });
    }
}

window.loadViewData = function(viewId) {
    // Verificação rápida de permissão
    const isAdmin = window.currentUser && (window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin === 1);

    switch (viewId) {
        // --- 1. O PONTO CRÍTICO (Home) ---
        case 'dash-home': 
            // Agora chama o nosso "Roteador Inteligente" que criamos antes
            if(window.initDashboardHome) window.initDashboardHome(); 
            break;

        // --- 2. ÁREAS RESTRITAS (Só carrega se for Admin) ---
        case 'dash-prompts': 
            if (isAdmin) {
                window.fetchAdminPrompts(); 
                window.checkBulkStats(); 
            }
            break;
            
        case 'dash-blog': 
            if (isAdmin) window.fetchAdminBlog(); 
            break;
            
        case 'dash-users': 
            if (isAdmin) window.fetchAdminUsers(); 
            break;

        // --- 3. ÁREAS PÚBLICAS/COMUNS (Liberado para todos) ---
        case 'dash-my-prompts':  
            window.fetchMyPrompts(); 
            break;
            
        case 'dash-profile':     
            window.fetchProfile(); 
            break;
            
        case 'dash-collections': 
            if(window.loadUserCollectionsDash) window.loadUserCollectionsDash(); 
            break;
            
        case 'dash-library':     
            if(typeof mediaManager !== 'undefined') mediaManager.refresh(); 
            break;
    }
};

window.toggleMobileSidebar = function(forceClose = false) {
    const sidebar = document.getElementById('main-sidebar');
    const overlay = document.querySelector('.dashboard-container .sidebar-overlay') || document.querySelector('.sidebar-overlay');
    
    if (!sidebar) return;

    const isCurrentlyActive = sidebar.classList.contains('active');
    const shouldBeActive = forceClose ? false : !isCurrentlyActive;

    if (shouldBeActive) {
        sidebar.classList.add('active');
        if (overlay) overlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    } else {
        sidebar.classList.remove('active');
        if (overlay) overlay.classList.remove('active');
        document.body.style.overflow = '';
    }
};

// --- 2. ESTATÍSTICAS (HOME) ---

window.fetchAdminStats = async function() {
    if (!currentUser || !currentUser.user) return;
    try {
        const res = await fetch(`${API_URL}?action=stats`);
        const data = await res.json();
        
        animateValue('stat-pending', 0, data.pending || 0, 1000);
        animateValue('stat-usage', 0, data.total_usage || 0, 1000);

        if (currentUser.user.is_admin === true || currentUser.user.role === 'admin') {
            animateValue('stat-approved', 0, data.approved || 0, 1000);
            animateValue('stat-total-prompts', 0, data.prompts_total || 0, 1000);
            animateValue('stat-total-users', 0, data.users_total || 0, 1000);
            renderRecentUsersWidget(data.recent_users || []);
            renderRecentPromptsWidget(data.recent_prompts || []);
        }
    } catch (e) { }
};

function renderRecentUsersWidget(users) {
    const list = document.getElementById('list-recent-users');
    if (!list) return;
    
    if (!users || users.length === 0) { 
        list.innerHTML = '<p style="color:var(--text-muted);">Nenhum usuário.</p>'; 
        return; 
    }

    list.innerHTML = users.map(u => {
        const safeName = (u.username && u.username.trim() !== '') ? u.username : 'Anônimo';
        const initial = safeName[0].toUpperCase();
        
        return `
        <div style="display:flex; gap:12px; padding-bottom:8px; border-bottom:1px solid var(--border);">
            <div style="width:32px; height:32px; border-radius:50%; background:var(--primary); display:flex; align-items:center; justify-content:center; color:white; font-weight:bold;">
                ${initial}
            </div>
            <div style="flex:1;">
                <div style="font-weight:600; font-size:0.9rem;">${escapeHtml(safeName)}</div>
                <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(u.email || '')}</div>
            </div>
        </div>`;
    }).join('');
}

function renderRecentPromptsWidget(prompts) {
    const list = document.getElementById('list-recent-prompts');
    if (!list) return;
    
    // --- LÓGICA DE EMPTY STATE (Corrigida) ---
    if (!prompts || prompts.length === 0) { 
        list.innerHTML = `
            <div style="text-align:center; padding: 20px; border: 1px dashed var(--border); border-radius: 8px;">
                <p style="color:var(--text-muted); margin-bottom:12px; font-size: 0.9rem;">
                    Você ainda não enviou nenhum prompt para aprovação.
                </p>
                <button class="btn btn-primary btn-sm" onclick="openPromptEditor()">
                    <i class="ph ph-plus"></i> Criar Novo Prompt
                </button>
            </div>
        `; 
        return; 
    }

    list.innerHTML = prompts.map(p => {
        const date = p.created_at ? new Date(p.created_at).toLocaleDateString('pt-BR') : '-';
        // Define cor baseada no status
        let statusColor = 'var(--warning)'; // Pending
        if(p.status === 'approved') statusColor = 'var(--success)';
        if(p.status === 'rejected') statusColor = 'var(--danger)';

        return `
        <div style="display:flex; gap:12px; padding-bottom:12px; margin-bottom:12px; border-bottom:1px solid var(--border); align-items:center;">
            <div style="width:8px; height:8px; border-radius:50%; background:${statusColor}; flex-shrink:0; margin-top: 4px;" title="${p.status}"></div>
            <div style="flex:1; min-width:0;">
                <div style="font-weight:600; font-size:0.9rem; margin-bottom: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">
                    ${escapeHtml(p.title)}
                </div>
                <div style="font-size:0.75rem; color:var(--text-muted); display:flex; align-items:center; gap:6px;">
                    <i class="ph ph-copy" title="Cópias/Usos"></i> ${p.usage_count || 0} 
                    <span>•</span> ${date}
                </div>
            </div>
            <button class="btn-icon-action" onclick="prepareEditPrompt(${p.id})">
                <i class="ph ph-pencil-simple"></i>
            </button>
        </div>`;
    }).join('');
}

function animateValue(id, start, end, duration) {
    const obj = document.getElementById(id);
    if (!obj) return;
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start);
        if (progress < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
}

// --- 3. PROMPTS ---

window.fetchAdminPrompts = async function(append = false) {
    const grid = document.getElementById('admin-prompts-grid');
    const btn = document.getElementById('btn-load-more-admin');
    
    if (!append) { dashState.prompts.offset = 0; grid.innerHTML = '<i class="ph ph-spinner ph-spin"></i>'; if(btn) btn.classList.add('hidden'); }
    else if(btn) { btn.textContent = 'Carregando...'; btn.disabled = true; }

    try {
        const res = await fetch(`${API_URL}?action=prompts&dashboard=true&status=${dashState.prompts.status}&limit=${dashState.prompts.limit}&offset=${dashState.prompts.offset}&search=${dashState.prompts.search}&tag=${dashState.prompts.tag}`);
        const data = await res.json();
        
        if (!append) grid.innerHTML = '';
        if (data.data.length === 0 && !append) { grid.innerHTML = 'Nenhum prompt.'; return; }

        if (append) adminPromptsData = [...adminPromptsData, ...data.data];
        else adminPromptsData = data.data;

        data.data.forEach(p => grid.appendChild(createPromptCard(p, true)));
        dashState.prompts.offset += data.data.length;

        if (btn) {
            if (data.data.length < dashState.prompts.limit) btn.classList.add('hidden');
            else { btn.classList.remove('hidden'); btn.textContent = 'Carregar Mais'; btn.disabled = false; }
        }
    } catch (e) { showToast('Erro ao carregar.', 'error'); }
};

window.fetchMyPrompts = async function() {
    // Agora buscamos o TBODY da tabela
    const tbody = document.getElementById('my-prompts-list');
    
    if (!tbody) return; 

    // Estado de Carregamento (dentro da tabela, ocupando 4 colunas)
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:30px; color: var(--text-muted);"><i class="ph ph-spinner ph-spin"></i> Carregando seus prompts...</td></tr>';

    try {
        const searchTerm = (dashState.prompts && dashState.prompts.search) ? dashState.prompts.search : '';

        // Mantém a lógica de segurança SCOPE=ME
        const url = `${API_URL}?action=prompts&dashboard=true&scope=me&search=${encodeURIComponent(searchTerm)}`;
        
        const res = await fetch(url);
        const data = await res.json();
        
        // Atualiza a variável global
        myPromptsData = data.data || []; 

        tbody.innerHTML = '';

        // Estado Vazio (Zero Prompts)
        if (myPromptsData.length === 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="4" style="text-align:center; padding: 40px;">
                        <div style="color: var(--text-muted); margin-bottom: 10px;">
                            <i class="ph ph-files" style="font-size: 24px;"></i>
                        </div>
                        <p style="color: var(--text-muted);">Você ainda não criou nenhum prompt.</p>
                        <button class="btn btn-primary btn-sm" onclick="openPromptEditor()" style="margin-top:5px;">Criar meu primeiro prompt</button>
                    </td>
                </tr>
            `;
            return; 
        }

        // Renderiza LINHAS (TR)
        myPromptsData.forEach(p => {
            // Define estilo do Status
            let statusBadge = '';
            
            if(p.status === 'approved') {
                statusBadge = '<span class="badge approved"><i class="ph-fill ph-check-circle"></i> Aprovado</span>';
            } else if(p.status === 'rejected') {
                statusBadge = '<span class="badge rejected"><i class="ph-fill ph-x-circle"></i> Rejeitado</span>';
            } else {
                statusBadge = '<span class="badge pending"><i class="ph-fill ph-hourglass"></i> Pendente</span>';
            }

            const row = `
                <tr>
                    <td>
                        <div style="font-weight: 500; color: var(--text-main); font-size: 0.95rem;">
                            ${p.title}
                        </div>
                    </td>
                    <td>
                        <span style="font-size: 0.85rem; color: var(--text-muted); background: var(--bg-card-hover); padding: 4px 8px; border-radius: 4px;">
                            ${p.tag || 'Geral'}
                        </span>
                    </td>
                    <td>
                        ${statusBadge}
                    </td>
                    <td style="text-align: right;">
                        <div style="display: inline-flex; gap: 8px;">
                            <button onclick="openPromptModal(${p.id})" class="btn-icon" title="Editar">
                                <i class="ph ph-pencil-simple"></i>
                            </button>
                            <button onclick="deleteMyPrompt(${p.id})" class="btn-icon danger" title="Excluir">
                                <i class="ph ph-trash"></i>
                            </button>
                        </div>
                    </td>
                </tr>
            `;
            tbody.insertAdjacentHTML('beforeend', row);
        });

    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="4" class="error-msg" style="text-align:center; padding: 20px;">Erro ao carregar dados.</td></tr>';
    }
};

function createPromptCard(p, isAdminView) {
    const div = document.createElement('div');
    div.className = `admin-card ${selectedPrompts.includes(p.id) ? 'selected' : ''}`;
    div.id = `prompt-card-${p.id}`;
    
    const checkHTML = isAdminView ? `<div class="card-checkbox-wrapper"><input type="checkbox" class="custom-check-input prompt-checkbox" value="${p.id}" onclick="togglePromptSelection(this)" ${selectedPrompts.includes(p.id)?'checked':''}></div>` : '';
    const badge = p.status === 'approved' ? '<span class="badge approved">Aprovado</span>' : '<span class="badge pending">Pendente</span>';
    
    // NOVO HTML: Context Menu integrado no FOOTER
    const contextMenuIntegratedHtml = `
        <div class="context-menu-wrapper" style="position: relative; display: flex; align-items: center;">
            
            <button class="btn-icon-action context-trigger" 
                    style="
                        color: var(--text-muted); 
                        width: 32px; 
                        height: 32px;
                        padding: 0;
                        display: flex; 
                        position: relative;
                        top: -14px;
                        left: 16px;
                        align-items: center; 
                        justify-content: center;
                        border-radius: 6px;
                    " 
                    onclick="event.stopPropagation(); window.togglePromptMenu(event, ${p.id})">
                <i class="ph-bold ph-dots-three-vertical" style="font-size: 1.2rem;"></i>
            </button>

            <div class="context-menu-dropdown" id="prompt-menu-${p.id}" style="
                /* Posicionamento: Abre ACIMA do footer */
                right: 0; 
                top: auto; 
                bottom: 100%; 
                margin-bottom: 8px; 
                transform-origin: bottom right; 
                z-index: 100;
            ">
                <button onclick="prepareEditPrompt(${p.id}); window.hideAllMenus();">
                    <i class="ph ph-pencil-simple"></i> Editar
                </button>
                <button class="danger" onclick="window.Sonner.confirm('Deseja excluir?', () => reqDeletePrompt(${p.id})); window.hideAllMenus();">
                    <i class="ph ph-trash"></i> Excluir
                </button>
            </div>
        </div>
    `;

    div.innerHTML = `
        <div class="card-header-top">
            <div>
                <div style="display:flex; gap:8px; margin-bottom:8px;">${badge}</div>
                <h3 class="card-title">${escapeHtml(p.title)}</h3>
            </div>
            ${checkHTML}
        </div>
        <div class="prompt-preview" id="adm-${p.id}" style="flex:1;">${escapeHtml(p.content)}</div>
        <div class="card-footer">
            <span style="font-size:0.85rem; color:var(--text-muted);"><i class="ph ph-tag"></i> ${escapeHtml(p.tag)}</span>
            <div style="display:flex; gap:8px;">
                ${contextMenuIntegratedHtml}
            </div>
        </div>
    `;
    
    return div;
}

// --- FUNÇÕES DE CONTEXT MENU (LÓGICA UNIFICADA) ---

// Função global para fechar todos os menus (Coleção e Prompt)
window.hideAllMenus = function() {
    // Usa o seletor .context-menu-dropdown (o mesmo do menu de Coleções)
    document.querySelectorAll('.context-menu-dropdown.active').forEach(menu => {
        menu.classList.remove('active');
    });
    // Remove o listener do body para evitar que o clique atual feche o menu
    document.body.removeEventListener('click', window.hideAllMenus);
};

// Toggle a visualização do menu de prompt específico (Substitui a lógica de openPromptMenu)
window.togglePromptMenu = function(event, promptId) {
    event.preventDefault();
    event.stopPropagation();
    
    const menu = document.getElementById(`prompt-menu-${promptId}`);
    if (!menu) return;

    // Se já estiver aberto, fecha tudo
    if (menu.classList.contains('active')) {
        window.hideAllMenus();
        return;
    }
    
    // 1. Garante que todos os outros menus estejam fechados
    window.hideAllMenus(); 
    
    // 2. Abre o menu específico
    menu.classList.add('active');
    
    // 3. Adiciona listener para fechar o menu ao clicar fora
    setTimeout(() => {
        document.body.addEventListener('click', window.hideAllMenus, { once: true });
    }, 10);
};

window.prepareEditPrompt = function(id) {
    const prompt = adminPromptsData.find(p => p.id == id) || myPromptsData.find(p => p.id == id);
    if (!prompt) return;
    document.getElementById('edit-prompt-id').value = prompt.id;
    document.getElementById('prompt-title').value = prompt.title;
    document.getElementById('prompt-tag').value = prompt.tag;
    document.getElementById('prompt-content').value = prompt.content;
    document.getElementById('edit-prompt-status').value = prompt.status;
    document.getElementById('prompt-description-input').value = prompt.description || '';
    document.getElementById('prompt-example').value = prompt.example_output || '';
    openPromptEditor();
};

window.openPromptEditor = function() {
    if(!document.getElementById('edit-prompt-id').value) resetPromptForm();
    document.getElementById('prompt-editor-modal').classList.add('active');
};

window.resetPromptForm = function() {
    document.getElementById('edit-prompt-id').value = '';
    document.getElementById('prompt-title').value = '';
    document.getElementById('prompt-content').value = '';
    document.getElementById('prompt-description-input').value = '';
    document.getElementById('prompt-example').value = '';
    const btnAI = document.getElementById('btn-ai-generate');
    if(btnAI) btnAI.innerHTML = '<i class="ph-fill ph-sparkle"></i> Preencher com IA';
};

window.savePrompt = async function() {
    const id = document.getElementById('edit-prompt-id').value;
    const title = document.getElementById('prompt-title').value;
    const tag = document.getElementById('prompt-tag').value;
    const content = document.getElementById('prompt-content').value;
    const description = document.getElementById('prompt-description-input').value;
    const example = document.getElementById('prompt-example').value;
    const status = document.getElementById('edit-prompt-status').value || 'pending';

    if (!title || !content) return showToast('Preencha título e conteúdo.', 'error');

    try {
        await fetch(`${API_URL}?action=save_prompt`, {
            method: 'POST', headers: { 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ id, title, tag, content, description, example_output: example, status })
        });
        showToast('Salvo!');
        document.getElementById('prompt-editor-modal').classList.remove('active');
        window.fetchAdminPrompts(); window.fetchMyPrompts(); window.fetchAdminStats();
    } catch (e) { showToast('Erro ao salvar.', 'error'); }
};

window.reqDeletePrompt = async function(id) {
    Sonner.confirm('Excluir prompt?', async () => {
        await fetch(`${API_URL}?action=delete_prompt`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ id }) });
        showToast('Excluído.');
        window.fetchAdminPrompts(); window.fetchMyPrompts(); window.fetchAdminStats();
    });
};

// --- GERAÇÃO DE IA ---
window.checkBulkStats = async function() {
    const counter = document.getElementById('bulk-counter');
    if (!counter) return; 

    try {
        const res = await fetch(`${API_URL}?action=bulk_ai_stats`);
        const data = await res.json();
        counter.innerText = data.remaining || 0;
        const btn = document.getElementById('btn-start-bulk');
        if (btn) btn.disabled = (data.remaining <= 0);
    } catch(e) { }
};

window.startBulkProcess = async function() {
    if (isBulkProcessing) return; 
    isBulkProcessing = true;
    
    const container = document.getElementById('bulk-progress-container');
    const bar = document.getElementById('bulk-progress-bar');
    const statusText = document.getElementById('bulk-status-text');
    const btn = document.getElementById('btn-start-bulk');

    if (container) container.classList.remove('hidden');
    if (btn) btn.disabled = true;

    let keepGoing = true;
    while (keepGoing) {
        try {
            if (statusText) statusText.innerText = "Processando lote...";
            if (bar) bar.style.width = "50%"; 
            
            const res = await fetch(`${API_URL}?action=bulk_ai_process`, {
                method: 'POST', headers: { 'X-CSRF-Token': csrfToken }
            });
            const data = await res.json();
            
            if (data.success) {
                const remaining = data.remaining;
                const processed = data.processed;
                
                const counter = document.getElementById('bulk-counter');
                if (counter) counter.innerText = remaining;

                if (processed === 0 || remaining === 0) {
                    keepGoing = false;
                    if (statusText) statusText.innerText = "Concluído!";
                    if (bar) bar.style.width = "100%";
                    showToast('Processamento finalizado!', 'success');
                }
            } else {
                keepGoing = false;
                showToast('Erro IA.', 'error');
            }
        } catch (e) {
            keepGoing = false; showToast('Erro conexão.', 'error');
        }
    }

    isBulkProcessing = false;
    if (btn) btn.disabled = false;
    setTimeout(() => {
        if (container) container.classList.add('hidden');
        if (bar) bar.style.width = "0%";
    }, 3000);
    window.fetchAdminPrompts();
};

window.generateAIData = async function() {
    const inputElement = document.getElementById('prompt-content'); 
    const descriptionElement = document.getElementById('prompt-description-input');
    const exampleOutputElement = document.getElementById('prompt-example');
    const btnAI = document.getElementById('btn-ai-generate');

    if (!inputElement || !descriptionElement || !exampleOutputElement || !btnAI) return;
    const content = inputElement.value; 
    if (!content.trim()) return showToast('Insira o prompt primeiro.', 'info');

    btnAI.disabled = true;
    btnAI.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Analisando...';

    try {
        const response = await fetch(`${API_URL}?action=generate_ai_desc`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ content: content })
        });
        const data = await response.json();
        if (data.success) {
            descriptionElement.value = data.data.description;
            exampleOutputElement.value = data.data.example_output;
            showToast(data.sonnerMessage || 'Gerado com sucesso!', 'success');
        } else { showToast(data.sonnerMessage || 'Falha na IA.', 'error'); }
    } catch (error) { showToast('Erro IA.', 'error'); } 
    finally { btnAI.disabled = false; btnAI.innerHTML = '<i class="ph-fill ph-sparkle"></i> Preencher com IA'; }
};

// --- 4. AÇÕES EM MASSA ---
window.togglePromptSelection = function(cb) {
    const id = parseInt(cb.value);
    if(cb.checked) { selectedPrompts.push(id); document.getElementById(`prompt-card-${id}`).classList.add('selected'); }
    else { selectedPrompts = selectedPrompts.filter(i=>i!==id); document.getElementById(`prompt-card-${id}`).classList.remove('selected'); }
    updateBulkActionBar();
};

window.toggleSelectAllPrompts = function(checkbox) {
    const checkboxes = document.querySelectorAll('.prompt-checkbox');
    selectedPrompts = [];
    checkboxes.forEach(cb => {
        cb.checked = checkbox.checked;
        const id = parseInt(cb.value);
        const card = document.getElementById(`prompt-card-${id}`);
        if(checkbox.checked) { selectedPrompts.push(id); if(card) card.classList.add('selected'); }
        else { if(card) card.classList.remove('selected'); }
    });
    updateBulkActionBar();
};

function updateBulkActionBar() {
    document.getElementById('prompt-bulk-actions').classList.toggle('active', selectedPrompts.length > 0);
    document.getElementById('selected-count').innerText = selectedPrompts.length;
}

window.resetBulkActions = function() { selectedPrompts = []; updateBulkActionBar(); };

window.bulkUpdateStatus = async function(status) {
    if (selectedPrompts.length === 0) return;
    await Promise.all(selectedPrompts.map(id => fetch(`${API_URL}?action=prompt_status`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ id, status }) })));
    showToast(`${selectedPrompts.length} prompts atualizados!`);
    resetBulkActions(); fetchAdminPrompts(); fetchAdminStats();
};

window.bulkDeletePrompts = async function() {
    if (selectedPrompts.length === 0) return;
    Sonner.confirm(`Excluir ${selectedPrompts.length} prompts?`, async () => {
        await fetch(`${API_URL}?action=delete_prompt`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ ids: selectedPrompts }) });
        showToast('Excluídos.');
        resetBulkActions(); fetchAdminPrompts(); fetchAdminStats();
    });
};

// --- 5. BLOG ---
window.fetchAdminBlog = async function() {
    const grid = document.getElementById('admin-blog-grid');
    grid.innerHTML = '<i class="ph ph-spinner ph-spin"></i>';
    const res = await fetch(`${API_URL}?action=posts&dashboard=true&status=all`);
    adminBlogData = await res.json();
    let posts = adminBlogData;
    if (dashState.blog.status !== 'all') posts = posts.filter(p => p.status === dashState.blog.status);
    grid.innerHTML = '';
    if(posts.length === 0) { grid.innerHTML = 'Nenhum post.'; return; }
    
    posts.forEach(post => {
        const div = document.createElement('div'); div.className = 'admin-card';
        const bg = post.cover_image ? `background-image:url('${post.cover_image}')` : 'background:var(--bg-input)';
        div.innerHTML = `
            <div class="admin-blog-thumb" style="${bg}"><span class="badge cat">${post.category}</span></div>
            <div class="admin-blog-body">
                <h3>${escapeHtml(post.title)}</h3>
                <div class="card-footer">
                    <button class="btn-outline btn-sm" onclick="prepareEditPost(${post.id})">Editar</button>
                    <button class="btn-icon-action danger" onclick="deletePost(${post.id})"><i class="ph ph-trash"></i></button>
                </div>
            </div>`;
        grid.appendChild(div);
    });
};

window.deletePost = async function(id) {
    Sonner.confirm('Excluir artigo?', async () => {
        await fetch(`${API_URL}?action=delete_post`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ id }) });
        showToast('Excluído.');
        window.fetchAdminBlog();
    });
};

// --- 6. USUÁRIOS ---
window.fetchAdminUsers = async function() {
    const tbody = document.getElementById('admin-users-list');
    tbody.innerHTML = '<tr><td colspan="4"><i class="ph ph-spinner ph-spin"></i></td></tr>';
    try {
        const res = await fetch(`${API_URL}?action=admin_list_users&search=${encodeURIComponent(dashState.users.search)}`);
        const users = await res.json();
        tbody.innerHTML = '';
        if(users.length === 0) { tbody.innerHTML = '<tr><td colspan="4">Nenhum usuário.</td></tr>'; return; }
        users.forEach(u => {
            const tr = document.createElement('tr');
            const isSelf = u.id == currentUser.user.id;
            const roleSelect = isSelf ? '<span class="badge system">Você</span>' : `
                <select onchange="updateUserRole(${u.id}, this.value)" style="padding:6px; background:var(--bg-input); color:var(--text-main); border:var(--border); border-radius:4px;">
                    <option value="user" ${u.role === 'user' ? 'selected' : ''}>Usuário</option>
                    <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                </select>`;
            tr.innerHTML = `
                <td style="padding:16px;"><b>${escapeHtml(u.username)}</b><br><small>${escapeHtml(u.first_name)}</small></td>
                <td style="padding:16px;">${escapeHtml(u.email)}</td>
                <td style="padding:16px;">${roleSelect}</td>
                <td style="padding:16px;text-align:right;">${!isSelf ? '<button class="btn-icon-action danger"><i class="ph ph-prohibit"></i></button>' : '-'}</td>`;
            tbody.appendChild(tr);
        });
    } catch(e) { }
};

window.updateUserRole = async function(userId, newRole) {
    try {
        const res = await fetch(`${API_URL}?action=admin_update_role`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ user_id: userId, role: newRole })
        });
        if((await res.json()).success) showToast('Atualizado.'); else window.fetchAdminUsers();
    } catch(e) { showToast('Erro.', 'error'); }
};

window.debounceSearchUsers = function() {
    clearTimeout(dashState.timeouts.user);
    dashState.users.search = document.getElementById('users-search-input').value;
    dashState.timeouts.user = setTimeout(() => window.fetchAdminUsers(), 400);
};

// --- 7. PERFIL ---

window.fetchProfile = async function() {
    if (!document.getElementById('prof-first-name')) return; // Proteção se não estiver na tela
    try {
        const res = await fetch(`${API_URL}?action=get_profile`);
        const json = await res.json();
        
        if (json.success && json.data) {
            const data = json.data;
            const setVal = (id, val) => { const el = document.getElementById(id); if(el) el.value = val || ''; };
            const imgEl = document.getElementById('prof-avatar-preview');
            if(imgEl) {
                imgEl.src = data.avatar || 'uploads/avatars/default-profile.webp'; 
            }

            setVal('prof-first-name', data.first_name);
            setVal('prof-last-name', data.last_name);
            setVal('prof-username', data.username);
            setVal('prof-bio', data.bio);
            setVal('prof-birth-date', data.birth_date);

            let links = {};
            if (data.social_links) {
                links = (typeof data.social_links === 'string') ? JSON.parse(data.social_links) : data.social_links;
            }

            setVal('prof-social-twitter', links.twitter);
            setVal('prof-social-linkedin', links.linkedin);
            setVal('prof-social-github', links.github);
            setVal('prof-social-website', links.website);
        }
    } catch(e) { }
};

window.uploadAvatar = async function(input) {
    if (!input.files || !input.files[0]) return;

    const file = input.files[0];
    
    // Validação básica de tamanho (ex: 2MB)
    if (file.size > 2 * 1024 * 1024) {
        showToast('A imagem deve ter no máximo 2MB.', 'error');
        return;
    }

    const formData = new FormData();
    formData.append('avatar', file);

    // Feedback visual (loading)
    const preview = document.getElementById('prof-avatar-preview');
    const originalSrc = preview.src;
    preview.style.opacity = '0.5';

    try {
        const res = await fetch(`${API_URL}?action=upload_avatar`, {
            method: 'POST',
            // Não defina Content-Type aqui, o navegador define automaticamente para multipart/form-data
            body: formData
        });
        
        const data = await res.json();

        if (data.success) {
            showToast('Foto de perfil atualizada!', 'success');
            // Atualiza o preview com a nova URL (com timestamp para evitar cache)
            preview.src = data.new_avatar_url;
            
            // Atualiza também a sidebar e o header se necessário
            const sidebarAvatar = document.querySelector('.user-avatar-sm img');
            if(sidebarAvatar) sidebarAvatar.src = data.new_avatar_url;
            
            // Atualiza o objeto global
            if(window.currentUser?.user) window.currentUser.user.avatar = data.new_avatar_url;
        } else {
            showToast(data.error || 'Erro ao enviar imagem.', 'error');
            preview.src = originalSrc;
        }
    } catch (e) {
        showToast('Erro de conexão.', 'error');
        preview.src = originalSrc;
    } finally {
        preview.style.opacity = '1';
        input.value = ''; // Limpa o input para permitir selecionar a mesma foto se quiser
    }
};

window.updateProfile = async function(e) {
    if(e) e.preventDefault(); 
    
    // Feedback no botão
    const btn = document.querySelector('#dash-user-profile button.btn-primary');
    const originalText = btn ? btn.innerHTML : 'Salvar';
    if(btn) { btn.disabled = true; btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Salvando...'; }

    const body = {
        first_name: document.getElementById('prof-first-name').value,
        last_name: document.getElementById('prof-last-name').value,
        username: document.getElementById('prof-username').value,
        birth_date: document.getElementById('prof-birth-date').value,
        bio: document.getElementById('prof-bio').value,
        social_links: {
            twitter: document.getElementById('prof-social-twitter').value,
            linkedin: document.getElementById('prof-social-linkedin').value,
            github: document.getElementById('prof-social-github').value,
            website: document.getElementById('prof-social-website').value
        }
    };

    try {
        const res = await fetch(`${API_URL}?action=update_profile`, {
            method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify(body)
        });
        const data = await res.json();

        if(data.success) { 
            const sidebarName = document.querySelector('.user-info h4');
            const firstName = document.getElementById('prof-first-name').value;
            if(sidebarName && firstName) sidebarName.textContent = firstName;
            
            if(typeof updateUIForLogin === 'function') updateUIForLogin(true);
        } else {
            showToast(data.error || 'Erro.', 'error');
        }
    } catch(e) { showToast('Erro de conexão.', 'error'); } 
    finally { if(btn) { btn.disabled = false; btn.innerHTML = originalText; } }
};

// --- 8. COLEÇÕES (Pastas) ---

window.loadUserCollectionsDash = async function() {
    const grid = document.getElementById('dash-collections-grid');
    const containerItems = document.getElementById('dash-collection-items');
    
    // Mostra a grid de pastas, esconde os itens
    if(grid) {
        grid.classList.remove('hidden');
        grid.innerHTML = '<div class="loading"><i class="ph ph-spinner ph-spin"></i></div>';
    }
    if(containerItems) containerItems.classList.add('hidden');

    try {
        const res = await fetch(API_URL + '?action=my_collections');
        const data = await res.json();
        
        // CHAMA A NOVA FUNÇÃO DE RENDERIZAÇÃO
        window.renderCollectionsDashboard(data);
        
    } catch(e) {
        if(grid) grid.innerHTML = 'Erro ao carregar coleções.';
    }
};

// --- RENDERIZAÇÃO DAS PASTAS (DASHBOARD) ---
window.renderCollectionsDashboard = function(collections) {
    const grid = document.getElementById('dash-collections-grid');
    if(!grid) return;
    
    grid.innerHTML = '';

    if (!collections || collections.length === 0) {
        grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; color:var(--text-muted); padding:20px;">Nenhuma coleção criada.</div>';
        return;
    }
    
    collections.forEach(col => {
        const div = document.createElement('div');
        div.className = 'collection-folder-card';
        
        const isPub = parseInt(col.is_public) === 1;
        const statusIcon = isPub
            ? '<i class="ph-fill ph-globe" style="color:var(--success); font-size:1rem;" title="Pública"></i>' 
            : '<i class="ph-fill ph-lock-key" style="color:var(--text-muted); font-size:1rem;" title="Privada"></i>';
        
        const isDefault = col.is_default == 1;
        const headerPadding = !isDefault ? 'padding-right: 32px;' : ''; 

        // Menu de Contexto
        const contextMenuHtml = !isDefault ? `
            <div class="context-menu-wrapper" onclick="event.stopPropagation(); window.showContextMenu(event, ${col.id}, '${window.escapeHtml(col.name)}', ${col.is_public})">
                <button class="btn-icon" style="padding: 6px; border-radius: 50%;"><i class="ph-bold ph-dots-three-vertical"></i></button>
                <div class="context-menu-dropdown" id="context-menu-${col.id}">
                    <button onclick="window.renameCollectionPrompt(${col.id}, '${window.escapeHtml(col.name)}'); window.hideAllContextMenus();">
                        <i class="ph ph-pencil"></i> Renomear
                    </button>
                    <button class="danger" onclick="window.triggerDeleteCollection(${col.id});">
                        <i class="ph ph-trash"></i> Excluir Pasta
                    </button>
                </div>
            </div>
        ` : ''; 
        
        div.innerHTML = `
            <div class="folder-icon" onclick="openDashCollectionFolder(${col.id}, '${window.escapeHtml(col.name)}', ${col.is_public})">
                <i class="ph-fill ph-folder"></i>
            </div>
            <div class="folder-info">
                <div style="display:flex; justify-content:space-between; align-items:center; ${headerPadding}">
                    <h3 onclick="openDashCollectionFolder(${col.id}, '${window.escapeHtml(col.name)}', ${col.is_public})">${window.escapeHtml(col.name)}</h3>
                    ${statusIcon}
                </div>
                <span>${col.item_count} itens</span>
            </div>
            ${contextMenuHtml}
        `;
        grid.appendChild(div);
    });
};

// --- ABRIR UMA COLEÇÃO ---
// --- ABRIR UMA COLEÇÃO (RENOMEADA PARA EVITAR CONFLITO COM PUBLIC.JS) ---
window.openDashCollectionFolder = async function(colId, colName, isPublic) {
    const gridFolders = document.getElementById('dash-collections-grid');
    const containerItems = document.getElementById('dash-collection-items');
    
    if(gridFolders) gridFolders.classList.add('hidden');
    
    if(containerItems) {
        containerItems.classList.remove('hidden');
        // Layout: Remove grid do pai, ativa bloco
        containerItems.classList.remove('prompt-grid'); 
        containerItems.style.display = 'block'; 
    }

    // Renderiza o cabeçalho
    window.renderCollectionHeader(colId, colName, isPublic);

    const itemsContainer = document.getElementById('col-items-grid');
    if(itemsContainer) itemsContainer.innerHTML = '<div class="loading"><i class="ph ph-spinner ph-spin"></i> Carregando...</div>';
    
    try {
        const res = await fetch(`${API_URL}?action=collection_items&id=${colId}`);
        const data = await res.json();
        const items = data.data || [];
        
        if(itemsContainer) {
            itemsContainer.innerHTML = '';
            
            if (items.length === 0) {
                itemsContainer.innerHTML = `
                    <div style="grid-column:1/-1; text-align:center; padding:60px 20px; color:var(--text-muted);">
                        <i class="ph ph-folder-open" style="font-size: 3rem; margin-bottom: 16px; opacity:0.5;"></i>
                        <p>Esta coleção está vazia.</p>
                        <button class="btn-outline btn-sm" onclick="loadUserCollectionsDash()" style="margin-top:10px;">Voltar</button>
                    </div>`;
                return;
            }

            items.forEach(prompt => {
                // Chama a função correta de criar card
                itemsContainer.appendChild(createCollectionCard(prompt, colId));
            });
        }
    } catch(e) { 
        if(itemsContainer) itemsContainer.innerHTML = '<p class="error-msg">Erro ao carregar itens.</p>';
        console.error(e);
    }
};

// --- RENDERIZA O CABEÇALHO COM CONTROLES (NOVA) ---
window.renderCollectionHeader = function(colId, colName, isPublic) {
    const container = document.getElementById('dash-collection-items');
    if(!container) return;

    const publicState = parseInt(isPublic) === 1;

    container.innerHTML = `
        <div class="collection-header-panel" style="margin-bottom: 30px;">
            <div class="col-header-info">
                <div style="display:flex; align-items:center; gap:12px;">
                    <button class="btn-icon" onclick="loadUserCollectionsDash()" title="Voltar para pastas">
                        <i class="ph-bold ph-arrow-left"></i>
                    </button>
                    <h2 style="margin:0;">${window.escapeHtml(colName)}</h2>
                </div>
                <div class="col-header-meta" style="margin-left: 38px; color: var(--text-muted);">
                    Gerencie os prompts salvos nesta pasta.
                </div>
            </div>

            <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 16px;">
                <div class="privacy-toggle-wrapper">
                    <span id="privacy-label-${colId}" style="font-size: 0.85rem; font-weight: 600; color: ${publicState ? 'var(--success)' : 'var(--text-muted)'};">
                        ${publicState ? '<i class="ph-fill ph-globe"></i> Pública' : '<i class="ph-fill ph-lock-key"></i> Privada'}
                    </span>
                    <label class="switch-sm">
                        <input type="checkbox" ${publicState ? 'checked' : ''} onchange="window.toggleCollectionPrivacy(${colId}, this.checked)">
                        <span class="slider round"></span>
                    </label>
                </div>

                <button class="btn-primary btn-sm ${publicState ? '' : 'hidden'}" id="btn-share-col-${colId}" onclick="window.copyCollectionLink(${colId}, '${window.escapeHtml(colName)}')">
                    <i class="ph-bold ph-share-network"></i> Compartilhar
                </button>
            </div>
        </div>
        
        <div class="prompt-grid" id="col-items-grid"></div>
    `;
};

// --- AÇÕES DE PRIVACIDADE E COMPARTILHAMENTO (NOVAS) ---
window.toggleCollectionPrivacy = async function(colId, isPublic) {
    try {
        // Feedback Visual Instantâneo
        const label = document.getElementById(`privacy-label-${colId}`);
        const btnShare = document.getElementById(`btn-share-col-${colId}`);
        const checkbox = event.target; // O input que disparou
        const switchBg = checkbox.nextElementSibling;
        const switchDot = switchBg.querySelector('div');

        if(label) {
            label.textContent = isPublic ? 'Pública' : 'Privada';
            label.style.color = isPublic ? 'var(--success)' : 'var(--text-muted)';
        }
        if(switchBg) switchBg.style.backgroundColor = isPublic ? 'var(--success)' : 'var(--bg-input)';
        if(switchDot) switchDot.style.left = isPublic ? '23px' : '3px';
        if(btnShare) btnShare.classList.toggle('hidden', !isPublic);

        // Envia ao servidor
        const res = await fetch(`${API_URL}?action=set_visibility`, {
            method: 'POST',
            body: JSON.stringify({ id: colId, is_public: isPublic ? 1 : 0 })
        });
        const data = await res.json();
        
        if (data.success) {
            window.showToast(isPublic ? 'Coleção agora é PÚBLICA.' : 'Coleção agora é PRIVADA.', 'success');
        } else {
            // Reverter se der erro (opcional)
            window.showToast(data.error || 'Erro ao atualizar.', 'error');
        }
    } catch (e) { 
        window.showToast('Erro de conexão.', 'error');
    }
};

window.copyCollectionLink = async function(colId, colName) {
    const btn = document.getElementById(`btn-share-col-${colId}`);
    const originalContent = btn ? btn.innerHTML : '';
    const longUrl = `${window.location.origin}/colecao/${colId}`;

    if(btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Gerando Link...';
    }

    try {
        // Tenta encurtar
        const res = await fetch(`${API_URL}?action=shorten_url`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ url: longUrl })
        });
        const data = await res.json();
        
        // Usa link curto se der certo, senão usa o longo
        const finalUrl = data.success ? data.short_url : longUrl;

        await navigator.clipboard.writeText(finalUrl);
        
        if(window.Sonner) window.Sonner.notify('Link copiado para a área de transferência!', 'success');
        
        if(btn) btn.innerHTML = '<i class="ph-bold ph-check"></i> Copiado!';

    } catch(e) {
        // Fallback para link longo se falhar API
        navigator.clipboard.writeText(longUrl);
        if(window.Sonner) window.Sonner.notify('Link copiado!', 'success');
    } finally {
        if(btn) {
            setTimeout(() => {
                btn.innerHTML = originalContent;
                btn.disabled = false;
            }, 2000);
        }
    }
};

// --- FUNÇÕES AUXILIARES DE COLEÇÃO ---
window.createCollectionCard = function(p, colId) {
    const div = document.createElement('div');
    
    // AQUI ESTÁ A DIFERENÇA: Usamos 'prompt-card' (Home) e não 'prompt-card-collection'
    div.className = 'prompt-card fade-in'; 
    div.id = `col-item-${p.id}`; 
    
    const safeContent = window.escapeHtml(p.content);
    const previewId = `col-prev-${p.id}`;

    div.innerHTML = `
        <div class="card-header-top">
            <div>
                <span class="badge cat" style="margin-bottom:8px;">${window.escapeHtml(p.tag || 'Geral')}</span>
                <h3 class="card-title">
                    ${window.escapeHtml(p.title)}
                </h3>
            </div>
            
            <button class="btn-like-card liked" onclick="removeItemFromCollection(${colId}, ${p.id}, this)" title="Remover desta coleção">
                <i class="ph-fill ph-bookmark-simple"></i>
            </button>
        </div>

        <div class="prompt-preview" id="${previewId}" onclick="this.classList.toggle('expanded')" style="cursor:pointer;" title="Clique para expandir">
            ${safeContent}
        </div>

        <div class="card-footer" style="margin-top: 16px;">
            <span style="font-size:0.8rem; color:var(--text-muted);">
                <i class="ph-fill ph-calendar-blank"></i> ${new Date(p.created_at).toLocaleDateString('pt-BR')}
            </span>
            
            <div style="display:flex; gap:8px;">
                <button class="btn-icon-action" onclick="document.getElementById('${previewId}').classList.toggle('expanded')">
                    <i class="ph ph-arrows-out-simple"></i>
                </button>
                <button class="btn-copy-sm" onclick="copyTextToClipboard('${safeContent.replace(/'/g, "\\'").replace(/\n/g, "\\n")}')">
                    <i class="ph ph-copy"></i> Copiar
                </button>
            </div>
        </div>
    `;
    return div;
};

window.removeItemFromCollection = function(colId, promptId, btnElement) {
    const performRemoval = async () => {
        if(btnElement) {
            btnElement.innerHTML = '<i class="ph ph-spinner ph-spin"></i>';
            btnElement.disabled = true;
        }

        try {
            const res = await fetch(`${API_URL}?action=toggle_collection_item`, {
                method: 'POST',
                headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken},
                body: JSON.stringify({ collection_id: colId, prompt_id: promptId })
            });
            const data = await res.json();
            
            if (data.success && data.action === 'removed') {
                if(window.Sonner) window.Sonner.notify('Removido da coleção.', 'success');
                
                const card = document.getElementById(`col-item-${promptId}`);
                if (card) {
                    card.style.transition = 'all 0.3s ease';
                    card.style.opacity = '0';
                    card.style.transform = 'scale(0.9)';
                    setTimeout(() => {
                        card.remove();
                        const grid = document.getElementById('col-items-grid');
                        if (grid && grid.children.length === 0) {
                            grid.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:40px; color:var(--text-muted);">Esta pasta ficou vazia.</div>';
                        }
                    }, 300);
                }
            } else {
                if(window.Sonner) window.Sonner.notify('Erro ao remover.', 'error');
                if(btnElement) {
                    btnElement.innerHTML = '<i class="ph-fill ph-bookmark-simple"></i>';
                    btnElement.disabled = false;
                }
            }
        } catch(e) { 
            if(window.Sonner) window.Sonner.notify('Erro de conexão.', 'error');
            if(btnElement) {
                btnElement.innerHTML = '<i class="ph-fill ph-bookmark-simple"></i>';
                btnElement.disabled = false;
            }
        }
    };

    if (window.Sonner && window.Sonner.confirm) {
        window.Sonner.confirm('Remover este prompt da coleção?', performRemoval);
    } else {
        if(confirm('Remover este prompt da coleção?')) performRemoval();
    }
};

window.copyTextToClipboard = function(text) {
    navigator.clipboard.writeText(text).then(() => {
        if(window.Sonner) window.Sonner.notify('Copiado!', 'success');
    }).catch(() => {
        if(window.Sonner) window.Sonner.notify('Erro ao copiar.', 'error');
    });
};

window.createCollectionDash = async function() {
    const name = prompt("Nome da nova coleção:");
    if (!name || !name.trim()) return;
    try {
        const res = await fetch(`${API_URL}?action=create_collection`, { method: 'POST', headers: { 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ name: name }) });
        if ((await res.json()).success) { showToast('Criado!'); window.loadUserCollectionsDash(); } 
        else showToast('Erro.', 'error');
    } catch (e) { showToast('Erro.', 'error'); }
};

window.reqRenameCollection = async function() {
    const newName = prompt("Novo nome:", activeContextCol.name);
    if (!newName) return;
    const res = await fetch(`${API_URL}?action=rename_collection`, { method: 'POST', headers: {'X-CSRF-Token': csrfToken}, body: JSON.stringify({ id: activeContextCol.id, name: newName }) });
    if ((await res.json()).success) { showToast('Renomeado!'); window.loadUserCollectionsDash(); }
};

window.reqDeleteCollection = async function() {
    Sonner.confirm(`Apagar pasta "${activeContextCol.name}"?`, async () => {
        const res = await fetch(`${API_URL}?action=delete_collection`, { method: 'POST', headers: {'X-CSRF-Token': csrfToken}, body: JSON.stringify({ id: activeContextCol.id }) });
        if ((await res.json()).success) { showToast('Apagada.'); window.loadUserCollectionsDash(); }
    });
};

// Filtros
window.filterDashStatus = function(status, btn) {
    dashState.prompts.status = status;
    dashState.prompts.offset = 0;
    if(btn && btn.parentElement) {
        btn.parentElement.querySelectorAll('.tag-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }
    window.fetchAdminPrompts();
};

window.filterDashTag = function(tag, btn) {
    dashState.prompts.tag = tag;
    dashState.prompts.offset = 0;
    if(btn) {
        const container = btn.closest('.tags-container');
        if(container) {
            container.querySelectorAll('.tag-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        }
    }
    window.fetchAdminPrompts();
};

window.debounceSearchPrompts = function() {
    clearTimeout(dashState.timeouts.prompt);
    dashState.prompts.search = document.getElementById('prompts-search-input').value;
    dashState.timeouts.prompt = setTimeout(() => window.fetchAdminPrompts(), 400);
};

window.filterBlogStatus = function(status, btn) {
    dashState.blog.status = status;
    if(btn) {
        const container = btn.closest('.tags-container');
        if(container) {
            container.querySelectorAll('.tag-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        }
    }
    window.fetchAdminBlog();
};

window.debounceSearchBlog = function() {
    clearTimeout(dashState.timeouts.blog);
    dashState.blog.search = document.getElementById('blog-search-input').value;
    dashState.timeouts.blog = setTimeout(() => window.fetchAdminBlog(), 400);
};

// --- FUNÇÕES DE CONTEXT MENU (NOVA LÓGICA) ---

// Esconde todos os menus abertos no documento
window.hideAllContextMenus = function() {
    document.querySelectorAll('.context-menu-dropdown.active').forEach(menu => {
        menu.classList.remove('active');
    });
    // Remove o listener do body para não fechar menus que não estão abertos
    document.body.removeEventListener('click', window.hideAllContextMenus);
};

// Mostra o menu específico
window.showContextMenu = function(event, colId, colName, isPublic) {
    event.preventDefault();
    event.stopPropagation(); // Impede que o clique subjacente abra a pasta
    
    // Esconde todos os outros antes de abrir o novo
    window.hideAllContextMenus(); 
    
    const menu = document.getElementById(`context-menu-${colId}`);
    if (menu) {
        menu.classList.add('active');
    }
    
    // Adiciona listener para fechar o menu ao clicar fora (executa uma vez)
    // Pequeno delay para evitar que o clique atual feche o menu imediatamente
    setTimeout(() => {
        document.body.addEventListener('click', window.hideAllContextMenus, { once: true });
    }, 10);
};

// Placeholder para a função Renomear (usa prompt simples)
window.renameCollectionPrompt = function(colId, currentName) {
    // Implementação temporária com prompt nativo
    const newName = prompt(`Renomear coleção "${currentName}":`, currentName);
    
    if (newName && newName.trim() !== '' && newName !== currentName) {
        // Assume que você tem uma função renameCollection(id, newName) no admin.js
        window.renameCollection(colId, newName.trim()); 
    }
};

// Placeholder para a função renameCollection (para evitar ReferenceError)
window.renameCollection = async function(colId, newName) {
    // 1. Feedback visual
    window.showToast('Renomeando...', 'info');

    try {
        const res = await fetch(`${API_URL}?action=rename_collection`, {
            method: 'POST',
            body: JSON.stringify({ id: colId, name: newName })
        });
        const data = await res.json();
        
        if (data.success) {
            window.showToast('Coleção renomeada!', 'success');
            // 2. Recarrega a lista para mostrar a mudança
            window.loadUserCollectionsDash(); 
        } else {
            window.showToast(data.error || 'Erro ao renomear.', 'error');
        }
    } catch (e) { 
        window.showToast('Erro de conexão.', 'error');
    }
};

// =========================================================
// 2. DASHBOARD: SISTEMA DE ROTAS SEPARADAS (Admin vs User)
// =========================================================

// Função Principal (O "Roteador")
window.initDashboardHome = function(dateRangeStr = '') {
    // Segurança básica
    if (!window.currentUser || !window.currentUser.logged_in) return;

    const isAdmin = window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin === 1;

    // Decide qual painel carregar
    if (isAdmin) {
        loadAdminDashboard(dateRangeStr);
    } else {
        loadUserDashboard();
    }
};

// --- ROTA 1: DASHBOARD DO ADMINISTRADOR (Completa) ---
window.loadAdminDashboard = async function(dateRangeStr = '') {
    // 1. Liga os elementos visuais de Admin
    toggleAdminUI(true);

    // 2. Prepara URL de estatísticas
    let url = `${API_URL}?action=stats`;
    
    // Tratamento de datas (Flatpickr)
    if (dateRangeStr) {
        let parts = [];
        if (dateRangeStr.includes(' até ')) parts = dateRangeStr.split(' até ');
        else if (dateRangeStr.includes(' to ')) parts = dateRangeStr.split(' to ');
        else parts = [dateRangeStr, dateRangeStr];

        if (parts.length === 2) url += `&start_date=${parts[0]}&end_date=${parts[1]}`;
    }

    try {
        const res = await fetch(url, { headers: {'X-CSRF-Token': csrfToken} });
        if (!res.ok) return; // Silencia erros se houver

        const data = await res.json();

        // A. Renderiza Cards Numéricos
        if (data.cards) {
            updateDashCard('stat-total-prompts', data.cards.total_prompts);
            updateDashCard('stat-total-users', data.cards.total_users);
            updateDashCard('stat-pending', data.cards.pending_count);
            updateDashCard('stat-usage', data.cards.total_usage);
        }

        // B. Renderiza Gráficos (Chart.js)
        if (data.charts && typeof window.renderCharts === 'function') {
            window.renderCharts(data.charts);
        }

        // C. Renderiza Lista de Prompts (Global)
        if (data.recent_prompts) {
            window.renderRecentPromptsWidget(data.recent_prompts, 'Atividade Recente (Global)');
        }

        // D. Renderiza Lista de Usuários (CORREÇÃO AQUI)
        if (data.recent_users) {
            renderRecentUsersWidget(data.recent_users);
        }

    } catch (e) {
        console.error("Erro Admin Dash:", e);
    }
};

// --- ROTA 2: DASHBOARD DO USUÁRIO (Simplificada: Boas-vindas + Lista) ---
window.loadUserDashboard = async function() {
    // 1. Desliga elementos de Admin (Limpeza Visual)
    toggleAdminUI(false);

    // 2. Prepara o Container Principal
    const container = document.getElementById('dash-home');
    if (!container) return;

    // Pega o nome do usuário da sessão local (sem requisição extra)
    const user = window.currentUser ? window.currentUser.user : {};
    const userName = user.first_name || user.username || 'Criador';

    // 3. Injeta o Banner de Boas-vindas (HTML Direto)
    // Verifica se já existe para não duplicar, ou limpa e recria
    let userContent = document.getElementById('user-dash-content');
    if (!userContent) {
        userContent = document.createElement('div');
        userContent.id = 'user-dash-content';
        userContent.className = 'fade-in';
        
        // Insere logo no início do container
        const filterBar = container.querySelector('.dash-filters-bar');
        if (filterBar) filterBar.insertAdjacentElement('afterend', userContent);
        else container.prepend(userContent);
    }

    // O Layout simplificado e elegante
    userContent.innerHTML = `
        <div style="
            background: linear-gradient(135deg, var(--bg-card) 0%, rgba(59, 130, 246, 0.05) 100%);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 40px 20px;
            margin-bottom: 30px;
            text-align: center;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 16px;
        ">
            <div style="background: var(--bg-input); padding: 16px; border-radius: 50%; color: var(--primary); margin-bottom: 8px;">
                <i class="ph-fill ph-sparkle" style="font-size: 2rem;"></i>
            </div>
            
            <div>
                <h1 style="margin: 0; font-size: 1.8rem; letter-spacing: -0.5px; color: var(--text-main);">
                    Olá, ${window.escapeHtml(userName)}! 👋
                </h1>
                <p style="color: var(--text-muted); margin-top: 8px; max-width: 500px; line-height: 1.5;">
                    Pronto para criar algo incrível hoje? Compartilhe suas ideias com a comunidade.
                </p>
            </div>

            <button class="btn" onclick="openPromptEditor()" style="padding: 12px 32px; font-size: 1rem; margin-top: 10px; box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);">
                <i class="ph-bold ph-plus"></i> Novo Prompt
            </button>
        </div>

        <div style="margin-top: 20px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
                <h3 style="margin: 0; font-size: 1.1rem;">Últimos Envios</h3>
            </div>
            
            <div id="user-prompts-list-container" style="display: flex; flex-direction: column; gap: 12px;">
                <div class="loading"><i class="ph ph-spinner ph-spin"></i> Carregando...</div>
            </div>
        </div>
    `;

    // 4. Busca os Prompts (Endpoint padrão, seguro e testado)
    const url = `${API_URL}?action=prompts&filter=mine&limit=5`;

    try {
        const res = await fetch(url); 
        const data = await res.json();
        
        // Normaliza a resposta (se vier {data: []} ou direto [])
        const prompts = data.data || data || [];
        
        const listContainer = document.getElementById('user-prompts-list-container');
        if (!listContainer) return;

        listContainer.innerHTML = ''; // Limpa o loading

        if (prompts.length === 0) {
            listContainer.innerHTML = `
                <div style="text-align: center; padding: 30px; border: 1px dashed var(--border); border-radius: 8px; color: var(--text-muted);">
                    <i class="ph ph-tray" style="font-size: 1.5rem; margin-bottom: 10px; opacity: 0.5;"></i>
                    <p>Você ainda não criou nenhum prompt.</p>
                </div>`;
        } else {
            // Renderiza cada item da lista manualmente para ter controle total do design
            prompts.forEach(p => {

                const item = document.createElement('div');
                item.className = 'recent-item fade-in';
                item.style.cssText = 'padding: 16px; background: var(--bg-card); border: 1px solid var(--border); border-radius: 12px; display: flex; justify-content: space-between; align-items: center; transition: all 0.2s; cursor: default;';
                
                item.innerHTML = `
                    <div style="display: flex; align-items: center; gap: 16px;">
                        <div style="width: 40px; height: 40px; background: var(--bg-input); border-radius: 8px; display: flex; align-items: center; justify-content: center; color: var(--primary);">
                            <i class="ph-fill ph-terminal-window" style="font-size: 1.2rem;"></i>
                        </div>
                        <div>
                            <div style="font-weight: 600; color: var(--text-main); margin-bottom: 4px;">${window.escapeHtml(p.title)}</div>
                            <div style="font-size: 0.8rem; color: var(--text-muted); display: flex; gap: 10px;">
                                <span><i class="ph ph-calendar"></i> ${new Date(p.created_at).toLocaleDateString('pt-BR')}</span>
                            </div>
                        </div>
                    </div>
                `;
                listContainer.appendChild(item);
            });
        }

    } catch (e) {
        console.error("Erro User Dash:", e);
        const listContainer = document.getElementById('user-prompts-list-container');
        if(listContainer) listContainer.innerHTML = '<p style="padding:20px; color:var(--danger); text-align:center;">Não foi possível carregar seus prompts.</p>';
    }
};

// --- FUNÇÕES AUXILIARES ---

// Liga/Desliga a interface administrativa
function toggleAdminUI(show) {
    const displayFlex = show ? 'flex' : 'none';
    const displayGrid = show ? 'grid' : 'none';
    const displayBlock = show ? 'block' : 'none';

    // 1. A Grade de Gráficos (As duas caixas grandes)
    const chartsGrid = document.querySelector('#dash-home .charts-grid');
    if (chartsGrid) chartsGrid.style.display = displayGrid;

    // 2. Os Cards de Estatísticas (Total, Usuários, etc)
    const statsGrid = document.getElementById('admin-stats-grid');
    if (statsGrid) statsGrid.style.display = displayGrid;

    // 3. Barra de Filtros (Data)
    const filterBar = document.querySelector('#dash-home .dash-filters-bar');
    if (filterBar) filterBar.style.display = displayFlex;

    // 4. Sidebar de Admin (Lista de Usuários Recentes)
    const adminSidebar = document.getElementById('admin-sidebar-panels');
    if (adminSidebar) adminSidebar.style.display = displayFlex;

    // 5. Botão de Gerenciar
    const btnManage = document.getElementById('btn-admin-manage-prompts');
    if (btnManage) btnManage.style.display = displayBlock;

    // --- CORREÇÃO: Esconde a lista de "Atividade Recente" do Admin ---
    const adminRecentList = document.getElementById('list-recent-prompts');
    if (adminRecentList) {
        // Encontra o cartão (card) que envolve a lista para esconder a caixa toda
        // (Procura o pai .admin-card ou .card mais próximo)
        const parentCard = adminRecentList.closest('.admin-card') || adminRecentList.parentElement;
        if (parentCard) {
            parentCard.style.display = displayBlock; // Se show=false, vira none
        }
    }
}

// Atualiza números nos cards
function updateDashCard(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value !== undefined ? value : 0;
}

// Renderiza a lista de prompts (Genérico)
window.renderRecentPromptsWidget = function(prompts, titleText) {
    // Atualiza o título da seção
    const titleEl = document.getElementById('recent-prompts-title');
    if (titleEl) titleEl.textContent = titleText;

    const list = document.getElementById('list-recent-prompts');
    if (!list) return;
    
    list.innerHTML = '';
    
    if (!prompts || prompts.length === 0) {
        list.innerHTML = '<div style="padding:20px; text-align:center; color:var(--text-muted);">Nenhum prompt encontrado.</div>';
        return;
    }

    prompts.forEach(p => {
        const item = document.createElement('div');
        item.className = 'recent-item fade-in';
        item.style.cssText = 'padding: 12px; border-bottom: 1px solid var(--border); display:flex; justify-content:space-between; align-items:center; cursor:pointer;';
        item.onclick = () => { if(window.loadPromptView) window.loadPromptView(p.id); };

        // Badge de Status (Só mostra se tiver status, user comum as vezes não vê status pendente dependendo da API)
        let statusBadge = '';
        if (p.status === 'approved') statusBadge = '<span class="badge success" style="font-size:0.7rem;">Aprovado</span>';
        else if (p.status === 'pending') statusBadge = '<span class="badge warning" style="font-size:0.7rem;">Pendente</span>';
        else if (p.status === 'rejected') statusBadge = '<span class="badge danger" style="font-size:0.7rem;">Rejeitado</span>';
        else statusBadge = '<span class="badge" style="font-size:0.7rem; opacity:0.7">Geral</span>';

        item.innerHTML = `
            <div style="overflow:hidden; display:flex; align-items:center; gap:10px;">
                <i class="ph-fill ph-chat-circle-text" style="color:var(--primary);"></i>
                <div style="display:flex; flex-direction:column;">
                    <span style="font-weight:500; color:var(--text-main); font-size:0.95rem;">${window.escapeHtml(p.title)}</span>
                    <span style="font-size:0.75rem; color:var(--text-muted);">${new Date(p.created_at).toLocaleDateString('pt-BR')}</span>
                </div>
            </div>
            <div>${statusBadge}</div>
        `;
        list.appendChild(item);
    });
};

// Função principal chamada ao abrir o dashboard
window.initDashboardStats = function() {
    const isAdmin = window.currentUser && (window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin);

    const dateInput = document.getElementById('dash-date-range');
    
    if (dateInput && isAdmin) {
        // Se já tiver uma instância, não recria
        if (!dateInput._flatpickr) {
            flatpickr(dateInput, {
                mode: "range",
                dateFormat: "Y-m-d",
                defaultDate: [
                    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30 dias atrás
                    new Date() // Hoje
                ],
                locale: "pt", 
                onClose: function(selectedDates, dateStr, instance) {
                    if (selectedDates.length === 2) {
                        initDashboardHome(dateStr); // Busca dados ao fechar seleção
                    }
                }
            });
        }
    }

    window.initDashboardHome(); 
};

window.renderCharts = function(chartData) {
    if (typeof Chart === 'undefined') return;

    // Função interna para criar/atualizar gráfico
    const createChart = (canvasId, label, rawData, color, bgColor) => {
        const ctx = document.getElementById(canvasId);
        if (!ctx) return;
        
        // Destrói instância antiga se existir
        if (ctx.chartInstance) ctx.chartInstance.destroy();

        // --- CORREÇÃO AQUI ---
        // 1. Detecta os DADOS: Se for objeto (estrutura nova do PHP), pega .data. Se for array, usa direto.
        const actualData = (rawData && rawData.data) ? rawData.data : rawData;

        // 2. Detecta as LABELS: Se o objeto tiver labels próprias, usa. Senão, usa as globais.
        const actualLabels = (rawData && rawData.labels) ? rawData.labels : chartData.labels;
        // ---------------------

        ctx.chartInstance = new Chart(ctx, {
            type: canvasId === 'chart-users' ? 'line' : 'bar',
            data: {
                labels: actualLabels, // Usa as labels corretas
                datasets: [{
                    label: label,
                    data: actualData, // Usa o array numérico limpo
                    borderColor: color,
                    backgroundColor: bgColor,
                    borderWidth: 2,
                    tension: 0.4,
                    fill: true,
                    borderRadius: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#a1a1aa' } },
                    x: { grid: { display: false }, ticks: { color: '#a1a1aa' } }
                }
            }
        });
    };

    // Renderiza os dois gráficos
    if (chartData.users) {
        createChart('chart-users', 'Novos Usuários', chartData.users, '#10b981', 'rgba(16, 185, 129, 0.1)');
    }
    if (chartData.prompts) {
        createChart('chart-prompts', 'Prompts Criados', chartData.prompts, '#3b82f6', '#3b82f6');
    }
};

window.triggerNewsletterBlast = async function() {
    if (!confirm("Tem certeza que deseja enviar e-mail para TODOS os usuários?")) return;
    
    showToast("Iniciando disparo...", "info");
    try {
        const res = await fetch(`${API_URL}?action=trigger_newsletter`, { // Note que precisei ajustar o nome da action
            method: 'POST',
            headers: {'X-CSRF-Token': csrfToken}
        });
        const data = await res.json();
        if (data.success) showToast("Newsletter enviada!", "success");
        else showToast(data.error || "Erro ao enviar", "error");
    } catch (e) {
        showToast("Erro de conexão", "error");
    }
};