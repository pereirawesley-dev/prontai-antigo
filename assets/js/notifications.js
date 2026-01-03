/**
 * assets/js/notifications.js
 * Gerenciador de Notificações
 */

class NotificationManager {
    constructor() {
        this.unreadCount = 0;
        this.notifications = [];
        this.isOpen = false;
        
        // Elementos DOM
        this.containers = document.querySelectorAll('.notification-system-container');
        
        // Se iniciou, mostra os containers (caso estejam ocultos por padrão)
        this.showAll();
        this.init();
    }

    init() {
        this.bindEvents();
        this.fetchNotifications();
        // Polling: Verifica a cada 60s
        setInterval(() => this.fetchNotifications(), 60000);
    }

    bindEvents() {
        document.addEventListener('click', (e) => {
            if (this.isOpen && !e.target.closest('.notification-system-container')) {
                this.closeAll();
            }
        });
    }

    toggle(btnElement) {
        if (this.isOpen) this.closeAll();
        else this.open(btnElement);
    }

    open(btnElement) {
        this.closeAll();
        this.isOpen = true;
        
        const container = btnElement.closest('.notification-system-container');
        const dropdown = container.querySelector('.notif-dropdown');
        const btn = container.querySelector('.btn-notif');

        if(dropdown) dropdown.classList.remove('hidden');
        if(btn) btn.classList.add('active');
    }

    closeAll() {
        this.isOpen = false;
        document.querySelectorAll('.notif-dropdown').forEach(el => el.classList.add('hidden'));
        document.querySelectorAll('.btn-notif').forEach(el => el.classList.remove('active'));
    }

    showAll() {
        this.containers.forEach(el => el.style.display = 'flex');
    }

    hideAll() {
        this.containers.forEach(el => el.style.display = 'none');
    }

    async fetchNotifications() {
        try {
            const res = await fetch(`${API_URL}?action=get_notifications`);
            const data = await res.json();
            
            if (data.notifications) {
                this.notifications = data.notifications;
                this.unreadCount = parseInt(data.unread_count || 0);
                this.renderAll();
            }
        } catch (e) {
            console.error("Erro notificacoes:", e);
        }
    }

    async markAllAsRead() {
        try {
            await fetch(`${API_URL}?action=mark_all_read`, { method: 'POST' });
            this.unreadCount = 0;
            this.notifications.forEach(n => n.is_read = 1);
            this.renderAll();
        } catch (e) { console.error(e); }
    }

    async markOneAsRead(id, link) {
        try {
            fetch(`${API_URL}?action=mark_read`, { method: 'POST', body: JSON.stringify({ id: id }) });
            if (link) window.location.href = link;
        } catch (e) { console.error(e); }
    }

    renderAll() {
        this.containers.forEach(container => {
            this.renderBadge(container);
            this.renderDropdown(container);
        });
    }

    renderBadge(container) {
        const badge = container.querySelector('.notif-badge');
        if (this.unreadCount > 0) {
            badge.textContent = this.unreadCount > 99 ? '99+' : this.unreadCount;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }

    renderDropdown(container) {
        const list = container.querySelector('.notif-list');
        if (!list) return;

        list.innerHTML = '';

        if (this.notifications.length === 0) {
            // --- AQUI ESTÁ A MUDANÇA VISUAL PEDIDA ---
            list.innerHTML = `
                <div class="notif-empty" style="padding: 40px 20px; text-align: center; color: var(--text-muted);">
                    <div style="width: 48px; height: 48px; background: var(--bg-input); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 12px;">
                        <i class="ph ph-tray" style="font-size: 1.5rem; opacity: 0.7;"></i>
                    </div>
                    <p style="font-size: 0.9rem; margin: 0;">Sem notificações no momento</p>
                </div>`;
            return;
        }

        this.notifications.forEach(notif => {
            const isUnread = notif.is_read == 0;
            const item = document.createElement('a');
            item.className = `notif-item ${isUnread ? 'unread' : ''}`;
            if(notif.link) item.href = notif.link;
            
            let iconClass = 'ph-info';
            if (notif.type === 'success') iconClass = 'ph-check-circle';
            if (notif.type === 'warning') iconClass = 'ph-warning';
            if (notif.type === 'danger') iconClass = 'ph-warning-circle';

            item.innerHTML = `
                <div class="notif-icon ${notif.type || 'info'}"><i class="ph ${iconClass}"></i></div>
                <div class="notif-content">
                    <span class="notif-title">${this.escapeHtml(notif.title)}</span>
                    <span class="notif-desc">${this.escapeHtml(notif.message)}</span>
                    <span class="notif-time">${this.timeAgo(notif.created_at)}</span>
                </div>`;
            
            item.onclick = (e) => {
                e.preventDefault();
                this.markOneAsRead(notif.id, notif.link);
            };
            list.appendChild(item);
        });
    }

    escapeHtml(text) {
        if (!text) return "";
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    timeAgo(dateString) {
        const date = new Date(dateString);
        const diff = Math.floor((new Date() - date) / 1000);
        if (diff < 60) return "Agora";
        if (diff < 3600) return `${Math.floor(diff/60)}m atrás`;
        if (diff < 86400) return `${Math.floor(diff/3600)}h atrás`;
        return `${Math.floor(diff/86400)}d atrás`;
    }
}

let notifManager;