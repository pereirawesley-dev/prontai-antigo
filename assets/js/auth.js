// assets/js/auth.js - VERSÃO CORRIGIDA (Onboarding Forçado)

async function checkSession() {
    try {
        // Força envio de cookies com credentials: include
        const res = await fetch(`${API_URL}?action=check_session`, {
            method: 'GET',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include' 
        });
        
        const data = await res.json();

        if (data.logged_in) {
            // Atualiza Globais Críticas
            window.currentUser = data; 
            
            // Atualiza token CSRF se vier na resposta
            if (data.csrf_token) {
                window.csrfToken = data.csrf_token;
            }

            updateUIForLogin(true);
            
            // CORREÇÃO: Verifica Onboarding SEMPRE que estiver logado
            // Removemos a restrição 'dashboard-active' pois o F5 carrega antes do painel abrir
            if (typeof checkOnboardingRequirement === 'function') {
                // Pequeno delay para garantir que o DOM do app.js esteja pronto
                setTimeout(() => checkOnboardingRequirement(), 100);
            }

        } else {
            window.currentUser = null;
            updateUIForLogin(false);
        }
        return data;
    } catch (e) {
        console.error("Erro sessão:", e);
        return { logged_in: false };
    }
}

// Atualiza a interface baseada no estado de login
function updateUIForLogin(isLoggedIn) {
    const body = document.body;
    const dashboardContainer = document.getElementById('dashboard-container');
    const publicNav = document.querySelector('.public-nav');
    
    if (isLoggedIn) {
        body.classList.add('logged-in');
        
        // Atualiza Sidebar
        if (window.currentUser && window.currentUser.user) {
            const u = window.currentUser.user;
            const nameEl = document.querySelector('.user-name-sm');
            const roleEl = document.querySelector('.user-role-sm');
            
            // Tratamento seguro para valores nulos
            const displayName = u.first_name || u.username || 'Usuário';
            
            if (nameEl) nameEl.textContent = displayName;
            if (roleEl) roleEl.textContent = (u.role === 'admin' || u.is_admin) ? 'Administrador' : 'Membro';
        }
    } else {
        body.classList.remove('logged-in');
        if (dashboardContainer) dashboardContainer.classList.add('hidden');
        if (publicNav) publicNav.classList.remove('hidden');
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const originalText = btn.innerText;
    
    // Feedback visual de carregamento
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Entrando...';

    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData.entries());

    try {
        const res = await fetch(`${API_URL}?action=login`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            credentials: 'include', // Importante para Cookies
            body: JSON.stringify(data)
        });
        
        const result = await res.json();

        if (result.success) {
            // Sucesso! Feedback visual rápido
            if(typeof showToast === 'function') showToast('Login realizado! Redirecionando...', 'success');
            
            // Fecha o modal visualmente apenas para dar sensação de fluidez
            if(typeof closeModal === 'function') closeModal('auth-modal');
            
            // --- A MÁGICA ACONTECE AQUI ---
            // Em vez de SPA, forçamos o navegador a ir para a Dashboard.
            // Isso obriga o index.php a recarregar e ler a $_SESSION nova.
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 800); // Pequeno delay de 0.8s para o usuário ler o Toast
            
        } else {
            if(typeof showToast === 'function') showToast(result.message || 'Erro ao entrar.', 'error');
            // Restaura o botão apenas se der erro
            btn.disabled = false;
            btn.innerText = originalText;
        }
    } catch (err) {
        console.error(err);
        if(typeof showToast === 'function') showToast('Erro de conexão.', 'error');
        btn.disabled = false;
        btn.innerText = originalText;
    }
}

// --- OUTRAS FUNÇÕES AUXILIARES ---

function openAuthModal() {
    document.getElementById('auth-modal').classList.add('active');
    switchAuthTab('login');
}

// Em assets/js/auth.js

