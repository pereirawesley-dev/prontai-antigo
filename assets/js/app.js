/**
 * assets/js/app.js
 * Versão Final: Sistema Sonner Stand-Alone (Autossuficiente)
 * Integração: Auth, Tema e Notificações Blindadas.
 */

// --- 1. CONFIGURAÇÃO E VARIÁVEIS GLOBAIS ---
// Define API_URL garantindo compatibilidade com subpastas
if (typeof window.API_URL === 'undefined') {
    window.API_URL = window.location.origin + '/api.php';
}

// Inicializa variáveis globais de segurança (Fallback)
if (typeof window.csrfToken === 'undefined') window.csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || '';
if (typeof window.currentUser === 'undefined') window.currentUser = null;
window.userSavedIds = []; 

// --- 2. SISTEMA SONNER (TOAST) - INJEÇÃO TOTAL ---
// Este módulo injeta seu próprio CSS e HTML. Funciona independente do style.css.

window.Sonner = {
    // Inicializador: Injeta estilos e cria o container
    init: () => {
        // 1. Injeta o CSS do Sonner no <head> se não existir
        if (!document.getElementById('sonner-styles')) {
            const style = document.createElement('style');
            style.id = 'sonner-styles';
            style.innerHTML = `
                #sonner-toaster {
                    position: fixed !important;
                    top: 24px !important;
                    left: 50% !important;
                    transform: translateX(-50%) !important;
                    z-index: 2147483647 !important; /* Camada Máxima (32bit int) */
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    gap: 10px;
                    pointer-events: none;
                    width: auto;
                    min-width: 320px;
                    max-width: 90vw;
                }
                .sonner-card {
                    background: #18181b; /* Zinc 900 */
                    border: 1px solid #27272a; /* Zinc 800 */
                    color: #fff;
                    padding: 14px 20px;
                    border-radius: 50px;
                    box-shadow: 0 10px 40px rgba(0,0,0,0.6);
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    pointer-events: auto;
                    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                    font-size: 14px;
                    font-weight: 500;
                    opacity: 0;
                    transform: translateY(-20px);
                    transition: all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
                }
                .sonner-card.visible { opacity: 1; transform: translateY(0); }
                
                /* Botões de Confirmação */
                .sonner-actions { margin-left: 12px; display: flex; gap: 8px; }
                .sonner-btn { cursor: pointer; padding: 6px 14px; border-radius: 20px; border:none; font-weight:600; font-size:0.85rem; }
                .sonner-btn.confirm { background: #3b82f6; color: white; }
                .sonner-btn.cancel { background: transparent; border: 1px solid #3f3f46; color: #a1a1aa; }
                .sonner-btn:hover { opacity: 0.9; }
            `;
            document.head.appendChild(style);
        }

        // 2. Cria o Container no <body> se não existir
        if (!document.getElementById('sonner-toaster')) {
            const container = document.createElement('div');
            container.id = 'sonner-toaster';
            document.body.appendChild(container);
        }
    },

    notify: (msg, type = 'success') => {
        window.Sonner.init(); // Garante que tudo existe
        const container = document.getElementById('sonner-toaster');
        
        const card = document.createElement('div');
        card.className = 'sonner-card';
        
        // Ícones SVG inline (Não depende de Phosphor Icons ou Network)
        let icon = '';
        if(type === 'success') icon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#10b981"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>`;
        else if(type === 'error') icon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#ef4444"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>`;
        else icon = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#3b82f6"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z"/></svg>`;

        card.innerHTML = `${icon}<span>${msg}</span>`;
        container.appendChild(card);

        // Animação de entrada
        requestAnimationFrame(() => {
            setTimeout(() => card.classList.add('visible'), 10);
        });

        // Auto remove após 4s
        setTimeout(() => {
            card.classList.remove('visible'); // Fade out
            setTimeout(() => card.remove(), 300); // Remove do DOM
        }, 4000);
    },

    confirm: (msg, onConfirm) => {
        window.Sonner.init();
        const container = document.getElementById('sonner-toaster');
        container.innerHTML = ''; // Limpa anteriores para focar na decisão

        const card = document.createElement('div');
        card.className = 'sonner-card'; 
        
        card.innerHTML = `
            <span>${msg}</span>
            <div class="sonner-actions">
                <button class="sonner-btn cancel" id="sonner-cancel">Cancelar</button>
                <button class="sonner-btn confirm" id="sonner-ok">Confirmar</button>
            </div>
        `;
        container.appendChild(card);
        
        requestAnimationFrame(() => card.classList.add('visible'));

        card.querySelector('#sonner-cancel').onclick = () => {
            card.classList.remove('visible');
            setTimeout(() => card.remove(), 300);
        };
        
        card.querySelector('#sonner-ok').onclick = async () => {
            const btn = card.querySelector('#sonner-ok');
            btn.innerHTML = '...';
            btn.style.pointerEvents = 'none';
            try {
                if (typeof onConfirm === 'function') await onConfirm();
            } catch (e) {
                window.showToast('Erro ao processar', 'error');
            } finally {
                card.classList.remove('visible');
                setTimeout(() => card.remove(), 300);
            }
        };
    }
};

