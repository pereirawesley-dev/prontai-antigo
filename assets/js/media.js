/**
 * assets/js/media.js
 * Gerenciador de Mídia Híbrido (Dashboard + Modal Selector)
 */

class MediaManager {
    constructor() {
        this.offset = 0;
        this.limit = 40;
        this.isLoading = false;
        this.selectedImage = null;
        this.selectionMode = false; // Flag importante
        this.onSelectionCallback = null;
        
        // Elementos DOM (Cache Dinâmico)
        this.dom = {
            // Contexto Dashboard (Padrão)
            dash: {
                grid: document.getElementById('library-grid-container'),
                sidebar: document.getElementById('library-sidebar'),
                uploadZone: document.getElementById('library-upload-zone'),
                fileInput: document.getElementById('library-file-input'),
                loadMoreBtn: document.getElementById('btn-load-more-library'),
                preview: document.getElementById('sb-preview-img'),
                info: document.getElementById('sb-file-info'),
                id: document.getElementById('sb-media-id'),
                alt: document.getElementById('sb-alt-text'),
                caption: document.getElementById('sb-caption')
            },
            // Contexto Modal (Novo)
            modal: {
                container: document.getElementById('media-selector-modal'),
                grid: document.getElementById('modal-media-grid'),
                sidebar: document.getElementById('modal-media-sidebar'),
                uploadZone: document.getElementById('modal-upload-zone'),
                fileInput: document.getElementById('modal-file-input'),
                loadMoreBtn: document.getElementById('btn-modal-load-more'),
                preview: document.getElementById('modal-sb-preview'),
                info: document.getElementById('modal-sb-info'),
                alt: document.getElementById('modal-sb-alt'),
                insertBtn: document.getElementById('btn-modal-insert')
            }
        };

        this.init();
    }

    // Retorna os elementos do contexto atual (Dashboard ou Modal)
    get ui() {
        return this.selectionMode ? this.dom.modal : this.dom.dash;
    }

    init() {
        // Inicializa Eventos da Dashboard
        this.bindEvents(this.dom.dash);
        
        // Inicializa Eventos do Modal
        this.bindEvents(this.dom.modal);
    }

    bindEvents(uiContext) {
        if (!uiContext.grid) return; // Proteção se o HTML não existir

        // Upload
        if(uiContext.uploadZone && uiContext.fileInput) {
            uiContext.uploadZone.addEventListener('click', () => uiContext.fileInput.click());
            uiContext.fileInput.addEventListener('change', (e) => this.handleUpload(e.target.files));
            
            // Drag & Drop
            uiContext.uploadZone.addEventListener('dragover', (e) => {
                e.preventDefault();
                uiContext.uploadZone.classList.add('dragover');
            });
            uiContext.uploadZone.addEventListener('dragleave', () => uiContext.uploadZone.classList.remove('dragover'));
            uiContext.uploadZone.addEventListener('drop', (e) => {
                e.preventDefault();
                uiContext.uploadZone.classList.remove('dragover');
                if (e.dataTransfer.files.length) this.handleUpload(e.dataTransfer.files);
            });
        }
    }

    // --- ABERTURA DO MODAL (NOVO MÉTODO) ---

    openForSelection(callback) {
        this.selectionMode = true;
        this.onSelectionCallback = callback;
        this.offset = 0; // Reseta paginação
        
        // Abre o Modal HTML
        if (this.dom.modal.container) {
            this.dom.modal.container.classList.add('active');
            this.dom.modal.grid.innerHTML = ''; // Limpa grid anterior
            this.closeSidebar(); // Garante sidebar fechada
            this.loadMore(); // Carrega imagens no modal
        } else {
            console.error("Modal de mídia não encontrado no DOM");
        }
    }

    closeSelectorModal() {
        if (this.dom.modal.container) {
            this.dom.modal.container.classList.remove('active');
        }
        this.selectionMode = false;
        this.onSelectionCallback = null;
    }

    // --- CARREGAMENTO (Híbrido) ---

    async refresh() {
        this.offset = 0;
        if(this.ui.grid) this.ui.grid.innerHTML = '';
        this.closeSidebar();
        await this.loadMore();
    }

    // --- ADICIONE ESTA FUNÇÃO QUE ESTAVA FALTANDO ---
    loadLibrary() {
        // Alias para refresh, para manter compatibilidade com admin.js
        return this.refresh();
    }