function checkLoginAction(actionType) {
    if (window.currentUser && window.currentUser.logged_in) {
        if (actionType === 'dashboard') {
            
            // 1. TROCA DE CONTAINERS
            const publicContainer = document.getElementById('public-container');
            if (publicContainer) {
                publicContainer.classList.add('hidden');
                publicContainer.style.display = 'none';
            }

            const dashContainer = document.getElementById('dashboard-container');
            if (dashContainer) {
                dashContainer.classList.remove('hidden');
                dashContainer.style.display = 'flex';
            }

            // 2. AJUSTES DE UI (Scroll e Sidebar Pública)
            document.body.style.overflow = 'hidden';
            const pubSidebar = document.querySelector('.public-sidebar');
            const overlays = document.querySelectorAll('.offcanvas-overlay');
            if (pubSidebar) pubSidebar.classList.remove('active');
            overlays.forEach(o => o.classList.remove('active'));

            // === 3. A CORREÇÃO: ATUALIZA OS MENUS DA SIDEBAR ===
            // Verifica se é admin
            const isAdmin = window.currentUser.user.role === 'admin' || window.currentUser.user.is_admin;
            
            const adminMenu = document.getElementById('admin-menu-items');
            const userMenu = document.getElementById('user-menu-items');

            // Reseta ambos para garantir
            if (adminMenu) adminMenu.classList.add('hidden');
            if (userMenu) userMenu.classList.add('hidden');

            // Mostra o correto
            if (isAdmin) {
                if (adminMenu) adminMenu.classList.remove('hidden');
            } else {
                if (userMenu) userMenu.classList.remove('hidden');
            }
            
            // Atualiza info do usuário no rodapé da sidebar (opcional)
            const profName = document.querySelector('.user-name-sm');
            const profRole = document.querySelector('.user-role-sm');
            if(profName) profName.textContent = window.currentUser.user.first_name || window.currentUser.user.username;
            if(profRole) profRole.textContent = isAdmin ? 'Administrador' : 'Membro';

            // ===================================================

            // 4. INICIA A VIEW
            if(typeof showDashView === 'function') {
                showDashView('dash-home', null);
            }

            window.history.pushState({}, '', '/dashboard');
        }
    } else {
        openAuthModal();
    }
}

function switchAuthTab(tab) {
    document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
    document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    
    // Seleção robusta dos botões
    const btns = document.querySelectorAll('#auth-modal .tab-btn');
    if(tab === 'login' && btns[0]) btns[0].classList.add('active');
    if(tab === 'register' && btns[1]) btns[1].classList.add('active');
}

function switchAuthView(view) {
    document.getElementById('view-auth-main').classList.toggle('hidden', view === 'main');
    document.getElementById('view-auth-forgot').classList.toggle('hidden', view !== 'forgot');
    document.getElementById('view-auth-reset').classList.toggle('hidden', view !== 'reset');
    
    const title = document.getElementById('auth-title-text');
    const subt = document.getElementById('auth-subtitle-text');

    if(view === 'forgot') {
        title.textContent = 'Recuperar Senha';
        subt.textContent = 'Enviaremos um link para o seu e-mail.';
    } else if (view === 'reset') {
        title.textContent = 'Definir Nova Senha';
        subt.textContent = 'Escolha uma senha forte e segura.';
    } else {
        switchAuthTab('login'); 
    }
}

function togglePassword(inputId, btn) {
    const input = document.getElementById(inputId);
    if (input.type === "password") {
        input.type = "text";
        btn.innerHTML = '<i class="ph ph-eye-slash"></i>';
    } else {
        input.type = "password";
        btn.innerHTML = '<i class="ph ph-eye"></i>';
    }
}

function checkPasswordStrength(password, context = 'reg') {
    const meterId = context === 'reset' ? 'strength-meter-reset' : 'strength-meter-reg';
    const meter = document.getElementById(meterId);
    if(!meter) return;

    const bar = meter.querySelector('.password-strength-fill');
    const text = meter.querySelector('.password-strength-text');
    
    let strength = 0;
    if (password.length > 5) strength += 1;
    if (password.length > 8) strength += 1;
    if (/[A-Z]/.test(password)) strength += 1;
    if (/[0-9]/.test(password)) strength += 1;
    
    const colors = ['#ef4444', '#f59e0b', '#eab308', '#22c55e'];
    const labels = ['Fraca', 'Média', 'Boa', 'Forte'];
    const index = Math.max(0, strength - 1);
    
    bar.style.width = `${(strength / 4) * 100}%`;
    bar.style.backgroundColor = colors[index];
    text.textContent = labels[index];
    text.style.color = colors[index];
}