// Atalho Global (Compatibilidade com admin.js, public.js, etc)
window.showToast = (msg, type) => window.Sonner.notify(msg, type);


// --- 3. FUNÇÕES DE SISTEMA (AUTH, TEMA, UI) ---

window.initSecurity = async function() {
    try {
        const res = await fetch(`${window.API_URL}?action=get_csrf`);
        const data = await res.json();
        if(data.token) window.csrfToken = data.token;
    } catch (e) { /* Silencioso se falhar */ }
};

window.initTheme = function() {
    const savedTheme = localStorage.getItem('prontai_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    window.updateThemeIcon(savedTheme);
};

window.toggleTheme = function() {
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('prontai_theme', newTheme);
    window.updateThemeIcon(newTheme);
};

window.updateThemeIcon = function(theme) {
    const iconClass = theme === 'light' ? 'ph-fill ph-sun' : 'ph-fill ph-moon';
    const ids = ['theme-icon', 'mobile-theme-icon', 'sidebar-theme-icon'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if(el) el.className = iconClass;
    });
};

window.toggleBodyScroll = function(lock) {
    document.body.classList.toggle('no-scroll', lock);
};

window.closeModal = function(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        window.toggleBodyScroll(false);
        if(modalId === 'prompt-editor-modal' && typeof window.resetPromptForm === 'function') window.resetPromptForm();
    }
};

window.escapeHtml = function(unsafe) {
    if (!unsafe) return "";
    return unsafe.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
};


// --- 4. DASHBOARD & UI LOGIC ---

window.toggleDashboard = function(show) {
    const dash = document.getElementById('dashboard-container');
    const pub = document.getElementById('public-container');
    
    if (pub) pub.classList.toggle('hidden', show);
    if (dash) dash.classList.toggle('hidden', !show);
    document.body.classList.toggle('dashboard-active', show);
    
    // REMOVA ESTA LINHA ABAIXO:
    // if(nav) nav.classList.toggle('hidden', show); 
    
    if (show && window.currentUser && window.currentUser.user) {
        window.updateSidebarUserInfo();
        // Inicializa view se necessário
        const visible = document.querySelector('.dash-view:not(.hidden)');
        if(!visible && typeof window.showDashView === 'function') {
            const isAdmin = window.currentUser.user.is_admin || window.currentUser.user.role === 'admin';
            window.showDashView(isAdmin ? 'dash-home' : 'dash-user-home', null);
        }
    }
};

