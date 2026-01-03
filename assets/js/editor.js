// assets/js/editor.js - Versão Final com Decodificação de HTML

// Importações via CDN (ES Modules)
import { Editor } from 'https://esm.sh/@tiptap/core';
import StarterKit from 'https://esm.sh/@tiptap/starter-kit';
import Image from 'https://esm.sh/@tiptap/extension-image';
import Placeholder from 'https://esm.sh/@tiptap/extension-placeholder';
import Link from 'https://esm.sh/@tiptap/extension-link';

// Variável Global do Editor
let editor = null;

// --- 1. FUNÇÕES AUXILIARES ---

// Decodifica HTML que vem do banco (converte &lt; em <)
function decodeHtmlEntities(str) {
    if (!str) return '';
    const txt = document.createElement("textarea");
    txt.innerHTML = str;
    return txt.value;
}

// --- 2. INICIALIZAÇÃO DO TIPTAP ---

function initTiptap(initialContent = '') {
    // 1. Destrói instância anterior para evitar duplicidade
    if (editor) {
        editor.destroy();
        editor = null;
    }

    const element = document.querySelector('#wysiwyg-editor');
    if (!element) {
        console.error('Elemento #wysiwyg-editor não encontrado.');
        return;
    }

    // Limpa qualquer lixo HTML que tenha sobrado na div
    element.innerHTML = '';

    // 2. Prepara o conteúdo (Decodifica entidades HTML se necessário)
    let contentToLoad = decodeHtmlEntities(initialContent);

    // Se o conteúdo for vazio, forçamos um parágrafo vazio
    if (!contentToLoad) contentToLoad = '<p></p>';

    editor = new Editor({
        element: element,
        extensions: [
            StarterKit,
            Image.configure({
                inline: true,
                allowBase64: true,
            }),
            Link.configure({
                openOnClick: false,
                autolink: true
            }),
            Placeholder.configure({
                placeholder: 'Comece a escrever sua história...',
            }),
        ],
        // AQUI ESTÁ O SEGREDO: O parseOptions ajuda a entender HTML legado
        parseOptions: {
            preserveWhitespace: 'full',
        },
        content: contentToLoad, // Carrega o conteúdo processado
        
        onUpdate: ({ editor }) => {
            // Opcional: Autosave ou atualização de estado
        },
        onSelectionUpdate: ({ editor }) => {
            updateToolbarState();
        }
    });
}

// Função que acende/apaga os botões da toolbar
function updateToolbarState() {
    if (!editor) return;

    // Helper: Procura o botão pelo comando onclick e define a classe 'active'
    const setButtonState = (commandPart, isActive) => {
        // Seletor CSS que busca: <button onclick="...commandPart...">
        // O replace serve para escapar aspas simples se houver
        const selector = `button[onclick*="${commandPart}"]`;
        const btn = document.querySelector(selector);
        
        if (btn) {
            if (isActive) {
                btn.classList.add('active');
                // Opcional: Adiciona um estilo visual extra via JS se o CSS falhar
                btn.style.color = 'var(--primary)';
                btn.style.backgroundColor = 'var(--bg-input)';
            } else {
                btn.classList.remove('active');
                // Remove estilos inline para voltar ao padrão do CSS
                btn.style.color = '';
                btn.style.backgroundColor = '';
            }
        }
    };

    // --- MAPEAMENTO DOS ESTADOS ---

    // 1. Formatação Básica
    setButtonState("'bold'", editor.isActive('bold'));
    setButtonState("'italic'", editor.isActive('italic'));
    // setButtonState("'underline'", editor.isActive('underline')); // Se tiver extensão underline

    // 2. Blocos e Títulos
    // Verifica H2 (Nível 2)
    setButtonState("'<h2>'", editor.isActive('heading', { level: 2 }));
    
    // Verifica Parágrafo
    setButtonState("'<p>'", editor.isActive('paragraph'));
    
    // Verifica Citação (Blockquote)
    setButtonState("'<blockquote>'", editor.isActive('blockquote'));
    
    // Verifica Código (CodeBlock)
    setButtonState("'<pre>'", editor.isActive('codeBlock'));

    // 3. Listas
    setButtonState("'insertUnorderedList'", editor.isActive('bulletList'));
    setButtonState("'insertOrderedList'", editor.isActive('orderedList'));

    // 4. Links
    setButtonState("'createLink'", editor.isActive('link'));
}