    async loadMore() {
        if (this.isLoading) return;
        this.isLoading = true;
        
        const currentUI = this.ui; // Pega o contexto certo

        // Loader
        if (this.offset === 0 && currentUI.grid) {
            currentUI.grid.innerHTML = `
                <div style="grid-column: 1 / -1; display: flex; align-items: center; justify-content: center; height: 200px;">
                    <i class="ph ph-spinner ph-spin" style="font-size: 2rem; color: var(--primary);"></i>
                </div>`;
        } else if (currentUI.loadMoreBtn) {
            currentUI.loadMoreBtn.innerText = 'Carregando...';
        }

        try {
            const res = await fetch(`${API_URL}?action=get_media&limit=${this.limit}&offset=${this.offset}`);
            const data = await res.json();
            
            if (this.offset === 0 && currentUI.grid) currentUI.grid.innerHTML = '';

            if (data.data && data.data.length > 0) {
                this.renderGrid(data.data, currentUI.grid);
                this.offset += data.data.length;
                
                if(currentUI.loadMoreBtn) {
                    currentUI.loadMoreBtn.innerText = 'Carregar Mais';
                    currentUI.loadMoreBtn.classList.remove('hidden');
                }
            } else {
                if(currentUI.loadMoreBtn) currentUI.loadMoreBtn.classList.add('hidden');
                
                if(this.offset === 0 && currentUI.grid) {
                    currentUI.grid.innerHTML = `
                        <div style="grid-column: 1 / -1; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100%; min-height: 300px; color: var(--text-muted); text-align: center;">
                            <i class="ph ph-images" style="font-size: 2rem; opacity: 0.5; margin-bottom: 10px;"></i>
                            <p>Nenhuma imagem encontrada.</p>
                        </div>`;
                }
            }
        } catch (e) {
            console.error(e);
            showToast('Erro ao carregar imagens.', 'error');
        } finally {
            this.isLoading = false;
        }
    }

    renderGrid(images, gridElement) {
        if (!gridElement) return;

        images.forEach(img => {
            const item = document.createElement('div');
            item.className = 'media-item fade-in';
            item.dataset.id = img.id;
            
            const displayUrl = img.thumbnail_url ? img.thumbnail_url : img.file_path;
            const hasMeta = (img.alt_text || img.caption) ? '<span class="has-caption-indicator"><i class="ph-fill ph-list-dashes"></i></span>' : '';

            item.innerHTML = `
                <img src="${displayUrl}" loading="lazy" alt="${this.escapeHtml(img.alt_text || '')}">
                ${hasMeta}
            `;

            item.onclick = () => this.selectImage(img, item);
            gridElement.appendChild(item);
        });
    }

    // --- SELEÇÃO ---

    selectImage(imgData, domElement) {
        this.selectedImage = imgData;
        const currentUI = this.ui;

        // Visual
        if(currentUI.grid) {
            currentUI.grid.querySelectorAll('.media-item').forEach(el => el.classList.remove('selected'));
        }
        domElement.classList.add('selected');

        // Preenche Sidebar
        if(currentUI.preview) currentUI.preview.src = imgData.file_path;
        if(currentUI.info) currentUI.info.innerText = `${imgData.file_type.split('/')[1].toUpperCase()} • ${(imgData.file_size / 1024).toFixed(1)} KB`;
        if(currentUI.alt) currentUI.alt.value = imgData.alt_text || '';
        
        // Se estiver na Dashboard, preenche IDs extras
        if(!this.selectionMode && currentUI.id) {
            currentUI.id.value = imgData.id;
            currentUI.caption.value = imgData.caption || '';
        }

        // Configura Botão de Inserção (Apenas no Modal)
        if (this.selectionMode && currentUI.insertBtn) {
            currentUI.insertBtn.onclick = () => this.confirmSelection();
        }

        // Abre Sidebar
        if(currentUI.sidebar) currentUI.sidebar.classList.remove('hidden');
    }

    confirmSelection() {
        if (!this.selectedImage || !this.onSelectionCallback) return;
        
        this.onSelectionCallback(this.selectedImage);
        this.closeSelectorModal();
        showToast('Imagem inserida!');
    }