window.updateSidebarUserInfo = function() {
    if(window.currentUser?.user) {
        const u = window.currentUser.user;
        
        // 1. Atualiza Nome e Cargo na Sidebar
        const nameEl = document.querySelector('.user-name-sm');
        const roleEl = document.querySelector('.user-role-sm');
        
        // Nome de exibição seguro
        const displayName = u.first_name || u.username || 'Usuário';
        
        if(nameEl) nameEl.textContent = displayName;
        if(roleEl) roleEl.textContent = (u.role === 'admin' || u.is_admin) ? 'Administrador' : 'Membro';
        
        // 2. --- ATUALIZA AVATAR (A Mágica) ---
        const avatarContainer = document.querySelector('.user-avatar-sm');
        if (avatarContainer) {
            // Limpa o conteúdo atual (ícone antigo)
            avatarContainer.innerHTML = ''; 
            
            if (u.avatar && u.avatar.trim() !== '') {
                // Se tiver imagem, cria a tag IMG
                const img = document.createElement('img');
                img.src = u.avatar;
                img.alt = displayName;
                // Estilo inline para garantir preenchimento perfeito
                img.style.width = '100%';
                img.style.height = '100%';
                img.style.objectFit = 'cover';
                img.style.borderRadius = '50%';
                
                avatarContainer.appendChild(img);
                
                // Remove o fundo colorido padrão para mostrar apenas a foto
                avatarContainer.style.background = 'transparent';
            } else {
                // Se não tiver imagem, restaura o ícone padrão
                avatarContainer.innerHTML = '<i class="ph ph-user"></i>';
                avatarContainer.style.background = ''; // Volta a cor do CSS (var(--primary))
            }
        }
        
        // 3. Alterna os Menus (Admin vs User)
        const adminMenu = document.getElementById('admin-menu-items');
        const userMenu = document.getElementById('user-menu-items');
        
        const isAdmin = (u.role === 'admin' || u.is_admin);
        
        if(adminMenu) adminMenu.classList.toggle('hidden', !isAdmin);
        if(userMenu) userMenu.classList.toggle('hidden', isAdmin);
    }
};

window.fetchUserSavedIds = async function() {
    if (!window.currentUser) { window.userSavedIds = []; return; }
    try {
        const res = await fetch(`${window.API_URL}?action=get_saved_ids`);
        if (res.ok) window.userSavedIds = await res.json();
    } catch(e) { window.userSavedIds = []; } 
};

window.requestLogout = function() {
    window.Sonner.confirm('Deseja sair?', async () => {
        try { await fetch(`${window.API_URL}?action=logout`); } catch (e) {} finally { window.location.href = '/'; }
    });
};

window.checkOnboardingRequirement = function() {
    // 1. Verifica se temos usuário logado na memória
    if (!window.currentUser || !window.currentUser.logged_in) return;

    const u = window.currentUser.user;
    const modal = document.getElementById('onboarding-modal');

    if (!modal) return;

    // 2. CRITÉRIO: Se faltar Nome, Sobrenome, Username ou Data de Nascimento
    // Ajuste conforme a realidade do seu banco (ex: às vezes vem como null, às vezes string vazia)
    const isIncomplete = !u.first_name || !u.last_name || !u.username || !u.birth_date || 
                         u.first_name === '' || u.username.startsWith('user_'); // Exemplo: user_123 gerado auto

    if (isIncomplete) {
        // Mostra o modal adicionando a classe .active
        modal.classList.add('active');
        
        // Opcional: Preencher campos que já existam (ex: email ou parte do nome)
        if(u.first_name) document.getElementById('ob-first-name').value = u.first_name;
        if(u.last_name) document.getElementById('ob-last-name').value = u.last_name;
    } else {
        // Se estiver tudo ok, garante que está fechado
        modal.classList.remove('active');
    }
};

window.openOnboardingModal = function() {
    const modal = document.getElementById('onboarding-modal');
    if (!modal) return;
    const u = window.currentUser.user;
    const setVal = (id, v) => { const el = document.getElementById(id); if(el) el.value = v || ''; };
    setVal('ob-first-name', u.first_name);
    setVal('ob-last-name', u.last_name);
    setVal('ob-username', u.username);
    setVal('ob-birth-date', u.birth_date);
    modal.classList.remove('hidden');
    document.body.classList.add('onboarding-active');
};