// --- 3. MAPEAMENTO DE COMANDOS (Botões HTML -> Tiptap) ---

window.execCmd = function(command, value = null) {
    if (!editor) return;
    
    // Foca no editor antes de executar
    editor.chain().focus();

    switch (command) {
        case 'bold': editor.chain().focus().toggleBold().run(); break;
        case 'italic': editor.chain().focus().toggleItalic().run(); break;
        case 'underline': 
            // Tiptap padrão não tem underline, usamos itálico como fallback visual ou ignoramos
            // Para ter underline real, precisaria da extensão @tiptap/extension-underline
            break; 
        
        case 'formatBlock':
            if (value === '<h2>') editor.chain().focus().toggleHeading({ level: 2 }).run();
            if (value === '<p>') editor.chain().focus().setParagraph().run();
            if (value === '<blockquote>') editor.chain().focus().toggleBlockquote().run();
            if (value === '<pre>') editor.chain().focus().toggleCodeBlock().run();
            break;

        case 'insertUnorderedList': editor.chain().focus().toggleBulletList().run(); break;
        case 'insertOrderedList': editor.chain().focus().toggleOrderedList().run(); break;
        
        case 'createLink':
            if (value) editor.chain().focus().setLink({ href: value }).run();
            break;
            
        case 'unlink': editor.chain().focus().unsetLink().run(); break;
    }
};

// --- 4. FUNÇÕES DE BLOG (SALVAR E EDITAR) ---

window.openBlogEditor = function() {
    // Limpa campos
    document.getElementById('edit-post-id').value = '';
    document.getElementById('post-title').value = '';
    document.getElementById('post-subtitle').value = '';
    document.getElementById('post-category').value = 'Notícias';
    document.getElementById('post-status').value = 'draft';
    document.getElementById('post-cover-image').value = '';
    document.getElementById('post-scheduled-at').value = '';
    
    const bgPreview = document.getElementById('blog-cover-preview');
    if(bgPreview) bgPreview.style.backgroundImage = '';

    const isMobile = window.innerWidth <= 768;
    document.getElementById('header-editor-title').textContent = isMobile ? 'Novo' : 'Novo Artigo';
    
    // Inicia editor vazio
    initTiptap('<p></p>');

    document.getElementById('blog-editor-modal').classList.add('active');
    toggleBodyScroll(true);

    // Inicializa o DatePicker (Shadcn Style) se existir
    if(typeof window.initDatePickers === 'function') {
        setTimeout(() => window.initDatePickers(), 100);
    }
};

window.prepareEditPost = function(id) {
    // Busca o post via API (garante dados frescos)
    fetch(`${API_URL}?action=posts&dashboard=true`)
        .then(res => res.json())
        .then(posts => {
            const post = posts.find(p => p.id == id);
            if(post) {
                document.getElementById('edit-post-id').value = post.id;
                document.getElementById('post-title').value = post.title;
                document.getElementById('post-subtitle').value = post.subtitle || '';
                document.getElementById('post-category').value = post.category;
                document.getElementById('post-status').value = post.status;
                document.getElementById('post-cover-image').value = post.cover_image || '';
                
                const bgPreview = document.getElementById('blog-cover-preview');
                if(bgPreview) {
                    bgPreview.style.backgroundImage = post.cover_image ? `url('${post.cover_image}')` : '';
                }
                
                const dateVal = post.scheduled_at ? post.scheduled_at.replace(' ', 'T').slice(0,16) : '';
                document.getElementById('post-scheduled-at').value = dateVal;

                const isMobile = window.innerWidth <= 768;
                document.getElementById('header-editor-title').textContent = isMobile ? 'Editar' : 'Editar Artigo';
                
                // INICIA O TIPTAP COM O CONTEÚDO DO BANCO
                initTiptap(post.content);

                document.getElementById('blog-editor-modal').classList.add('active');
                toggleBodyScroll(true);

                // Inicializa o DatePicker (Shadcn Style) se existir
                if(typeof window.initDatePickers === 'function') {
                    setTimeout(() => window.initDatePickers(), 100);
                }
            } else {
                showToast('Artigo não encontrado.', 'error');
            }
        });
};