async function startSocialLogin(provider) {
    const btn = event.currentTarget; // Pega o botão clicado para dar feedback
    const originalContent = btn.innerHTML;
    
    // Feedback visual
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Aguarde...';

    try {
        // Pede ao backend a URL correta (com Client ID e Redirect URI configurados lá)
        const res = await fetch(`${API_URL}?action=get_oauth_url&provider=${provider}`);
        const data = await res.json();

        if (data.url) {
            // Redireciona o usuário para o Google/Discord
            window.location.href = data.url;
        } else {
            showToast('Erro ao iniciar login social.', 'error');
            btn.disabled = false;
            btn.innerHTML = originalContent;
        }
    } catch (e) {
        console.error(e);
        showToast('Erro de conexão.', 'error');
        btn.disabled = false;
        btn.innerHTML = originalContent;
    }
}

async function submitOnboarding(event) {
    event.preventDefault();

    const firstName = document.getElementById('ob-first-name').value.trim();
    const lastName = document.getElementById('ob-last-name').value.trim();
    const username = document.getElementById('ob-username').value.trim();
    const birthDate = document.getElementById('ob-birth-date').value;

    if (!firstName || !lastName || !username || !birthDate) {
        showToast('Por favor, preencha todos os campos obrigatórios.', 'error');
        return;
    }

    // A validação de username é importante (deve ser só letras/números/_)
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        showToast('Username só pode conter letras, números e underline.', 'error');
        return;
    }
    
    // Simula o envio
    const btn = event.submitter;
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Finalizando...';

    try {
        const res = await fetch(`${API_URL}?action=complete_onboarding`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ firstName, lastName, username, birthDate })
        });
        
        const data = await res.json();

        if (data.success) {
            showToast('Cadastro concluído! Bem-vindo(a)!', 'success');
            
            // Fecha modal se existir
            if(typeof closeModal === 'function') closeModal('onboarding-modal');
            
            // Usa reload se já estiver na URL certa, ou navega relativo
            if (window.location.href.includes('dashboard')) {
                 window.location.reload();
            } else {
                 window.location.href = 'dashboard'; // Caminho relativo seguro
            }
            
        } else {
            showToast(data.error || 'Erro ao finalizar.', 'error');
        }
    } catch (e) {
        console.error(e);
        showToast('Erro de conexão.', 'error');
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
}

// Função para Salvar o Perfil (Conectada ao AuthController::updateProfile)
window.saveProfile = async function() {
    // 1. Coleta os dados dos inputs (usando os IDs corretos 'prof-')
    const firstName = document.getElementById('prof-first-name').value;
    const lastName = document.getElementById('prof-last-name').value;
    const username = document.getElementById('prof-username').value;
    const bio = document.getElementById('prof-bio').value;
    const birthDate = document.getElementById('prof-birth-date').value;

    // Coleta as Redes Sociais
    const socialLinks = {
        twitter: document.getElementById('prof-social-twitter').value,
        linkedin: document.getElementById('prof-social-linkedin').value,
        github: document.getElementById('prof-social-github').value,
        website: document.getElementById('prof-social-website').value
    };

    // 2. Feedback visual no botão (opcional, mas recomendado)
    const btn = document.querySelector('#dash-user-profile button.btn-primary'); // O botão de salvar
    const originalText = btn ? btn.innerHTML : 'Salvar';
    if(btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Salvando...';
    }

    try {
        // 3. Envia para o AuthController
        const res = await fetch(`${API_URL}?action=update_profile`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                // Se estiver usando CSRF, inclua o header aqui: 'X-CSRF-Token': csrfToken 
            },
            body: JSON.stringify({
                first_name: firstName,
                last_name: lastName,
                username: username,
                bio: bio,
                birth_date: birthDate,
                social_links: socialLinks
            })
        });

        const data = await res.json();

        // 4. AQUI ENTRA O SEU SONNER
        if (data.success) {
            // Se tiver a biblioteca Sonner disponível:
            if (typeof Sonner !== 'undefined') {
                Sonner.notify('Perfil atualizado com sucesso!', { type: 'success' });
            } else {
                // Fallback se não tiver Sonner, usa o showToast padrão
                showToast('Perfil atualizado com sucesso!', 'success');
            }
            
            // Opcional: Atualizar o nome na sidebar instantaneamente
            const sidebarName = document.querySelector('.user-info h4');
            if(sidebarName) sidebarName.textContent = firstName;
            
        } else {
            // Erro retornado pelo PHP
            showToast(data.error || 'Erro ao atualizar.', 'error');
        }

    } catch (e) {
        console.error(e);
        showToast('Erro de conexão com o servidor.', 'error');
    } finally {
        // Restaura o botão
        if(btn) {
            btn.disabled = false;
            btn.innerHTML = originalText;
        }
    }
};