window.submitOnboarding = async function(e) {
    e.preventDefault();
    const f = document.getElementById('ob-first-name').value;
    const l = document.getElementById('ob-last-name').value;
    const u = document.getElementById('ob-username').value;
    const b = document.getElementById('ob-birth-date').value;

    if(!f || !l || !u || !b) return window.showToast('Preencha tudo.', 'error');

    const btn = e.target.querySelector('button');
    const txt = btn.innerHTML;
    btn.disabled = true; btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i>';

    try {
        const res = await fetch(`${window.API_URL}?action=update_profile`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': window.csrfToken },
            body: JSON.stringify({ first_name: f, last_name: l, username: u, birth_date: b })
        });
        const d = await res.json();
        if(d.success) {
            window.showToast('Pronto!', 'success');
            if(window.currentUser?.user) Object.assign(window.currentUser.user, {first_name:f, last_name:l, username:u, birth_date:b});
            document.getElementById('onboarding-modal').classList.add('hidden');
            document.body.classList.remove('onboarding-active');
            window.toggleDashboard(true);
        } else {
            window.showToast(d.error || 'Erro.', 'error');
        }
    } catch(err) { window.showToast('Erro de conexão.', 'error'); } 
    finally { btn.disabled = false; btn.innerHTML = txt; }
};

window.formatDateBR = function(d) {
    if(!d) return '-';
    const dt = new Date(d);
    return isNaN(dt) ? '-' : dt.toLocaleDateString('pt-BR');
};

// --- SHADCN DATE PICKER INIT ---
window.initDatePickers = function() {
    // Configuração Base (Português)
    const commonConfig = {
        locale: "pt", 
        disableMobile: "true", // Força usar o nosso tema bonito mesmo no celular
        theme: "dark",
        dateFormat: "Y-m-d H:i:s", // Formato que o banco entende
        altInput: true, // Cria um input visual falso
        altFormat: "j \\d\\e F, Y às H:i", // Ex: 18 de Dezembro, 2025 às 14:30
    };

    // 1. Campo de Agendamento do Blog
    const scheduleInput = document.getElementById('post-scheduled-at');
    
    if (scheduleInput && !scheduleInput._flatpickr) {
        scheduleInput.classList.add('date-picker-input');
        
        flatpickr(scheduleInput, {
            ...commonConfig,
            enableTime: true, // Habilita hora
            time_24hr: true,
            minDate: "today", // Não permite agendar no passado
            placeholder: "Agendar publicação..."
        });
    }

    // 2. Campo de Data de Nascimento (Perfil) - Se houver
    const birthInput = document.getElementById('prof-birth-date');
    if (birthInput && !birthInput._flatpickr) {
        birthInput.classList.add('date-picker-input');
        flatpickr(birthInput, {
            locale: "pt",
            dateFormat: "Y-m-d",
            altInput: true,
            altFormat: "j \\d\\e F, Y",
            maxDate: "today"
        });
    }
};

// --- PRELOADER CONTROLLER ---
window.addEventListener('load', () => {
    document.body.style.overflow = 'auto';

    const preloader = document.getElementById('preloader');
    if (preloader) {
        preloader.classList.add('fade-out');
        
        setTimeout(() => {
            preloader.style.display = 'none';
        }, 500);
    }
});

// Auto-init ao carregar página (garantia)
document.addEventListener('DOMContentLoaded', () => {
    if(typeof window.initDatePickers === 'function') window.initDatePickers();
});

// --- INIT ---
document.addEventListener('DOMContentLoaded', async () => {
    window.Sonner.init(); // Prepara os estilos imediatamente
    window.initTheme();
    await window.initSecurity();
});