window.saveBlogPost = async function() {
    // Pega o HTML limpo gerado pelo Tiptap
    const content = editor ? editor.getHTML() : '';
    
    const id = document.getElementById('edit-post-id').value;
    const title = document.getElementById('post-title').value;
    const subtitle = document.getElementById('post-subtitle').value;
    const category = document.getElementById('post-category').value;
    let status = document.getElementById('post-status').value;
    const coverImage = document.getElementById('post-cover-image').value;
    const scheduledAt = document.getElementById('post-scheduled-at').value;

    const btn = document.getElementById('btn-save-blog');
    const originalText = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i>';

    if (scheduledAt && new Date(scheduledAt) > new Date()) status = 'scheduled';
    
    // Validação básica: O Tiptap vazio retorna '<p></p>'
    if (!title || content === '<p></p>') {
        showToast('Título e conteúdo são obrigatórios.', 'error');
        btn.disabled = false;
        btn.innerHTML = originalText;
        return;
    }

    try {
        const res = await fetch(`${API_URL}?action=save_post`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ 
                id, title, subtitle, content, category, status, 
                scheduled_at: scheduledAt, cover_image: coverImage 
            })
        });
        
        const data = await res.json();
        
        if(data.success) {
            showToast('Artigo salvo com sucesso!', 'success');
            closeModal('blog-editor-modal');
            if(window.fetchAdminBlog) window.fetchAdminBlog(); 
        } else {
            showToast(data.error || 'Erro ao salvar.', 'error');
        }
    } catch (e) { 
        console.error(e);
        showToast('Erro de conexão.', 'error'); 
    } finally {
        btn.disabled = false;
        btn.innerHTML = originalText;
    }
};

// --- INTEGRAÇÃO COM MÍDIA ---

window.openMediaLibrary = function(context) {
    if (typeof mediaManager === 'undefined') {
        console.error("MediaManager não carregado");
        return;
    }

    mediaManager.openForSelection((imgData) => {
        if (context === 'editor') {
            if (editor) {
                // Insere imagem no cursor atual
                editor.chain().focus().setImage({ src: imgData.file_path, alt: imgData.alt_text }).run();
            }
            // Garante que o modal do blog volte a ficar visível se a library o cobriu
            const blogModal = document.getElementById('blog-editor-modal');
            if(blogModal) blogModal.classList.add('active');
        } 
        else if (context === 'cover_image') {
            document.getElementById('post-cover-image').value = imgData.file_path;
            const preview = document.getElementById('blog-cover-preview');
            if(preview) preview.style.backgroundImage = `url('${imgData.file_path}')`;
            
            const blogModal = document.getElementById('blog-editor-modal');
            if(blogModal) blogModal.classList.add('active');
        }
    });
};

// --- PROMPTS (Mantidos para compatibilidade) ---
// (Mantenha aqui as funções window.openPromptEditor, resetPromptForm, etc. que já existiam no arquivo anterior)
// Se precisar que eu reenvie essa parte dos prompts, me avise, mas o foco era o Blog/Tiptap.
window.openPromptEditor = function() {
    const modal = document.getElementById('prompt-editor-modal');
    if(modal) {
        modal.classList.add('active');
        toggleBodyScroll(true);
        if(!document.getElementById('edit-prompt-id').value) window.resetPromptForm();
    }
};

window.resetPromptForm = function() {
    const ids = ['edit-prompt-id', 'prompt-title', 'prompt-tag', 'prompt-content', 'prompt-description-input', 'prompt-example'];
    document.querySelectorAll('.model-check').forEach(cb => cb.checked = false);
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    const statusEl = document.getElementById('edit-prompt-status');
    if (statusEl) statusEl.value = '';
    const btnAI = document.getElementById('btn-ai-generate');
    if (btnAI) { btnAI.disabled = false; btnAI.innerHTML = '<i class="ph-fill ph-sparkle"></i> Preencher com IA'; }
};