    closeSidebar() {
        this.selectedImage = null;
        if(this.ui.grid) this.ui.grid.querySelectorAll('.media-item').forEach(el => el.classList.remove('selected'));
        if(this.ui.sidebar) this.ui.sidebar.classList.add('hidden');
    }

    // --- UPLOAD (Universal) ---

    async handleUpload(files) {
        if (!files.length) return;
        
        const currentUI = this.ui;
        const originalText = currentUI.uploadZone.querySelector('p').innerText;
        currentUI.uploadZone.querySelector('p').innerText = `Enviando...`;

        let uploadedCount = 0;

        for (let i = 0; i < files.length; i++) {
            try {
                // Compressão (Reutilizando sua lógica existente ou simplificando)
                const processedFile = await this.compressAndRename(files[i]);
                const formData = new FormData();
                formData.append('file', processedFile);
                formData.append('context', this.selectionMode ? 'blog' : 'geral'); 

                // Nota: Assumindo que você tem csrfToken global definido
                const headers = {};
                if(typeof csrfToken !== 'undefined') headers['X-CSRF-Token'] = csrfToken;

                const res = await fetch(`${API_URL}?action=upload_media`, {
                    method: 'POST',
                    headers: headers,
                    body: formData
                });
                
                const result = await res.json();
                if (result.success) uploadedCount++;

            } catch (e) {
                console.error("Erro upload:", e);
            }
        }

        if (uploadedCount > 0) {
            showToast(`${uploadedCount} imagens enviadas!`, 'success');
            this.refresh();
        } else {
            showToast('Erro no upload.', 'error');
        }

        currentUI.uploadZone.querySelector('p').innerText = originalText;
    }

    async deleteMedia(id) {
        if (!id) return;

        // 1. Define a ação de exclusão (o que acontece se clicar em Confirmar)
        const executeDelete = async () => {
            try {
                this.closeSidebar(); // Fecha a sidebar lateral

                const res = await fetch(`${API_URL}?action=delete_media`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ id: id })
                });

                const data = await res.json();

                if (data.success) {
                    // Remove do Grid visualmente
                    const el = document.querySelector(`.media-item[data-id="${id}"]`);
                    if (el) el.remove();
                    
                    if (window.Sonner) window.Sonner.notify('Imagem excluída com sucesso!', 'success');
                } else {
                    if (window.Sonner) window.Sonner.notify(data.error || 'Erro ao excluir.', 'error');
                }
            } catch (e) {
                console.error(e);
                if (window.Sonner) window.Sonner.notify('Erro de conexão.', 'error');
            }
        };

        // 2. Chama o SEU Sonner Customizado (A Correção)
        if (window.Sonner && typeof window.Sonner.confirm === 'function') {
            window.Sonner.confirm('Tem certeza? Essa ação é irreversível.', executeDelete);
        } else {
            // Fallback de segurança apenas se o Sonner não carregar
            if (confirm('Tem certeza? Essa ação é irreversível.')) {
                executeDelete();
            }
        }
    }

    // Mantive sua função de compressão (é ótima)
    compressAndRename(file) {
        return new Promise((resolve, reject) => {
            if (!file.type.match(/image.*/) || file.type === 'image/svg+xml') {
                const ext = file.name.split('.').pop();
                const randomName = `upl_${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${ext}`;
                resolve(new File([file], randomName, { type: file.type }));
                return;
            }

            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target.result;
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    let width = img.width;
                    let height = img.height;
                    const MAX_WIDTH = 1920;
                    if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
                    canvas.width = width; canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, width, height);
                    
                    canvas.toBlob((blob) => {
                        const newFilename = `img_${Date.now()}_${Math.random().toString(36).substr(2, 5)}.webp`;
                        resolve(new File([blob], newFilename, { type: 'image/webp' }));
                    }, 'image/webp', 0.8);
                };
            };
        });
    }

    escapeHtml(text) {
        if (!text) return "";
        return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }
}

// Inicialização Global
window.MediaManager = MediaManager;

window.mediaManager = null;

document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('library-grid-container') || document.getElementById('modal-media-grid')) {
        window.mediaManager = new MediaManager();
        
        const dashLib = document.getElementById('dash-library');
        if (dashLib && !dashLib.classList.contains('hidden')) {
            window.mediaManager.loadLibrary();
        }
    }
});