window.prepareEditPrompt = function(id) {
    window.resetPromptForm();
    fetch(`${API_URL}?action=get_prompt&id=${id}`)
        .then(res => res.json())
        .then(data => {
            if (data && !data.error) {
                if(document.getElementById('edit-prompt-id')) document.getElementById('edit-prompt-id').value = data.id || '';
                if(document.getElementById('prompt-title')) document.getElementById('prompt-title').value = data.title || '';
                if(document.getElementById('prompt-tag')) document.getElementById('prompt-tag').value = data.tag || 'Geral';
                if(document.getElementById('prompt-content')) document.getElementById('prompt-content').value = data.content || '';
                if(document.getElementById('edit-prompt-status')) document.getElementById('edit-prompt-status').value = data.status || 'pending';
                if(document.getElementById('prompt-description-input')) document.getElementById('prompt-description-input').value = data.description || '';
                if(document.getElementById('prompt-example')) document.getElementById('prompt-example').value = data.example_output || '';
                
                if (data.compatible_models) {
                    try {
                        const models = typeof data.compatible_models === 'string' ? JSON.parse(data.compatible_models) : data.compatible_models;
                        if (Array.isArray(models)) {
                            document.querySelectorAll('.model-check').forEach(cb => {
                                cb.checked = models.includes(cb.value);
                            });
                        }
                    } catch (e) {}
                }
                window.openPromptEditor();
            } else showToast('Prompt não encontrado.', 'error');
        });
};

window.savePrompt = async function() {
    const idEl = document.getElementById('edit-prompt-id');
    const titleEl = document.getElementById('prompt-title');
    const tagEl = document.getElementById('prompt-tag');
    const contentEl = document.getElementById('prompt-content');
    const descEl = document.getElementById('prompt-description-input');
    const exampleEl = document.getElementById('prompt-example');
    const statusEl = document.getElementById('edit-prompt-status');

    const selectedModels = Array.from(document.querySelectorAll('.model-check:checked')).map(cb => cb.value);

    const payload = {
        id: idEl.value,
        title: titleEl.value.trim(),
        tag: tagEl.value,
        content: contentEl.value.trim(),
        description: descEl.value.trim(),
        example_output: exampleEl.value.trim(),
        status: statusEl.value || 'pending',
        compatible_models: JSON.stringify(selectedModels)
    };

    if (!payload.title || !payload.content) return showToast('Título e Conteúdo obrigatórios.', 'error');

    try {
        const res = await fetch(`${API_URL}?action=save_prompt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            showToast('Salvo com sucesso!', 'success');
            closeModal('prompt-editor-modal');
            if (typeof window.fetchAdminPrompts === 'function') window.fetchAdminPrompts();
        } else {
            showToast(data.error || 'Erro.', 'error');
        }
    } catch (e) { showToast('Erro de conexão.', 'error'); }
};

window.generateAIData = async function() {
    const contentEl = document.getElementById('prompt-content');
    const btn = document.getElementById('btn-ai-generate');
    if (!contentEl.value.trim()) return showToast('Escreva o prompt primeiro.', 'info');

    btn.disabled = true;
    btn.innerHTML = '<i class="ph ph-spinner ph-spin"></i> Analisando...';

    try {
        const res = await fetch(`${API_URL}?action=generate_ai_desc`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
            body: JSON.stringify({ content: contentEl.value })
        });
        const data = await res.json();
        if (data.success) {
            document.getElementById('prompt-description-input').value = data.data.description;
            document.getElementById('prompt-example').value = data.data.example_output;
            if (data.data.compatible_models) {
                document.querySelectorAll('.model-check').forEach(cb => {
                    const found = data.data.compatible_models.find(m => m.toLowerCase() === cb.value.toLowerCase());
                    if (found) cb.checked = true;
                });
            }
            showToast('Gerado!', 'success');
        } else showToast('Erro IA.', 'error');
    } catch (e) { showToast('Erro.', 'error'); } 
    finally {
        btn.disabled = false;
        btn.innerHTML = '<i class="ph-fill ph-sparkle"></i> Preencher com IA';
    }
};