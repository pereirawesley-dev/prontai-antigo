<?php
// index.php - Ponto de entrada com SEO Dinâmico e Correção 404

// --- CABEÇALHOS DE SEGURANÇA BLINDADOS (Lighthouse 100%) ---
header("Strict-Transport-Security: max-age=63072000; includeSubDomains; preload");
header("X-Frame-Options: SAMEORIGIN");
header("Cross-Origin-Opener-Policy: same-origin");
header("X-Content-Type-Options: nosniff");
header("Referrer-Policy: strict-origin-when-cross-origin");
header("X-XSS-Protection: 1; mode=block");
header("Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()");

require_once 'config.php'; // Carrega conexão com banco

// =================================================================
// FUNÇÃO DE ERRO 404 (REUTILIZÁVEL)
// Chamada quando a rota não existe OU quando o conteúdo não é encontrado no banco
// =================================================================
function render404() {
    http_response_code(404);
    ?>
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>404 - Página Não Encontrada | Prontai</title>
        <link rel="stylesheet" href="<?php echo defined('BASE_URL') ? BASE_URL : '/'; ?>assets/css/style.css?v=<?php echo time(); ?>">
        <script src="https://unpkg.com/@phosphor-icons/web"></script>
        <style>
            body { margin: 0; padding: 0; background: #050505; overflow: hidden; }
        </style>
    </head>
    <body>
        <div class="error-page-container">
            <div class="glitch-wrapper">
                <div class="glitch" data-text="404">404</div>
            </div>
            
            <div class="error-content fade-in">
                <h2>Ops! Nada por aqui.</h2>
                <p>Parece que você navegou para o vazio do espaço digital. <br>Essa página não existe ou foi movida.</p>
                
                <div class="error-actions">
                    <a href="<?php echo defined('BASE_URL') ? BASE_URL : '/'; ?>dashboard" class="btn btn-primary">
                        <i class="ph-bold ph-house"></i> Voltar ao Início
                    </a>
                    <button onclick="history.back()" class="btn btn-outline" style="background:transparent; border:1px solid var(--border); color:var(--text-main);">
                        <i class="ph-bold ph-arrow-left"></i> Voltar
                    </button>
                </div>
            </div>
            
            <div class="bg-glow"></div>
        </div>
    </body>
    </html>
    <?php
    exit; // Mata o script aqui para o Google não indexar o resto
}

// Se o .htaccess mandou explicitamente para rota 404
if (isset($_GET['route']) && $_GET['route'] === '404') {
    render404();
}

// 1. Definições Padrão (Fallback)
$metaTitle = "Prontai | Prompts e Conteúdo Inteligente";
$metaDesc = "A maior biblioteca aberta de prompts. Descubra, crie e compartilhe os melhores comandos para IA.";
$metaImage = defined('BASE_URL') ? BASE_URL . "assets/thumbnail.jpg" : "assets/thumbnail.jpg"; 
$metaUrl = (isset($_SERVER['HTTPS']) ? "https" : "http") . "://$_SERVER[HTTP_HOST]$_SERVER[REQUEST_URI]";
$metaType = "website";

// Variável para armazenar dados para SSR (Server Side Rendering) no HTML abaixo
$ssrData = null; 

// --- URL CANÔNICA ---
$pathOnly = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$baseUrlClean = defined('BASE_URL') ? rtrim(BASE_URL, '/') : '';
$canonicalUrl = $baseUrlClean . '/' . ltrim($pathOnly, '/');

if ($pathOnly === '/' || $pathOnly === '/index.php') {
    $canonicalUrl = $baseUrlClean; 
}
// ----------------------------------

// 2. Identificar conteúdo específico pela URL para SEO
try {
    $conn = getDBConnection();
    
    // CENÁRIO A: É um Artigo do Blog?
    if ($conn && preg_match('/\/blog\/artigo\/(.+)/', $pathOnly, $matches)) {
        $slugUrl = $matches[1];
        $slugUrl = rtrim($slugUrl, '/');
        $slugUrl = preg_replace('/[^a-zA-Z0-9-]/', '', $slugUrl); // Sanitização

        // ADICIONADO: 'content' e 'created_at' para uso no SSR
        if (is_numeric($slugUrl)) {
             $stmt = $conn->prepare("SELECT title, subtitle, cover_image, slug, content, created_at, author_id FROM posts WHERE id = ? AND status = 'published'");
             $stmt->execute([$slugUrl]);
        } else {
             $stmt = $conn->prepare("SELECT title, subtitle, cover_image, slug, content, created_at, author_id FROM posts WHERE slug = ? AND status = 'published'");
             $stmt->execute([$slugUrl]);
        }
        
        $post = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($post) {
            // Sucesso: Configura Meta Tags
            $metaTitle = htmlspecialchars($post['title']) . " | Blog Prontai";
            $desc = !empty($post['subtitle']) ? $post['subtitle'] : $post['title'];
            $metaDesc = htmlspecialchars(mb_substr(strip_tags($desc), 0, 160));
            
            if (!empty($post['slug'])) {
                $canonicalUrl = $baseUrlClean . "/blog/artigo/" . $post['slug'];
            }
            
            if (!empty($post['cover_image'])) {
                $metaImage = str_starts_with($post['cover_image'], 'http') ? $post['cover_image'] : $baseUrlClean . '/' . ltrim($post['cover_image'], '/');
            }
            $metaType = "article";
            
            // Disponibiliza dados para o HTML (SSR)
            $ssrData = $post; 
            $ssrData['type'] = 'blog';
        } else {
            // ERRO CRÍTICO CORRIGIDO: Se não achou no banco, é 404 REAL.
            render404();
        }
    }
    
    // CENÁRIO B: É um Prompt?
    else if ($conn && preg_match('/\/prompt\/(\d+)/', $pathOnly, $matches)) {
        $pId = $matches[1];
        // ADICIONADO: 'content' para uso no SSR
        $stmt = $conn->prepare("SELECT title, description, content, created_at FROM prompts WHERE id = ?");
        $stmt->execute([$pId]);
        $prompt = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($prompt) {
            $metaTitle = htmlspecialchars($prompt['title']) . " | Prompt Prontai";
            $cleanDesc = strip_tags($prompt['description']);
            $metaDesc = mb_substr($cleanDesc, 0, 160) . (mb_strlen($cleanDesc) > 160 ? '...' : '');
            $metaType = "article";
            
            // Disponibiliza dados para o HTML (SSR)
            $ssrData = $prompt;
            $ssrData['type'] = 'prompt';
        } else {
            // ERRO CRÍTICO CORRIGIDO: ID inválido gera 404
            render404();
        }
    }

    // CENÁRIO C: Coleção Pública
    else if ($conn && preg_match('/\/colecao\/(\d+)/', $pathOnly, $matches)) {
        $colId = $matches[1];
        $stmt = $conn->prepare("SELECT name, user_id FROM collections WHERE id = ? AND is_public = 1");
        $stmt->execute([$colId]);
        $colInfo = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($colInfo) {
            $metaTitle = htmlspecialchars($colInfo['name']) . " | Coleção Prontai";
            $metaDesc = "Confira esta coleção de prompts curada no Prontai.";
        } else {
            // Coleção privada ou inexistente gera 404
            render404();
        }
    }

    // CENÁRIO D: Páginas Legais
    else if ($pathOnly === '/termos') {
        $metaTitle = "Termos de Uso | Prontai";
        $metaDesc = "Leia os termos e condições de uso da plataforma Prontai.";
    }
    else if ($pathOnly === '/privacidade') {
        $metaTitle = "Política de Privacidade | Prontai";
        $metaDesc = "Entenda como coletamos e protegemos seus dados.";
    }
    else if ($pathOnly === '/diretrizes') {
        $metaTitle = "Diretrizes da Comunidade | Prontai";
        $metaDesc = "Regras de conduta e segurança para compartilhar prompts.";
    }
    else if ($pathOnly === '/faq') {
        $metaTitle = "Perguntas Frequentes (FAQ) | Prontai";
        $metaDesc = "Tire suas dúvidas sobre como usar, criar e compartilhar prompts.";
    }

    // CENÁRIO E: Encurtador
    else if ($conn && preg_match('/^\/s\/([a-zA-Z0-9]+)$/', $pathOnly, $matches)) { 
        $code = $matches[1];
        $stmt = $conn->prepare("SELECT original_url FROM short_links WHERE code = ?");
        $stmt->execute([$code]);
        $link = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($link) {
            $conn->query("UPDATE short_links SET clicks = clicks + 1 WHERE code = '$code'");
            header("Location: " . $link['original_url'], true, 301);
            exit;
        } else {
            // Link curto inexistente
            render404();
        }
    }

} catch (Exception $e) {
    error_log("Erro SEO: " . $e->getMessage());
    // Em caso de erro grave de banco, mantemos o fluxo normal para não quebrar tudo,
    // mas o SEO ficará com o padrão.
}
?>
<!DOCTYPE html>
<html lang="pt-BR">
<head>
    <meta charset="UTF-8">
    
    <script>
        (function() {
            // 1. Aplica o tema imediatamente
            const savedTheme = localStorage.getItem('prontai_theme') || 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
            
            // 2. Define as cores IDÊNTICAS ao CSS
            // Dark: #09090b | Light: #fafafa (Zinc-50)
            const themeColor = savedTheme === 'light' ? '#fafafa' : '#09090b';
            
            // 3. Cria/Atualiza a Meta Tag
            let meta = document.querySelector('meta[name="theme-color"]');
            if (!meta) {
                meta = document.createElement('meta');
                meta.name = "theme-color";
                document.head.appendChild(meta);
            }
            meta.setAttribute('content', themeColor);
        })();
    </script>

    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <base href="<?php echo BASE_URL; ?>">
    
    <title><?php echo htmlspecialchars($metaTitle); ?></title>
    <meta name="description" content="<?php echo htmlspecialchars($metaDesc); ?>">
    
    <meta property="og:type" content="<?php echo $metaType; ?>">
    <meta property="og:url" content="<?php echo $metaUrl; ?>">
    <meta property="og:title" content="<?php echo htmlspecialchars($metaTitle); ?>">
    <meta property="og:description" content="<?php echo htmlspecialchars($metaDesc); ?>">
    <meta property="og:image" content="<?php echo $metaImage; ?>">

    <link rel="canonical" href="<?php echo htmlspecialchars($canonicalUrl); ?>">
    <link rel="manifest" href="/manifest.json">
    <link rel="icon" type="image/png" href="<?php echo BASE_URL; ?>assets/favicon.png"> 
    
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="preconnect" href="https://cdn.jsdelivr.net">
    <link rel="preconnect" href="https://unpkg.com">

    <link rel="preload" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;700;800&family=Courier+Prime&display=swap" as="style" onload="this.onload=null;this.rel='stylesheet'">
    <noscript><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@400;500;700;800&family=Courier+Prime&display=swap" rel="stylesheet"></noscript>

    <link rel="preload" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css" as="style" onload="this.onload=null;this.rel='stylesheet'">
    <noscript><link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/flatpickr/dist/flatpickr.min.css"></noscript>

    <link rel="preload" href="assets/css/style.css?v=<?php echo APP_VERSION; ?>" as="style" onload="this.onload=null;this.rel='stylesheet'">
    <noscript><link rel="stylesheet" href="assets/css/style.css?v=<?php echo APP_VERSION; ?>"></noscript>

    <script src="https://unpkg.com/@phosphor-icons/web" defer></script>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/dompurify/3.0.8/purify.min.js" defer></script>
    <script src="https://cdn.jsdelivr.net/npm/flatpickr" defer></script>
    <script src="https://npmcdn.com/flatpickr/dist/l10n/pt.js" defer></script>
    <script src="https://cdn.jsdelivr.net/npm/chart.js" defer></script>

    <script async src="https://www.googletagmanager.com/gtag/js?id=G-WV5HFD8HSK"></script>
    <script>
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', 'G-WV5HFD8HSK');
    </script>

    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "name": "Prontai",
      "url": "<?php echo BASE_URL; ?>",
      "potentialAction": {
        "@type": "SearchAction",
        "target": "<?php echo BASE_URL; ?>?q={search_term_string}",
        "query-input": "required name=search_term_string"
      }
    }
    </script>

    <script>
        const baseUrl = '<?php echo rtrim(BASE_URL, "/"); ?>';
        window.API_URL = baseUrl + '/api.php';
        window.currentUser = <?php 
            if (isset($_SESSION['user_logged_in']) && $_SESSION['user_logged_in'] && isset($_SESSION['user_id'])) {
                echo json_encode([
                    'logged_in' => true,
                    'user' => [
                        'id' => $_SESSION['user_id'], 
                        'role' => $_SESSION['user_role'] ?? 'user',
                        'first_name' => $_SESSION['user_first_name'] ?? '',
                        'last_name' => $_SESSION['user_last_name'] ?? '', 
                        'username' => $_SESSION['user_username'] ?? '',
                        'birth_date' => $_SESSION['user_birth_date'] ?? null,
                        'is_admin' => (isset($_SESSION['user_role']) && $_SESSION['user_role'] === 'admin')
                    ]
                ]);
            } else {
                echo 'null';
            }
        ?>;
    </script>

    <script src="assets/js/app.js?v=<?php echo APP_VERSION; ?>" defer></script>
    <script src="assets/js/auth.js?v=<?php echo APP_VERSION; ?>" defer></script>
    <script src="assets/js/media.js?v=<?php echo APP_VERSION; ?>" defer></script>
    <script src="assets/js/admin.js?v=<?php echo APP_VERSION; ?>" defer></script>
    <script type="module" src="assets/js/editor.js?v=<?php echo APP_VERSION; ?>"></script>
    <script src="assets/js/public.js?v=<?php echo APP_VERSION; ?>" defer></script>
    <script src="assets/js/notifications.js?v=<?php echo APP_VERSION; ?>" defer></script>

    <style>
        :root { --bg-body: #09090b; --primary: #3b82f6; }
        
        [data-theme="light"] { --bg-body: #fafafa; } 
        
        #preloader {
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            z-index: 999999;
            background-color: var(--bg-body); /* Usa a variável, não cor fixa */
            display: flex; align-items: center; justify-content: center;
            opacity: 1 !important; visibility: visible !important;
            transition: opacity 0.5s ease, visibility 0.5s;
        }
        
        #preloader { animation: safetyHide 0s 5s forwards; }
        @keyframes safetyHide { to { visibility: hidden; pointer-events: none; } }

        .loader-content { text-align: center; }
        .loading-bar-container {
            width: 200px; height: 4px; background: #27272a;
            border-radius: 4px; margin-top: 20px; overflow: hidden; position: relative;
        }
        .loading-bar {
            position: absolute; top: 0; left: 0; height: 100%; width: 50%;
            background: #3b82f6; border-radius: 4px;
            animation: indeterminate 1.5s infinite ease-in-out;
        }
        @keyframes indeterminate {
            0% { left: -50%; width: 50%; } 50% { left: 25%; width: 75%; } 100% { left: 100%; width: 50%; }
        }
        
        body { 
            overflow: hidden; 
            margin: 0; 
            background-color: var(--bg-body);
        }
    </style>
</head>
<body>
    <div id="preloader">
        <div class="loader-content">
            <div class="logo-text" style="font-size: 2.5rem;">Pront<span class="ai">ai</span></div>
            <div class="loading-bar-container">
                <div class="loading-bar"></div>
            </div>
        </div>
    </div>

    <div id="public-container">
        <nav class="public-nav">
            <span class="btn-icon mobile-only" onclick="togglePublicSidebar()" style="font-size: 1.5rem; margin-right: 12px; margin-top: 5px; color: var(--text-main);">
                <i class="ph ph-list"></i>
            </span>

            <div class="logo-text" onclick="showPublicView('hero')">Pront<span class="ai">ai</span></div>

            <div class="nav-links desktop-only">
                <button class="nav-link active" onclick="showPublicView('hero')">Explorar</button>
                
                <button class="nav-link" onclick="openDonationModal()" style="color: var(--success); font-weight: 500;">
                    <i class="ph-bold ph-heart" style="margin-right: 4px;"></i> Apoiar
                </button>
                <button class="nav-link" onclick="showPublicView('blog')">Blog</button>
                
                <button class="btn" onclick="checkLoginAction('dashboard')">
                    <i class="ph-fill ph-layout"></i> Acessar Painel
                </button>
                <button class="theme-switch" onclick="toggleTheme()" aria-label="Alternar para tema escuro ou claro" style="margin-left: 10px;">
                    <div class="theme-switch-handle">
                        <i class="ph-fill ph-moon" id="theme-icon"></i>
                    </div>
                </button>
            </div>
        </nav>

        <div class="offcanvas-overlay" onclick="togglePublicSidebar()"></div>
        
        <aside class="public-sidebar">
            <div class="sidebar-header">
                <div class="logo-text">Pront<span class="ai">ai</span></div>
                <button class="btn-close-sidebar" onclick="togglePublicSidebar()" aria-label="Fechar menu">
                    <i class="ph ph-x"></i>
                </button>
            </div>

            <div class="sidebar-content">
                <div class="sidebar-group">
                    <span class="group-title">Navegação</span>
                    
                    <button class="sidebar-item" onclick="showPublicView('hero'); togglePublicSidebar()">
                        <i class="ph ph-compass"></i> Explorar
                    </button>
                    
                    <button class="sidebar-item" onclick="openDonationModal(); togglePublicSidebar()" style="color: var(--success);">
                        <i class="ph-fill ph-heart"></i> Apoiar Projeto
                    </button>
                    <button class="sidebar-item" onclick="showPublicView('blog'); togglePublicSidebar()">
                        <i class="ph ph-article"></i> Blog
                    </button>

                    <button class="sidebar-item" onclick="navigateTo('/termos'); togglePublicSidebar()">
                        <i class="ph ph-scroll"></i>Termos
                    </button>

                    <button class="sidebar-item" onclick="navigateTo('/privacidade'); togglePublicSidebar()">
                        <i class="ph ph-shield-check"></i>Privacidade
                    </button>

                    <button class="sidebar-item" onclick="navigateTo('/diretrizes'); togglePublicSidebar()">
                        <i class="ph ph-book-open-text"></i>Diretrizes
                    </button>

                    <button class="sidebar-item" onclick="navigateTo('/faq'); togglePublicSidebar()">
                        <i class="ph ph-chat-circle-text"></i>FAQ
                    </button>
                </div>

                <div class="sidebar-footer">
                    <div class="sidebar-item theme-row">
                        <span style="display:flex; gap:16px; align-items:center;">
                            <i class="ph ph-palette"></i> Modo
                        </span>
                        <button class="theme-switch" onclick="toggleTheme()" aria-label="Alternar para tema escuro ou claro" style="margin:0;">
                            <div class="theme-switch-handle">
                                <i class="ph-fill ph-moon" id="mobile-sidebar-theme-icon"></i>
                            </div>
                        </button>
                    </div>

                    <button class="btn btn-primary" style="width: 100%; margin-top: 20px; justify-content: center;" onclick="checkLoginAction('dashboard'); togglePublicSidebar()">
                        <i class="ph-fill ph-layout"></i> Acessar Painel
                    </button>
                </div>
            </div>
        </aside>

        <main class="main-layout-wrapper">
            <section class="hero fade-in <?php echo isset($ssrData) ? 'hidden' : ''; ?>" id="hero-section">
                <h1 class="hero-title">Prompts Inteligentes para Mentes Criativas.</h1>
                <p class="hero-subtitle">Descubra, crie e compartilhe os melhores comandos para IA. Uma biblioteca curada pela comunidade e especialistas.</p>
                
                <div class="search-container">
                    <i class="ph ph-magnifying-glass search-icon"></i>
                    
                    <label for="public-model-filter" class="sr-only">Filtrar por Modelo de IA</label>
                    <select id="public-model-filter" onchange="loadPublicPrompts()">
                        <option value="">Modelos</option>
                        <option value="GPT-4">GPT-4 / ChatGPT</option>
                        <option value="Claude 3">Claude 3</option>
                        <option value="Gemini Pro">Gemini Pro</option>
                        <option value="Midjourney">Midjourney</option>
                        <option value="DALL-E 3">DALL-E 3</option>
                        <option value="Stable Diffusion">Stable Diffusion</option>
                    </select>

                    <label for="public-search" class="sr-only">Buscar Prompts</label>
                    <input type="text" class="main-search" id="public-search" placeholder="Busque por prompts ou temas..." onkeyup="debounceSearchPublic()">
                </div>

                <div class="tags-wrapper">
                    <div class="tags-container no-scrollbar tags-list-container" style="justify-content: flex-start;">
                        <button class="tag-pill active" onclick="filterDashTag('', this)" style="border-style: dashed;">Carregando categorias...</button>
                    </div>
                </div>
            </section>

            <section id="prompts-section" class="grid-section fade-in <?php echo isset($ssrData) ? 'hidden' : ''; ?>">
                <div class="grid-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px;">
                    <h2 class="grid-title" style="margin:0;">Prompts em Destaque</h2>
                    
                    <div class="sort-dropdown-wrapper">
                        <i class="ph ph-sort-ascending"></i>
                        <label for="public-sort-filter" class="sr-only">Ordenar resultados</label>
                        <select id="public-sort-filter" onchange="loadPublicPrompts()">
                            <option value="newest">Mais Recentes</option>
                            <option value="popular">Mais Usados</option>
                            <option value="top_rated">Bem Avaliados</option>
                            <option value="alpha">Ordem A-Z</option>
                        </select>
                    </div>
                </div>

                <div class="prompt-grid" id="public-prompts-grid">
                    </div>

                <div style="text-align: center; margin-top: 30px;">
                    <button class="btn-outline" id="load-more-public" onclick="loadMorePublic()">Carregar Mais</button>
                </div>
            </section>

            <section id="blog-section" class="grid-section hidden fade-in">
                <div class="grid-header">
                    <h2 class="grid-title">Últimas do Blog</h2>
                </div>

                <div class="tags-wrapper" style="margin: 0 0 30px 0; max-width: 100%;">
                    <div class="tags-container no-scrollbar" style="justify-content: flex-start;">
                        <button class="tag-pill active" onclick="filterPublicBlogTag('', this)">Todos</button>
                        <button class="tag-pill" onclick="filterPublicBlogTag('Notícias', this)">Notícias</button>
                        <button class="tag-pill" onclick="filterPublicBlogTag('Tutoriais', this)">Tutoriais</button>
                        <button class="tag-pill" onclick="filterPublicBlogTag('Dicas', this)">Dicas</button>
                    </div>
                </div>

                <div class="blog-grid" id="public-blog-grid">
                    </div>
            </section>

            <section id="faq-section" class="hidden fade-in">
                <div class="faq-container">
                    <header class="faq-header">
                        <span class="badge community">Tire suas dúvidas</span>
                        <h1 class="faq-title">Perguntas Frequentes (FAQ)</h1>
                        <p class="faq-subtitle">Entenda como o <strong>Prontai</strong> ajuda você a dominar a Engenharia de Prompt e extrair o máximo das IAs.</p>
                    </header>

                    <div class="faq-grid">
                        <div class="faq-group">
                            <h3>Sobre a Plataforma</h3>
                            
                            <details class="faq-item">
                                <summary>O que é o Prontai e como ele funciona?</summary>
                                <div class="faq-content">
                                    <p>O <strong>Prontai</strong> é a maior biblioteca colaborativa de prompts (comandos) para Inteligência Artificial do Brasil. Funciona como um repositório onde a comunidade compartilha, testa e aprimora comandos para ferramentas como <strong>ChatGPT</strong>, <strong>Midjourney</strong>, <strong>Gemini</strong> e <strong>Claude</strong>. Nosso objetivo é democratizar o acesso à Engenharia de Prompt de alta qualidade.</p>
                                </div>
                            </details>

                            <details class="faq-item">
                                <summary>O uso do site é gratuito?</summary>
                                <div class="faq-content">
                                    <p>Sim! A visualização e cópia dos prompts é <strong>100% gratuita</strong>. Para recursos avançados, como salvar favoritos, criar suas próprias coleções ou publicar seus prompts, basta criar uma conta gratuita utilizando seu e-mail, Google ou Discord.</p>
                                </div>
                            </details>
                        </div>

                        <div class="faq-group">
                            <h3>Utilizando Prompts</h3>

                            <details class="faq-item">
                                <summary>Como copio e utilizo um prompt?</summary>
                                <div class="faq-content">
                                    <p>É muito simples. Ao encontrar um prompt desejado, clique no botão <strong>"Copiar"</strong>. Em seguida, vá até sua IA favorita (como o ChatGPT ou Bing Copilot), cole o texto (Ctrl+V) e preencha os campos entre colchetes (ex: <code>[SEU TEMA]</code>) com as informações do seu caso específico.</p>
                                </div>
                            </details>

                            <details class="faq-item">
                                <summary>Os prompts funcionam em qualquer Inteligência Artificial?</summary>
                                <div class="faq-content">
                                    <p>A maioria dos prompts de texto funciona bem em LLMs (Large Language Models) como GPT-4, Llama 3 e Claude. No entanto, prompts de imagem (geração visual) são específicos: um comando para o <strong>Midjourney</strong> pode precisar de ajustes para funcionar no <strong>DALL-E 3</strong>. Verifique as tags do prompt para saber a compatibilidade ideal.</p>
                                </div>
                            </details>
                        </div>

                        <div class="faq-group">
                            <h3>Criação e Conta</h3>

                            <details class="faq-item">
                                <summary>Como posso publicar meus próprios prompts?</summary>
                                <div class="faq-content">
                                    <p>Após fazer login, acesse seu <strong>Painel (Dashboard)</strong> e clique em "Novo Prompt". Nossa ferramenta conta com um assistente de IA que ajuda a gerar descrições e exemplos automaticamente para o seu comando. Após o envio, nossa equipe revisa o conteúdo para garantir a qualidade antes de publicá-lo.</p>
                                </div>
                            </details>

                            <details class="faq-item">
                                <summary>O que é a "Engenharia de Prompt"?</summary>
                                <div class="faq-content">
                                    <p>Engenharia de Prompt é a arte e ciência de criar comandos precisos para guiar modelos de IA a gerarem os melhores resultados possíveis. No Prontai, você aprende essa habilidade na prática, analisando como os melhores criadores estruturam seus pedidos.</p>
                                </div>
                            </details>
                        </div>
                    </div>
                    
                    <div style="text-align: center; margin-top: 60px;">
                        <p style="color: var(--text-muted);">Ainda tem dúvidas?</p>
                        <a href="mailto:suporte@prontai.com" class="btn-outline" style="display: inline-flex; margin-top: 10px;">Fale Conosco</a>
                    </div>
                </div>
            </section>

            <section id="terms-section" class="hidden fade-in">
                <div class="faq-container">
                    <header class="faq-header">
                        <h1 class="faq-title">Termos de Uso</h1>
                        <p class="faq-subtitle">Última atualização: Dezembro de 2025</p>
                    </header>
                    <div class="article-content" style="max-width: 800px; margin: 0 auto;">
                        <h3>1. Aceitação</h3>
                        <p>Ao acessar e usar o Prontai, você concorda em cumprir estes termos de serviço, todas as leis e regulamentos aplicáveis. Se você não concordar com algum desses termos, está proibido de usar ou acessar este site.</p>
                        
                        <h3>2. Licença de Uso</h3>
                        <p>O Prontai é uma plataforma colaborativa. O conteúdo (prompts) é compartilhado sob licença Creative Commons (CC BY-SA), permitindo uso e adaptação com atribuição.</p>

                        <h3>3. Isenção de Responsabilidade</h3>
                        <p>Os materiais no site da Prontai são fornecidos 'como estão'. Não oferecemos garantias, expressas ou implícitas, sobre a precisão ou confiabilidade dos resultados gerados pelas IAs a partir dos prompts aqui listados.</p>
                    </div>
                </div>
            </section>

            <section id="privacy-section" class="hidden fade-in">
                <div class="faq-container">
                    <header class="faq-header">
                        <h1 class="faq-title">Política de Privacidade</h1>
                        <p class="faq-subtitle">Sua segurança é nossa prioridade.</p>
                    </header>
                    <div class="article-content" style="max-width: 800px; margin: 0 auto;">
                        <h3>1. Coleta de Dados</h3>
                        <p>Coletamos informações mínimas necessárias para o funcionamento da conta: Nome, E-mail e dados públicos de perfil (se logar com Google/Discord).</p>

                        <h3>2. Uso das Informações</h3>
                        <p>Utilizamos seus dados apenas para: Gerenciar sua conta, personalizar sua experiência no painel e enviar atualizações importantes (se autorizado).</p>

                        <h3>3. Cookies</h3>
                        <p>Utilizamos cookies essenciais para manter sua sessão de login ativa e cookies analíticos anônimos para entender como melhorar a plataforma.</p>
                    </div>
                </div>
            </section>

            <section id="guidelines-section" class="hidden fade-in">
                <div class="faq-container">
                    <header class="faq-header">
                        <h1 class="faq-title">Diretrizes da Comunidade</h1>
                        <p class="faq-subtitle">Mantendo o Prontai seguro e útil para todos.</p>
                    </header>
                    <div class="article-content" style="max-width: 800px; margin: 0 auto;">
                        <h3>🚫 O que é proibido</h3>
                        <ul>
                            <li><strong>Conteúdo NSFW:</strong> Prompts para gerar nudez, violência extrema ou conteúdo sexualmente explícito não são permitidos.</li>
                            <li><strong>Discurso de Ódio:</strong> Qualquer prompt que incentive discriminação, racismo ou homofobia será removido e o usuário banido.</li>
                            <li><strong>Spam:</strong> Publicar o mesmo prompt repetidamente ou conteúdo sem sentido.</li>
                        </ul>

                        <h3>✅ Boas Práticas</h3>
                        <ul>
                            <li>Use títulos claros e descritivos.</li>
                            <li>Inclua exemplos de saída para ajudar outros usuários.</li>
                            <li>Dê crédito se você adaptou o prompt de outra pessoa.</li>
                        </ul>
                    </div>
                </div>
            </section>

            <section id="prompt-view-section" class="<?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? 'fade-in' : 'hidden fade-in'; ?>">
                <nav class="breadcrumb">
                    <a href="/" onclick="showPublicView('hero'); return false;">Início</a>
                    <i class="ph-bold ph-caret-right sep"></i>
                    <span id="pv-cat-crumb" style="cursor:pointer;" onclick="filterPublicTag(this.innerText, document.querySelector('.tag-pill'))">
                        <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? htmlspecialchars($ssrData['tag']) : 'Geral'; ?>
                    </span>
                    <i class="ph-bold ph-caret-right sep"></i>
                    <span class="current" id="pv-title-crumb">
                        <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? htmlspecialchars($ssrData['title']) : '...'; ?>
                    </span>
                </nav>

                <div class="pv-layout">
                    <div class="pv-main">
                        <div class="pv-header">
                            <div style="display:flex; gap:10px; margin-bottom:12px;">
                                <span class="badge" id="pv-badge-origin">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt' && $ssrData['is_admin'] == 1) ? 'Oficial' : 'Comunidade'; ?>
                                </span>
                                <span class="badge cat" id="pv-badge-cat">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? htmlspecialchars($ssrData['tag']) : 'Categoria'; ?>
                                </span>
                            </div>
                            <h1 id="pv-title">
                                <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? htmlspecialchars($ssrData['title']) : 'Título do Prompt'; ?>
                            </h1>
                            <div style="display:flex; align-items:center; gap:12px; font-size:0.9rem; color:var(--text-muted);">
                                <span><i class="ph ph-calendar"></i> <span id="pv-date">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? date('d/m/Y', strtotime($ssrData['created_at'])) : '...'; ?>
                                </span></span>
                                <span>•</span>
                                <span style="display:flex; align-items:center; gap:4px; color:var(--warning);">
                                    <i class="ph-fill ph-star"></i> <span id="pv-rating-avg">
                                        <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? number_format($ssrData['rating_avg'], 1) : '0.0'; ?>
                                    </span>
                                </span>
                            </div>
                        </div>

                        <div class="pv-copy-box">
                            <pre class="pv-content-pre" id="pv-content"><?php 
                                if (isset($ssrData) && $ssrData['type'] === 'prompt') {
                                    echo htmlspecialchars($ssrData['content']);
                                } else {
                                    echo 'Carregando prompt...';
                                }
                            ?></pre>
                            <button class="pv-copy-btn-floating" onclick="copyPromptFromView(this)" title="Copiar Prompt">
                                <i class="ph ph-copy"></i>
                            </button>
                        </div>

                        <div>
                            <div class="pv-tabs-nav">
                                <button class="pv-tab active" onclick="switchPvTab('desc')">Sobre</button>
                                <button class="pv-tab" onclick="switchPvTab('comments')">Comentários (<span id="pv-comment-count">0</span>)</button>
                            </div>

                            <div id="pv-tab-desc" class="fade-in">
                                <div id="pv-description-block">
                                    <h4 style="margin-bottom:10px;">Como usar</h4>
                                    <p class="pv-desc-text" id="pv-description">
                                        <?php 
                                        if (isset($ssrData) && $ssrData['type'] === 'prompt' && !empty($ssrData['description'])) {
                                            echo nl2br(htmlspecialchars($ssrData['description']));
                                        } else {
                                            echo 'O autor não forneceu instruções adicionais.';
                                        }
                                        ?>
                                    </p>
                                </div>
                                <div id="pv-example-block" style="margin-top:30px; <?php echo (isset($ssrData) && empty($ssrData['example_output'])) ? 'display:none;' : ''; ?>">
                                    <h4 style="margin-bottom:10px;">Exemplo de Resultado</h4>
                                    <div class="pv-desc-text" id="pv-example" style="background:var(--bg-input); padding:16px; border-radius:8px; font-style:italic;">
                                        <?php echo (isset($ssrData) && !empty($ssrData['example_output'])) ? htmlspecialchars($ssrData['example_output']) : ''; ?>
                                    </div>
                                </div>
                            </div>

                            <div id="pv-tab-comments" class="hidden fade-in">
                                <div class="form-group">
                                    <textarea id="pv-new-comment" placeholder="Deixe sua dúvida ou feedback..." style="min-height:80px;"></textarea>
                                    <div style="display:flex; justify-content:space-between; margin-top:10px; align-items:center;">
                                        <div class="rating-input" id="pv-rating-input">
                                            <span style="font-size:0.8rem; color:var(--text-muted); margin-right:8px;">Sua nota:</span>
                                            <i class="ph ph-star" onclick="setRating(1)" data-val="1"></i>
                                            <i class="ph ph-star" onclick="setRating(2)" data-val="2"></i>
                                            <i class="ph ph-star" onclick="setRating(3)" data-val="3"></i>
                                            <i class="ph ph-star" onclick="setRating(4)" data-val="4"></i>
                                            <i class="ph ph-star" onclick="setRating(5)" data-val="5"></i>
                                        </div>
                                        <button class="btn btn-sm" onclick="submitComment()">Enviar</button>
                                    </div>
                                </div>
                                <div id="pv-comments-list" style="margin-top:30px;"></div>
                            </div>
                        </div>
                    </div>

                    <aside class="pv-sidebar">
                        <div class="pv-vote-box" style="display: flex; align-items: center; justify-content: space-between; background: var(--bg-card); padding: 16px; border-radius: var(--radius-md); border: var(--border); margin-bottom: 20px;">
                            <span style="font-size: 0.9rem; font-weight: 600; color: var(--text-muted);">Avaliação da Comunidade</span>
                            <div style="display: flex; align-items: center; gap: 12px; background: var(--bg-input); padding: 6px 12px; border-radius: 50px;">
                                <button id="btn-vote-down" onclick="handleVote(-1)" style="background: none; border: none; cursor: pointer; font-size: 1.2rem; color: var(--text-muted); display: flex; transition: 0.2s;">
                                    <i class="ph-bold ph-thumbs-down"></i>
                                </button>
                                <span id="pv-score-val" style="font-weight: 700; font-size: 1.1rem; min-width: 20px; text-align: center;">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? (int)$ssrData['score'] : '0'; ?>
                                </span>
                                <button id="btn-vote-up" onclick="handleVote(1)" style="background: none; border: none; cursor: pointer; font-size: 1.2rem; color: var(--text-muted); display: flex; transition: 0.2s;">
                                    <i class="ph-bold ph-thumbs-up"></i>
                                </button>
                            </div>
                        </div>

                        <div class="pv-card-author">
                            <div id="pv-author-avatar" style="width:48px; height:48px; border-radius:50%; background:var(--bg-input); display:flex; align-items:center; justify-content:center; overflow:hidden;">
                                <?php if (isset($ssrData) && !empty($ssrData['creator_avatar'])): ?>
                                    <img src="<?php echo $ssrData['creator_avatar']; ?>" style="width:100%;height:100%;object-fit:cover;">
                                <?php else: ?>
                                    <i class="ph ph-user"></i>
                                <?php endif; ?>
                            </div>
                            <div>
                                <span style="font-size:0.75rem; color:var(--text-muted); text-transform:uppercase;">Criado por</span>
                                <h4 style="margin:0; font-size:1rem;" id="pv-author-name">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? htmlspecialchars($ssrData['creator_name']) : 'Nome do Autor'; ?>
                                </h4>
                            </div>
                        </div>

                        <div class="pv-actions">
                            <button class="pv-btn-action pv-btn-save" id="pv-btn-save" onclick="toggleSaveFromView()">
                                <i class="ph ph-bookmark-simple"></i> Salvar na Coleção
                            </button>
                            <button class="pv-btn-action pv-btn-save" onclick="sharePrompt()">
                                <i class="ph ph-share-network"></i> Compartilhar
                            </button>
                        </div>

                        <div class="pv-stats-grid">
                            <div class="pv-stat-box">
                                <span class="pv-stat-num" id="pv-stat-views">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? (int)$ssrData['views_count'] : '-'; ?>
                                </span>
                                <span class="pv-stat-label">Views</span>
                            </div>
                            <div class="pv-stat-box">
                                <span class="pv-stat-num" id="pv-stat-copies">
                                    <?php echo (isset($ssrData) && $ssrData['type'] === 'prompt') ? (int)$ssrData['usage_count'] : '-'; ?>
                                </span>
                                <span class="pv-stat-label">Cópias</span>
                            </div>
                        </div>

                        <div id="pv-related-block" class="hidden" style="margin-top: 20px; border-top: var(--border); padding-top: 20px;">
                            <h4 style="font-size:0.8rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:1px; margin-bottom:16px;">Veja Também</h4>
                            <div id="pv-related-list" class="pv-related-list"></div>
                        </div>
                    </aside>
                </div>
            </section>

            <?php if (isset($ssrData) && $ssrData['type'] === 'prompt'): ?>
            <script>
                // Sincroniza o estado do JS com o que o PHP renderizou
                window.addEventListener('DOMContentLoaded', () => {
                    currentPromptViewId = <?php echo (int)$pId; ?>;
                    // Se você tiver uma função que busca o restante dos dados (likes/comentários)
                    // Você pode chamá-la aqui para "hidratar" a página
                    if(typeof loadPromptStats === 'function') loadPromptStats(currentPromptViewId);
                });
            </script>
            <?php endif; ?>
            
            <section id="article-view-section" class="grid-section <?php echo (isset($ssrData) && $ssrData['type'] === 'blog') ? '' : 'hidden'; ?>">
                <div id="article-full-content" class="article-view">
                    <?php if (isset($ssrData) && $ssrData['type'] === 'blog'): ?>
                        
                        <nav class="breadcrumb">
                            <a href="<?php echo BASE_URL; ?>" onclick="showPublicView('hero'); return false;">Início</a>
                            <i class="ph-bold ph-caret-right sep"></i>
                            <a href="<?php echo BASE_URL; ?>/blog" onclick="showPublicView('blog'); return false;">Blog</a>
                            <i class="ph-bold ph-caret-right sep"></i>
                            <span class="current"><?php echo htmlspecialchars($ssrData['title']); ?></span>
                        </nav>

                        <?php if (!empty($ssrData['cover_image'])): ?>
                            <img src="<?php echo htmlspecialchars($ssrData['cover_image']); ?>" 
                                alt="<?php echo htmlspecialchars($ssrData['title']); ?>" 
                                class="article-hero-image fade-in">
                        <?php endif; ?>

                        <header class="article-header">
                            <h1 class="article-title"><?php echo htmlspecialchars($ssrData['title']); ?></h1>
                            <?php if (!empty($ssrData['subtitle'])): ?>
                                <h2 class="article-subtitle"><?php echo htmlspecialchars($ssrData['subtitle']); ?></h2>
                            <?php endif; ?>
                            
                            <div class="article-meta">
                                <span><i class="ph ph-calendar"></i> <?php echo date('d/m/Y', strtotime($ssrData['created_at'])); ?></span>
                            </div>
                        </header>

                        <div class="article-content">
                            <?php 
                            // Blog geralmente salva HTML. Imprimimos direto (cuidado com XSS se for user-generated)
                            // Como é blog oficial, assumimos seguro.
                            echo $ssrData['content']; 
                            ?>
                        </div>

                        <div id="blog-comments-placeholder" style="margin-top: 40px; text-align:center;">
                            <i class="ph ph-spinner ph-spin"></i> Carregando interações...
                        </div>

                    <?php else: ?>
                        <div style="text-align:center; padding: 40px;">Carregando artigo...</div>
                    <?php endif; ?>
                </div>
            </section>
        </div>    

        <footer class="site-footer">
            <div class="footer-content">
                <div class="footer-grid">
                    <div class="footer-col">
                        <div class="logo-text" style="margin-bottom: 16px;">Pront<span class="ai">ai</span></div>
                        <p>A maior biblioteca aberta de prompts.</p>
                        <p style="font-size: 0.85rem;">Potencialize sua criatividade com comandos testados pela comunidade.</p>
                    </div>

                    <div class="footer-col">
                        <h4>Receba os melhores prompts</h4>
                        <p>Inscreva-se para receber atualizações semanais.</p>
                        <form class="newsletter-form" onsubmit="event.preventDefault(); alert('Inscrito com sucesso!');">
                            <input type="email" class="newsletter-input" placeholder="Seu melhor e-mail" aria-label="Digite seu e-mail para newsletter">
                            <button type="submit" class="btn" style="padding: 0 16px;">Inscrever</button>
                        </form>
                    </div>

                    <div class="footer-col">
                        <h4>Legal</h4>
                        <ul class="footer-links">
                            <li><button class="btn-ghost" onclick="navigateTo('/termos')" style="padding:0; height:auto; font-weight:normal;"><i class="ph ph-scroll"></i> Termos de Uso</button></li>
                            <li><button class="btn-ghost" onclick="navigateTo('/privacidade')" style="padding:0; height:auto; font-weight:normal;"><i class="ph ph-shield-check"></i> Política de Privacidade</button></li>
                            <li><button class="btn-ghost" onclick="navigateTo('/diretrizes')" style="padding:0; height:auto; font-weight:normal;"><i class="ph ph-book-open-text"></i> Diretrizes da Comunidade</button></li>
                            <li><button class="btn-ghost" onclick="navigateTo('/faq')" style="padding:0; height:auto; font-weight:normal;"><i class="ph ph-chat-circle-text"></i> Perguntas Frequentes</button></li>
                        </ul>
                    </div>

                    <div class="footer-col">
                        <h4>Contato</h4>
                        <ul class="footer-links">
                            <li><a href="mailto:contato@prontai.com"><i class="ph ph-envelope-simple"></i> contato@prontai.com</a></li>
                        </ul>
                    </div>
                </div>

                <div class="divider"></div>
                <p style="margin-top: 20px;">© 2025 Prontai. Todos os direitos reservados.</p>
            </div>
        </footer>

        <button class="back-to-top" id="btn-back-to-top" onclick="window.scrollTo({top: 0, behavior: 'smooth'})" aria-label="Voltar ao topo">
            <i class="ph ph-arrow-up"></i>
        </button>

    </div>

    <div id="dashboard-container" class="dashboard-container hidden">
        <div class="sidebar-overlay" onclick="toggleMobileSidebar()"></div>

        <aside class="sidebar" id="main-sidebar">
            <div class="sidebar-logo">
                Prontai <span style="font-size:0.8rem; color:var(--text-muted); margin-top:4px;">Painel</span>
                <button class="mobile-close-sidebar" onclick="toggleMobileSidebar()"><i class="ph ph-x"></i></button>
            </div>
            
            <nav class="sidebar-menu">
                <div id="admin-menu-items" class="hidden">
                    <button class="sidebar-btn" onclick="showDashView('dash-home', this)">
                        <i class="ph ph-house"></i> Visão Geral
                    </button>
                    <button class="sidebar-btn" onclick="showDashView('dash-prompts', this)">
                        <i class="ph ph-terminal-window"></i> Prompts
                    </button>
                    <button class="sidebar-btn" onclick="showDashView('dash-collections', this)">
                        <i class="ph ph-folders"></i> Coleções
                    </button>
                    <button class="sidebar-btn" onclick="showDashView('dash-library', this)">
                        <i class="ph ph-images"></i> Biblioteca
                    </button>
                    <button class="sidebar-btn" onclick="showDashView('dash-blog', this)">
                        <i class="ph ph-article"></i> Blog
                    </button>
                     <button class="sidebar-btn" onclick="showDashView('dash-users', this)">
                        <i class="ph ph-users"></i> Usuários
                    </button>
                </div>

                <div id="user-menu-items" class="hidden">
                    <button class="sidebar-btn" onclick="showDashView('dash-home', this)">
                        <i class="ph ph-house"></i> Início
                    </button>
                    
                    <button class="sidebar-btn" onclick="showDashView('dash-collections', this)">
                        <i class="ph ph-folders"></i> Coleções
                    </button>
                    
                    <button class="sidebar-btn" onclick="showDashView('dash-my-prompts', this)">
                        <i class="ph ph-folder-user"></i> Meus Prompts
                    </button>
                </div>

                <button class="sidebar-btn" onclick="openPromptEditor()">
                    <i class="ph ph-plus-circle" style="color: var(--primary);"></i> Novo Prompt
                </button>
                
                <div style="margin-top: auto; display: flex; flex-direction: column;">
                    
                    <div style="padding: 8px 12px; display: flex; align-items: center; justify-content: space-between; margin: 2px 0 0 0; min-height: 44px;">
                        <div style="display: flex; align-items: center; gap: 12px; font-size: 0.95rem; font-weight: 500; color: var(--text-muted);">
                            <i class="ph ph-palette"></i> <span>Modo</span>
                            <button class="theme-switch" onclick="toggleTheme()" style="margin: 0;">
                                <div class="theme-switch-handle">
                                    <i class="ph-fill ph-moon" id="sidebar-theme-icon"></i>
                                </div>
                            </button>
                        </div>
                    </div>

                    <button class="sidebar-btn" onclick="showDashView('dash-profile', this); fetchProfile();">
                        <i class="ph ph-user-gear"></i> Meu Perfil
                    </button>
                    <button class="sidebar-btn" onclick="showPublicView('hero')">
                        <i class="ph ph-arrow-u-up-left"></i> Voltar ao Site
                    </button>
                    <button class="sidebar-btn" onclick="requestLogout()">
                        <i class="ph ph-sign-out"></i> Sair
                    </button>
                </div>
            </nav>
            
             <div class="user-profile-summary" id="sidebar-user-profile">
                <div class="user-avatar-sm"><i class="ph ph-user"></i></div>
                 <div class="user-info-text">
                     <span class="user-name-sm">Carregando...</span>
                     <span class="user-role-sm">...</span>
                 </div>
            </div>
        </aside>

        <main class="main-content">
            <header class="top-toolbar">
                <div style="display: flex; align-items: center; gap: 16px;">
                    <span class="btn-icon-action mobile-only" onclick="toggleMobileSidebar()" style="font-size: 1.5rem; margin-right: 12px; margin-top: 5px; color: var(--text-main);">
                        <i class="ph ph-list"></i>
                    </span>
                    <h2 class="page-title" id="dash-page-title">Visão Geral</h2>
                </div>

                <div class="notification-system-container notif-wrapper">
                    <button class="btn-notif" onclick="notifManager.toggle(this)">
                        <i class="ph ph-bell"></i>
                        <span class="notif-badge hidden">0</span>
                    </button>
                    
                    <div class="notif-dropdown hidden">
                        <div class="notif-header">
                            <h4>Notificações</h4>
                            <button class="btn-mark-all" onclick="notifManager.markAllAsRead()">Ler tudo</button>
                        </div>
                        <div class="notif-list custom-scroll">
                            </div>
                    </div>
                </div>
            </header>

            <div class="admin-view-wrapper">
                
                <div id="dash-home" class="dash-view fade-in hidden">
                    <div class="dash-filters-bar" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; flex-wrap: wrap; gap: 16px;">
    
                        <h3 style="margin:0;">Métricas</h3>

                        <div class="date-filter-wrapper" style="position: relative;">
                            <input type="text" id="dash-date-range" class="form-input" placeholder="Filtrar Período" style="padding-left: 50px; width: 240px; background: var(--bg-card);">
                        </div>
                    </div>

                    <div class="admin-grid-2 charts-grid" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 24px; margin-bottom: 30px;">
                        
                        <div class="admin-card chart-card-container">
                            <h4 style="margin-bottom: 16px; font-size: 1rem; color: var(--text-muted);">Novos Usuários</h4>
                            
                            <div class="chart-canvas-wrapper">
                                <canvas id="chart-users"></canvas>
                            </div>
                        </div>

                        <div class="admin-card chart-card-container">
                            <h4 style="margin-bottom: 16px; font-size: 1rem; color: var(--text-muted);">Prompts Criados</h4>
                            
                            <div class="chart-canvas-wrapper">
                                <canvas id="chart-prompts"></canvas>
                            </div>
                        </div>
                    </div>

                    <div class="admin-grid-4" id="admin-stats-grid" style="margin-bottom: 30px;">
                        <div class="admin-card" style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
                            <div>
                                <span style="color: var(--text-muted); font-size: 0.9rem;">Total de Prompts</span>
                                <h3 style="font-size: 1.8rem; font-weight: 800; margin-top: 4px;" id="stat-total-prompts">-</h3>
                            </div>
                            <div style="width: 48px; height: 48px; background: rgba(59, 130, 246, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--primary);">
                                <i class="ph-fill ph-files" style="font-size: 1.5rem;"></i>
                            </div>
                        </div>

                        <div class="admin-card" style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
                            <div>
                                <span style="color: var(--text-muted); font-size: 0.9rem;">Usuários</span>
                                <h3 style="font-size: 1.8rem; font-weight: 800; margin-top: 4px;" id="stat-total-users">-</h3>
                            </div>
                            <div style="width: 48px; height: 48px; background: rgba(16, 185, 129, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--success);">
                                <i class="ph-fill ph-users" style="font-size: 1.5rem;"></i>
                            </div>
                        </div>

                        <div class="admin-card" style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
                            <div>
                                <span style="color: var(--text-muted); font-size: 0.9rem;">Pendentes</span>
                                <h3 style="font-size: 1.8rem; font-weight: 800; margin-top: 4px;" id="stat-pending">-</h3>
                            </div>
                            <div style="width: 48px; height: 48px; background: rgba(245, 158, 11, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--warning);">
                                <i class="ph-fill ph-hourglass" style="font-size: 1.5rem;"></i>
                            </div>
                        </div>

                        <div class="admin-card" style="display: flex; flex-direction: row; align-items: center; justify-content: space-between;">
                            <div>
                                <span style="color: var(--text-muted); font-size: 0.9rem;">Total de Usos</span>
                                <h3 style="font-size: 1.8rem; font-weight: 800; margin-top: 4px;" id="stat-usage">-</h3>
                            </div>
                            <div style="width: 48px; height: 48px; background: var(--bg-input); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: var(--text-main);">
                                <i class="ph-fill ph-chart-bar" style="font-size: 1.5rem;"></i>
                            </div>
                        </div>
                    </div>

                    <div style="display: grid; grid-template-columns: 1fr; gap: 24px;">
    
                        <div id="admin-sidebar-panels" style="display: none; flex-direction: column; gap: 24px;">
                            
                            <div class="admin-card" style="padding: 20px;">
                                <h4 style="margin-bottom: 16px; font-size: 1rem;">Ações Rápidas</h4>
                                <div style="display: flex; gap: 12px; flex-wrap: wrap;">
                                    <button class="btn" onclick="openPromptEditor()"><i class="ph ph-plus"></i> Novo Prompt</button>
                                    <button class="btn-outline" onclick="openBlogEditor()"><i class="ph ph-pen-nib"></i> Escrever Artigo</button>
                                </div>
                            </div>

                            <div class="admin-card" style="border: 1px dashed var(--border);">
                                <h4>Marketing</h4>
                                <p style="font-size: 0.9rem; color: var(--text-muted); margin-bottom: 15px;">
                                    Envie os 5 prompts mais populares para a base de usuários.
                                </p>
                                <button class="btn" onclick="triggerNewsletterBlast()">
                                    <i class="ph-fill ph-paper-plane-tilt"></i> Disparar Newsletter
                                </button>
                            </div>

                            <div class="admin-card" id="recent-users-card">
                                <h4 style="margin-bottom: 16px; font-size: 1rem;">Últimos Usuários</h4>
                                <div id="list-recent-users" style="display: flex; flex-direction: column; gap: 12px;">
                                    <p style="color:var(--text-muted);">Carregando...</p>
                                </div>
                                <button class="btn-ghost" style="width: 100%; margin-top: 10px;" onclick="showDashView('dash-users')">Ver todos</button>
                            </div>
                        </div>

                        <div class="admin-card">
                            <h4 id="recent-prompts-title" style="margin-bottom: 16px; font-size: 1rem;">Atividade Recente</h4>
                            
                            <div id="list-recent-prompts" style="display: flex; flex-direction: column; gap: 12px;">
                                <p style="color:var(--text-muted);">Carregando...</p>
                            </div>

                            <button id="btn-admin-manage-prompts" class="btn-ghost" style="display: none; width: 100%; margin-top: 10px;" onclick="showDashView('dash-prompts')">
                                Gerenciar Prompts
                            </button>
                        </div>

                    </div>
                </div>

                <div id="dash-prompts" class="dash-view hidden">
                    <div style="display: flex; gap: 16px; margin-bottom: 24px; flex-wrap: wrap;">
                        <div class="admin-search-wrapper" style="flex: 1; max-width: none;">
                            <i class="ph ph-magnifying-glass admin-search-icon"></i>
                            <input type="text" class="admin-search" id="prompts-search-input" placeholder="Buscar prompts..." onkeyup="debounceSearchPrompts()">
                        </div>
                        <button class="btn" onclick="openPromptEditor()">
                            <i class="ph ph-plus"></i> Novo Prompt
                        </button>
                    </div>

                    <div class="admin-bulk-bar" id="prompt-bulk-actions">
                        <span style="font-weight: 600; color: var(--primary);">
                            <span id="selected-count">0</span> selecionados
                        </span>
                        <div style="display: flex; gap: 10px;">
                            <button class="btn-static success" onclick="bulkUpdateStatus('approved')">Aprovar</button>
                            <button class="btn-static danger" onclick="bulkDeletePrompts()">Excluir</button>
                        </div>
                    </div>

                    <div style="margin-bottom: 24px;">
                        <div class="tags-container no-scrollbar" style="margin-bottom: 12px; justify-content: space-between; align-items: center;">
                            <div style="display: flex; gap: 10px;">
                                <button class="tag-pill active" onclick="filterDashStatus('all', this)">Todos</button>
                                <button class="tag-pill" onclick="filterDashStatus('approved', this)">Aprovados</button>
                                <button class="tag-pill" onclick="filterDashStatus('pending', this)">Pendentes</button>
                            </div>
                            <label class="custom-check-label">
                                <input type="checkbox" id="select-all-prompts" class="custom-check-input" onchange="toggleSelectAllPrompts(this)">
                                <span>Selecionar Visíveis</span>
                            </label>
                        </div>
                        
                        <div class="tags-container no-scrollbar tags-list-container" style="justify-content: flex-start;">
                            <button class="tag-pill active" onclick="filterDashTag('', this)" style="border-style: dashed;">Carregando categorias...</button>
                        </div>

                        <div class="admin-card" style="margin-top: 32px; margin-bottom: 40px; border: 1px solid var(--primary); background: rgba(59, 130, 246, 0.08); padding: 24px;">
                            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 20px;">
                                <div style="flex: 1;">
                                    <h4 style="margin: 0 0 8px 0; display: flex; align-items: center; gap: 10px; font-size: 1.1rem; color: var(--text-main);">
                                        <i class="ph-fill ph-sparkle" style="color: var(--primary); font-size: 1.3rem;"></i> 
                                        IA: Gerador em Massa
                                    </h4>
                                    <p style="margin: 0; font-size: 0.9rem; color: var(--text-muted); line-height: 1.5; max-width: 600px;">
                                        Identifica prompts sem descrição e gera instruções de uso e exemplos automaticamente utilizando Inteligência Artificial.
                                    </p>
                                </div>
                                
                                <div style="text-align: right; min-width: 120px;">
                                    <strong id="bulk-counter" style="font-size: 2rem; color: var(--text-main); line-height: 1;">0</strong>
                                    <span style="font-size: 0.8rem; display: block; color: var(--text-muted); margin-top: 4px; text-transform: uppercase; letter-spacing: 0.5px;">Pendentes</span>
                                </div>
                            </div>

                            <div id="bulk-progress-container" class="hidden" style="margin-top: 24px;">
                                <div style="height: 8px; width: 100%; background: var(--bg-body); border-radius: 10px; overflow: hidden; border: 1px solid var(--border);">
                                    <div id="bulk-progress-bar" style="height: 100%; width: 0%; background: var(--primary); transition: width 0.3s ease;"></div>
                                </div>
                                <div style="display: flex; justify-content: space-between; margin-top: 8px; font-size: 0.85rem; color: var(--text-muted);">
                                    <span id="bulk-status-text">Iniciando...</span>
                                    <span id="bulk-percent-text">0%</span>
                                </div>
                            </div>

                            <div style="margin-top: 24px; text-align: right; border-top: 1px solid rgba(59, 130, 246, 0.2); padding-top: 20px;">
                                <button id="btn-start-bulk" class="btn" onclick="startBulkProcess()" style="padding: 0 24px; height: 48px; font-size: 1rem;">
                                    <i class="ph-bold ph-play"></i> Iniciar Processamento
                                </button>
                            </div>
                        </div>
                    </div>

                    <div class="admin-grid-4" id="admin-prompts-grid"></div>

                    <div style="text-align: center; margin-top: 24px;">
                        <button class="btn-outline hidden" id="btn-load-more-admin" onclick="loadMoreAdminPrompts()">
                            Carregar Mais Prompts
                        </button>
                    </div>
                </div>

                <div id="dash-collections" class="dash-view hidden">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
                        <div style="display: flex; align-items: center; gap: 12px;">
                            <button class="btn-ghost hidden" id="btn-dash-back-col" onclick="loadUserCollectionsDash()">
                                <i class="ph ph-arrow-left"></i>
                            </button>
                            <h2 style="margin: 0; font-size: 1.5rem;" id="dash-col-title">Minhas Coleções</h2>
                        </div>
                        <button class="btn" onclick="createCollectionDash()">
                            <i class="ph ph-folder-plus"></i> Nova Pasta
                        </button>
                    </div>

                    <div id="dash-collections-grid" class="admin-grid-4">
                        </div>

                    <div id="dash-collection-items" class="hidden">
                        </div>
                </div>

                <div id="dash-blog" class="dash-view hidden">
                    <div style="display: flex; gap: 16px; margin-bottom: 24px; flex-wrap: wrap;">
                        <div class="admin-search-wrapper" style="flex: 1; max-width: none;">
                            <i class="ph ph-magnifying-glass admin-search-icon"></i>
                            <input type="text" class="admin-search" id="blog-search-input" placeholder="Buscar artigos..." onkeyup="debounceSearchBlog()">
                        </div>
                        <button class="btn" onclick="openBlogEditor()">
                            <i class="ph ph-plus"></i> Novo Artigo
                        </button>
                    </div>

                    <div class="tags-container no-scrollbar" style="margin-bottom: 24px; justify-content: flex-start;">
                        <button class="tag-pill active" onclick="filterBlogStatus('all', this)">Todos</button>
                        <button class="tag-pill" onclick="filterBlogStatus('published', this)">Publicados</button>
                        <button class="tag-pill" onclick="filterBlogStatus('draft', this)">Rascunhos</button>
                        <button class="tag-pill" onclick="filterBlogStatus('scheduled', this)">Agendados</button>
                    </div>

                    <div class="admin-grid-4" id="admin-blog-grid">
                        </div>
                </div>

                <div id="dash-library" class="dash-view hidden">
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                        <h3 style="margin: 0;">Biblioteca de Mídia</h3>
                        <button class="btn-ghost" onclick="mediaManager.refresh()"><i class="ph ph-arrows-clockwise"></i> Atualizar</button>
                    </div>

                    <div class="media-layout-wrapper" id="library-layout">
                        
                        <div class="media-main-area">
                            <div class="upload-zone" id="library-upload-zone">
                                <i class="ph ph-cloud-arrow-up" style="font-size: 2rem; color: var(--primary);"></i>
                                <p style="margin-top: 10px;">Arraste arquivos ou clique para upload</p>
                                <input type="file" id="library-file-input" hidden accept="image/*" multiple>
                            </div>

                            <div id="library-grid-container" class="media-grid custom-scroll">
                            </div>
                            
                            <div style="text-align: center; padding: 10px;">
                                <button class="btn-ghost btn-sm" id="btn-load-more-library" onclick="mediaManager.loadMore()">Carregar Mais</button>
                            </div>
                        </div>

                        <aside class="media-details-sidebar hidden" id="library-sidebar">
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
                                <h4 style="margin: 0; font-size: 1rem;">Detalhes</h4>
                                <button class="btn-icon-action" onclick="mediaManager.closeSidebar()"><i class="ph ph-x"></i></button>
                            </div>

                            <div style="text-align: center; background: var(--bg-card); padding: 10px; border-radius: var(--radius-sm); border: var(--border); margin-bottom: 20px;">
                                <img id="sb-preview-img" src="" style="max-width: 100%; max-height: 150px; object-fit: contain;">
                                <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 8px;" id="sb-file-info">JPG • 2MB</div>
                            </div>

                            <form onsubmit="event.preventDefault(); mediaManager.saveMeta();">
                                <input type="hidden" id="sb-media-id">
                                    
                                <div class="form-group">
                                    <label>Texto Alternativo (Alt)</label>
                                    <input type="text" id="sb-alt-text" placeholder="Descreva a imagem...">
                                    <small style="color: var(--text-muted); font-size: 0.75rem;">Essencial para SEO e Acessibilidade.</small>
                                </div>

                                <div class="form-group">
                                    <label>Legenda</label>
                                    <textarea id="sb-caption" rows="3" placeholder="Legenda visível abaixo da imagem..."></textarea>
                                </div>

                                <div class="media-sidebar-actions">
                                    <button type="submit" class="btn" style="width: 100%;">Salvar Alterações</button>
                                    <button type="button" class="btn-outline danger" style="width: 100%;" 
                                        onclick="mediaManager.deleteMedia(document.getElementById('sb-media-id').value)">
                                        <i class="ph ph-trash"></i> Excluir Imagem
                                    </button>
                                </div>
                            </form>
                        </aside>

                    </div>
                </div>
                
                <div id="dash-users" class="dash-view hidden">
                    <div style="display: flex; gap: 16px; margin-bottom: 24px;">
                        <div class="admin-search-wrapper" style="flex: 1; max-width: none;">
                            <i class="ph ph-magnifying-glass admin-search-icon"></i>
                            <input type="text" class="admin-search" id="users-search-input" placeholder="Buscar usuários por nome ou email..." onkeyup="debounceSearchUsers()">
                        </div>
                    </div>

                    <div class="admin-card" style="padding: 0; overflow: hidden; background: transparent; border: none;">
                        <table class="responsive-table" style="width: 100%; text-align: left;">
                            <thead style="background: var(--bg-input); border-bottom: var(--border);">
                                <tr>
                                    <th style="padding: 12px 16px; font-weight: 600; color: var(--text-muted);">Usuário</th>
                                    <th style="padding: 12px 16px; font-weight: 600; color: var(--text-muted);">Email</th>
                                    <th style="padding: 12px 16px; font-weight: 600; color: var(--text-muted);">Cargo</th>
                                    <th style="padding: 12px 16px; font-weight: 600; color: var(--text-muted); text-align: right;">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="admin-users-list">
                                </tbody>
                        </table>
                    </div>
                </div>

                <div id="dash-my-prompts" class="view-section">
                    <div class="header-actions">
                        <h2>Meus Prompts</h2>
                        <button onclick="openPromptEditor()" class="btn">+ Novo Prompt</button>
                    </div>

                    <div class="table-responsive">
                        <table class="table">
                            <thead>
                                <tr>
                                    <th style="width: 40%;">Título</th>
                                    <th>Categoria</th>
                                    <th>Status</th>
                                    <th style="text-align: right;">Ações</th>
                                </tr>
                            </thead>
                            <tbody id="my-prompts-list">
                                </tbody>
                        </table>
                    </div>
                </div>

                <div id="dash-profile" class="dash-view hidden">
                    <div class="admin-card" style="max-width: 800px; margin: 0 auto;">
                        <h3 style="margin-bottom: 24px;">Editar Perfil</h3>

                        <div class="profile-avatar-upload" style="display: flex; flex-direction: column; align-items: center; margin-bottom: 30px;">
                            <div style="position: relative; width: 100px; height: 100px;">
                                <img id="prof-avatar-preview" src="" 
                                    style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%; border: 2px solid var(--border); background: var(--bg-input);">
                                
                                <label for="avatar-upload-input" 
                                    style="position: absolute; bottom: 0; right: 0; background: var(--primary); color: white; 
                                            width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; 
                                            justify-content: center; cursor: pointer; box-shadow: 0 2px 5px rgba(0,0,0,0.3); transition: transform 0.2s;">
                                    <i class="ph-bold ph-camera"></i>
                                </label>
                                
                                <input type="file" id="avatar-upload-input" accept="image/jpeg,image/png,image/webp" hidden onchange="uploadAvatar(this)">
                            </div>
                            <p style="font-size: 0.8rem; color: var(--text-muted); margin-top: 10px;">Clique na câmera para alterar</p>
                        </div>

                        <form onsubmit="updateProfile(event)">
                            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 20px;">
                                 <div class="form-group">
                                    <label>Nome</label>
                                    <input type="text" id="prof-first-name" placeholder="Nome">
                                </div>
                                <div class="form-group">
                                    <label>Sobrenome</label>
                                    <input type="text" id="prof-last-name" placeholder="Sobrenome">
                                </div>
                            </div>
                            <div class="form-group">
                                <label>Nome de usuário (único)</label>
                                <input type="text" id="prof-username" pattern="[a-zA-Z0-9_]+" title="Apenas letras, números e underline.">
                            </div>
                            <div class="form-group">
                                <label>Data de Nascimento</label>
                                <input type="date" id="prof-birth-date">
                                <small style="color: var(--text-muted);">Usamos apenas para garantir que você tem idade suficiente.</small>
                            </div>
                             <div class="form-group">
                                <label>Bio</label>
                                <textarea id="prof-bio" placeholder="Conte um pouco sobre você..."></textarea>
                            </div>
                            
                            <h4 style="margin: 30px 0 16px;">Redes Sociais</h4>
                             <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px;">
                                 <div class="form-group">
                                    <label><i class="ph ph-x-logo"></i> Twitter/X</label>
                                    <input type="url" id="prof-social-twitter" placeholder="https://twitter.com/seuusuario">
                                </div>
                                 <div class="form-group">
                                    <label><i class="ph ph-linkedin-logo"></i> LinkedIn</label>
                                    <input type="url" id="prof-social-linkedin" placeholder="https://linkedin.com/in/seuusuario">
                                </div>
                                 <div class="form-group">
                                    <label><i class="ph ph-github-logo"></i> GitHub</label>
                                    <input type="url" id="prof-social-github" placeholder="https://github.com/seuusuario">
                                </div>
                                 <div class="form-group">
                                    <label><i class="ph ph-link"></i> Outro Link</label>
                                    <input type="url" id="prof-social-website" placeholder="https://seu-site.com">
                                </div>
                            </div>

                            <button class="btn" onclick="saveProfile()">
                                <i class="ph ph-floppy-disk"></i> Atualizar Perfil
                            </button>
                        </form>
                    </div>
                </div>

            </div> </main>
    </div>

    <div id="auth-modal" class="modal">
        <div class="modal-box fade-in">
             <div style="display: flex; justify-content: flex-end;">
                <button class="btn-icon-action" onclick="closeModal('auth-modal')"><i class="ph ph-x"></i></button>
            </div>
            
            <div class="auth-header">
                <h2 class="auth-title" id="auth-title-text">Acessar o painel</h2>
                <p style="color: var(--text-muted);" id="auth-subtitle-text">Entre ou crie sua conta para continuar.</p>
            </div>

            <div id="view-auth-main">
                <div class="modal-tabs">
                    <button class="tab-btn active" onclick="switchAuthTab('login', this)">Login</button>
                    <button class="tab-btn" onclick="switchAuthTab('register', this)">Cadastro</button>
                </div>
                
                <div class="social-login-buttons">
                    <button class="social-btn" onclick="startSocialLogin('google')">
                        <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" width="20" height="20"> Continuar com Google
                    </button>
                    <button class="social-btn" onclick="startSocialLogin('discord')">
                        <img src="/assets/discord-icon.webp" alt="Discord" class="discord-icon" width="20" height="20"> Continuar com Discord
                    </button>
                </div>

                <div class="divider"><span>ou continue com e-mail</span></div>

                <form id="login-form" onsubmit="handleLogin(event)">
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="email" required placeholder="seu@email.com">
                    </div>
                    <div class="form-group">
                        <label>Senha</label>
                        <div class="password-wrapper">
                            <input type="password" name="password" id="login-pass" required placeholder="••••••••">
                            <button type="button" class="btn-toggle-pass" onclick="togglePassword('login-pass', this)">
                                <i class="ph ph-eye"></i>
                            </button>
                        </div>
                        
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 12px;">
                            <button type="button" class="forgot-link" style="margin: 0; width: auto;" onclick="switchAuthView('forgot')">
                                Esqueci minha senha
                            </button>
                        </div>
                    </div>
                    <button type="submit" class="btn" style="width: 100%;">Entrar</button>
                </form>

                <form id="register-form" class="hidden" onsubmit="handleRegister(event)">
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" name="email" required placeholder="seu@email.com">
                    </div>
                    <div class="form-group">
                        <label>Senha</label>
                        <div class="password-wrapper">
                            <input type="password" name="password" id="reg-pass" required placeholder="Mínimo 6 caracteres" minlength="6" onkeyup="checkPasswordStrength(this.value)">
                            <button type="button" class="btn-toggle-pass" onclick="togglePassword('reg-pass', this)"><i class="ph ph-eye"></i></button>
                        </div>
                        <div class="password-strength-container" id="strength-meter-reg">
                            <div class="password-strength-bar"><div class="password-strength-fill"></div></div>
                            <div class="password-strength-text">Fraca</div>
                        </div>
                    </div>
                    <button type="submit" class="btn" style="width: 100%;">Criar Conta</button>
                </form>
            </div>

            <div id="view-auth-forgot" class="hidden">
                <button type="button" class="back-link" onclick="switchAuthView('main')"><i class="ph ph-arrow-left"></i> Voltar para Login</button>
                <form onsubmit="handleForgotPassword(event)">
                    <div class="form-group">
                        <label>Digite seu e-mail cadastrado</label>
                        <input type="email" name="email" required placeholder="seu@email.com">
                    </div>
                    <button type="submit" class="btn" style="width: 100%;">Enviar Link de Recuperação</button>
                </form>
            </div>

            <div id="view-auth-reset" class="hidden">
                <input type="hidden" id="reset-token-input">
                <form onsubmit="handleResetPassword(event)">
                    <div class="form-group">
                        <label>Nova Senha</label>
                        <div class="password-wrapper">
                            <input type="password" name="password" id="new-pass" required placeholder="Nova senha forte" minlength="6" onkeyup="checkPasswordStrength(this.value, 'reset')">
                            <button type="button" class="btn-toggle-pass" onclick="togglePassword('new-pass', this)"><i class="ph ph-eye"></i></button>
                        </div>
                        <div class="password-strength-container" id="strength-meter-reset">
                            <div class="password-strength-bar"><div class="password-strength-fill"></div></div>
                            <div class="password-strength-text">Fraca</div>
                        </div>
                    </div>
                    <button type="submit" class="btn" style="width: 100%;">Alterar Senha</button>
                </form>
            </div>

        </div>
    </div>

    <div id="prompt-editor-modal" class="modal">
        <div class="modal-box editor-modal fade-in">
             <div class="editor-modal-header">
                <h3 style="margin:0;">Editor de Prompt</h3>
                <div style="display: flex; gap: 10px;">
                     <button class="btn-outline" onclick="closeModal('prompt-editor-modal')">Cancelar</button>
                    <button class="btn" onclick="savePrompt()">Salvar Prompt</button>
                </div>
            </div>
            <div class="editor-modal-content">
                <input type="hidden" id="edit-prompt-id">
                <input type="hidden" id="edit-prompt-status">
                
                <div class="form-group">
                    <label>Título do Prompt</label>
                    <input type="text" id="prompt-title" placeholder="Ex: Gerador de Ideias para Blog">
                </div>
                
                <div class="form-group">
                    <label>Categoria/Tag</label>
                     <select id="prompt-tag">
                        <option value="Geral">Geral</option>
                        <option value="Criativos">Criativos</option>
                        <option value="Negócios">Negócios</option>
                        <option value="Desenvolvimento">Desenvolvimento</option>
                        <option value="Marketing">Marketing</option>
                        <option value="Escrita">Escrita</option>
                        <option value="Produtividade">Produtividade</option>
                    </select>
                </div>

                <div class="form-group">
                    <label>Modelos Compatíveis</label>
                    <div class="checkbox-grid" style="display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px;">
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="GPT-4"> GPT-4 / ChatGPT</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Claude 3"> Claude 3</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Gemini Pro"> Gemini Pro</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Midjourney"> Midjourney</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="DALL-E 3"> DALL-E 3</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Llama 3"> Llama 3</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Stable Diffusion"> Stable Diffusion</label>
                        <label class="custom-check-label"><input type="checkbox" class="model-check custom-check-input" value="Copilot"> Microsoft Copilot</label>
                    </div>
                </div>

                <div class="form-group">
                    <label>Descrição / Instruções (Opcional)</label>
                    <textarea id="prompt-description-input" style="min-height:80px; font-size:0.9rem;" placeholder="Explique como usar este prompt..."></textarea>
                </div>

                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <label style="margin:0;">Instruções de Uso</label>
                    <?php 
                        // Certifique-se de que a variável $is_admin foi definida no início do arquivo
                        if (isset($is_admin) && $is_admin): 
                    ?>
                    <button type="button" id="btn-ai-generate" class="btn-ghost btn-sm" onclick="generateAIData()" style="color:var(--primary); font-size:0.8rem; padding:4px 8px; height:auto;">
                        <i class="ph-fill ph-sparkle"></i> Preencher com IA
                    </button>
                    <?php 
                        endif; 
                    ?>
                </div>

                <div class="form-group" style="flex: 1; display: flex; flex-direction: column;">
                    <label>Conteúdo do Prompt (O Comando)</label>
                    <textarea id="prompt-content" style="flex: 1; font-family: 'Courier Prime', monospace; min-height:150px;" placeholder="Digite o prompt aqui... Use variáveis como [Variável] para facilitar o uso."></textarea>
                </div>

                <div class="form-group">
                    <label>Exemplo de Saída (Opcional)</label>
                    <textarea id="prompt-example" style="min-height:80px; font-size:0.9rem;" placeholder="Cole um exemplo do que a IA gerou ou uma URL de imagem..."></textarea>
                </div>
            </div>
        </div>
    </div>
    
    <div id="blog-editor-modal" class="modal full-screen">
    
        <div class="full-screen-header" style="flex-shrink: 0; width: 100%; padding: 15px 30px; border-bottom: 1px solid var(--border); background: var(--bg-card); display: flex; justify-content: space-between; align-items: center;">
            <div class="editor-window-title" style="display: flex; align-items: center; gap: 10px;">
                <i class="ph-fill ph-article-medium" style="font-size: 1.2rem; color: var(--primary);"></i>
                <span id="header-editor-title" style="font-weight: 600;">Novo Artigo</span>
                <span id="saving-indicator" style="display: none; font-size: 0.85rem; color: var(--text-muted);">
                    <i class="ph ph-spinner ph-spin"></i> Salvando...
                </span>
            </div>
            
            <div class="editor-actions" style="display: flex; gap: 12px; align-items: center;">
                <button class="btn" id="btn-save-blog" onclick="saveBlogPost()">
                    <i class="ph ph-floppy-disk"></i> <span class="mobile-hide">Salvar</span>
                </button>
                
                <div class="vertical-sep" style="width: 1px; height: 24px; background: var(--border);"></div>

                <button class="btn-close-editor" onclick="closeModal('blog-editor-modal')" title="Fechar (Esc)" style="background: transparent; border: none; cursor: pointer; font-size: 1.2rem; color: var(--text-muted);">
                    <i class="ph ph-x"></i>
                </button>
            </div>
        </div>

        <div class="editor-window" style="flex: 1; overflow-y: auto; width: 100%; padding: 40px 20px;">
            <div class="editor-modal-content" style="max-width: 900px; margin: 0 auto; padding: 0;">
                <div class="writer-container">
                    
                    <input type="hidden" id="edit-post-id">
                    <input type="hidden" id="post-cover-image">

                    <div class="blog-cover-area" id="blog-cover-preview" style="background-image: url(''); height: 250px; background-color: var(--bg-input); border-radius: 12px; margin-bottom: 30px; position: relative; background-size: cover; background-position: center;">
                        <div class="blog-cover-overlay" style="position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;">
                            <button class="btn-outline" onclick="openMediaLibrary('cover_image')" style="background: var(--bg-card); border: none; box-shadow: 0 4px 12px rgba(0,0,0,0.2);">
                                <i class="ph ph-image"></i> Definir Capa
                            </button>
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <input type="text" id="post-title" placeholder="Título do Artigo" 
                            style="width: 100%; font-size: 2.5rem; font-weight: 800; border: none; padding: 10px 0; background: transparent; line-height: 1.2; font-family: sans-serif; color: var(--text-main); outline: none;">
                    </div>
                    
                    <div class="form-group" style="margin-bottom: 30px;">
                        <input type="text" id="post-subtitle" placeholder="Subtítulo ou resumo (opcional)..." 
                            style="width: 100%; font-size: 1.2rem; color: var(--text-muted); border: none; padding: 0; background: transparent; outline: none;">
                    </div>
                    
                    <div class="meta-control-bar" style="display: flex; gap: 20px; margin-bottom: 30px; flex-wrap: wrap; padding: 15px; background: var(--bg-input); border-radius: 8px;">
                        <div class="meta-field">
                            <label style="display: block; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 4px;"><i class="ph ph-tag"></i> Categoria</label>
                            <select id="post-category" class="meta-select-clean" style="background: transparent; border: none; color: var(--text-main); font-weight: 500;">
                                <option value="Notícias">Notícias</option>
                                <option value="Tutoriais">Tutoriais</option>
                                <option value="Dicas">Dicas</option>
                            </select>
                        </div>

                        <div class="meta-field">
                            <label style="display: block; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 4px;"><i class="ph ph-toggle-left"></i> Status</label>
                            <select id="post-status" class="meta-select-clean" style="background: transparent; border: none; color: var(--text-main); font-weight: 500;">
                                <option value="draft">Rascunho (Privado)</option>
                                <option value="published">Publicado (Visível)</option>
                            </select>
                        </div>

                        <div class="meta-field">
                            <label style="display: block; font-size: 0.8rem; color: var(--text-muted); margin-bottom: 4px;"><i class="ph ph-calendar-plus"></i> Agendamento</label>
                            <input type="datetime-local" id="post-scheduled-at" class="meta-date-input" style="background: transparent; border: 1px solid var(--border); border-radius: 4px; color: var(--text-main); padding: 2px 6px;">
                        </div>
                    </div>

                    <div class="wysiwyg-toolbar" style="position: sticky; top: 0; z-index: 50; background: var(--bg-body); padding: 10px 0; border-bottom: 1px solid var(--border); display: flex; gap: 8px; flex-wrap: wrap;">
                        <button class="wysiwyg-btn" onclick="execCmd('bold')" title="Negrito"><i class="ph ph-text-bolder"></i></button>
                        <button class="wysiwyg-btn" onclick="execCmd('italic')" title="Itálico"><i class="ph ph-text-italic"></i></button>
                        <span style="border-right: 1px solid var(--border); margin: 0 4px;"></span>
                        <button class="wysiwyg-btn" onclick="execCmd('formatBlock', '<h2>')" title="Título H2">H2</button>
                        <button class="wysiwyg-btn" onclick="execCmd('formatBlock', '<p>')" title="Parágrafo">P</button>
                        <button class="wysiwyg-btn" onclick="execCmd('formatBlock', '<blockquote>')" title="Citação"><i class="ph ph-quotes"></i></button>
                        <button class="wysiwyg-btn" onclick="execCmd('formatBlock', '<pre>')" title="Código"><i class="ph ph-code"></i></button>
                        <span style="border-right: 1px solid var(--border); margin: 0 4px;"></span>
                        <button class="wysiwyg-btn" onclick="execCmd('insertUnorderedList')" title="Lista Pontos"><i class="ph ph-list-bullets"></i></button>
                        <button class="wysiwyg-btn" onclick="execCmd('insertOrderedList')" title="Lista Números"><i class="ph ph-list-numbers"></i></button>
                        <button class="wysiwyg-btn" onclick="const url=prompt('URL:'); if(url) execCmd('createLink', url)" title="Link"><i class="ph ph-link"></i></button>
                        <button class="wysiwyg-btn" onclick="openMediaLibrary('editor')" title="Imagem"><i class="ph ph-image"></i></button>
                        <button class="wysiwyg-btn" onclick="execCmd('unlink')" title="Remover Link"><i class="ph ph-link-break"></i></button>
                    </div>
                    
                    <div id="wysiwyg-editor" class="wysiwyg-content" contenteditable="true" style="min-height: 500px; margin-top: 20px; outline: none; line-height: 1.6; font-size: 1.1rem;"></div>
                    
                </div>
            </div>
        </div>
    </div>                    
    <div id="media-selector-modal" class="modal media-layer">
        <div class="modal-box fade-in" style="max-width: 1000px; height: 90vh; padding: 0; display: flex; flex-direction: column; overflow: hidden;">
            
            <div class="editor-modal-header" style="padding: 16px 24px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center; flex-shrink: 0;">
                <h3 style="margin: 0;">Selecionar Imagem</h3>
                <button class="btn-icon-action" onclick="mediaManager.closeSelectorModal()">
                    <i class="ph ph-x"></i>
                </button>
            </div>

            <div class="media-layout-wrapper" style="height: 100%;">
                
                <div class="media-main-area" style="padding: 20px;">
                    <div class="upload-zone" id="modal-upload-zone">
                        <i class="ph ph-cloud-arrow-up" style="font-size: 2rem; color: var(--primary);"></i>
                        <p style="margin-top: 10px;">Arraste arquivos ou clique para upload</p>
                        <input type="file" id="modal-file-input" hidden accept="image/*" multiple>
                    </div>

                    <div id="modal-media-grid" class="media-grid custom-scroll" style="flex: 1; overflow-y: auto;">
                        </div>
                    
                    <div style="text-align: center; padding: 10px;">
                        <button class="btn-ghost btn-sm" id="btn-modal-load-more" onclick="mediaManager.loadMore()">Carregar Mais</button>
                    </div>
                </div>

                <aside class="media-details-sidebar hidden" id="modal-media-sidebar" style="border-left: 1px solid var(--border-color); background: var(--bg-card);">
                    <div style="text-align: center; background: var(--bg-body); padding: 10px; border-radius: var(--radius-sm); border: var(--border); margin-bottom: 20px;">
                        <img id="modal-sb-preview" src="" style="max-width: 100%; max-height: 150px; object-fit: contain;">
                        <div style="font-size: 0.75rem; color: var(--text-muted); margin-top: 8px;" id="modal-sb-info">...</div>
                    </div>

                    <div class="form-group">
                        <label>Texto Alternativo</label>
                        <input type="text" id="modal-sb-alt" placeholder="Alt text...">
                    </div>

                    <div class="media-sidebar-actions">
                        <button id="btn-modal-insert" class="btn" style="width: 100%;">Inserir Imagem</button>
                    </div>
                </aside>
            </div>
        </div>
    </div>

    <div id="onboarding-modal" class="modal-overlay">
        <div class="modal-content">
            <div style="text-align: center; margin-bottom: 20px;">
                <div style="background: var(--primary); width: 50px; height: 50px; border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 15px;">
                    <i class="ph-fill ph-user" style="font-size: 24px; color: white;"></i>
                </div>
                <h1>Boas-vindas, usuário!</h1>
                <p style="color: var(--text-muted);">Vamos finalizar seu perfil para você aproveitar ao máximo.</p>
            </div>

            <form onsubmit="submitOnboarding(event)">
                <div style="display: grid; gap: 15px;">
                    
                    <div class="form-group">
                        <label>Como podemos te chamar?</label>
                        <div style="display: flex; gap: 10px;">
                            <input type="text" id="ob-first-name" class="input" placeholder="Nome" required>
                            <input type="text" id="ob-last-name" class="input" placeholder="Sobrenome" required>
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Escolha um Username único</label>
                        <input type="text" id="ob-username" class="input" placeholder="@usuario" required>
                    </div>

                    <div class="form-group">
                        <label>Data de Nascimento</label>
                        <input type="date" id="ob-birth-date" class="input" required>
                    </div>

                    <button type="submit" class="btn btn-primary" style="width: 100%; margin-top: 10px;">
                        Concluir Cadastro
                    </button>
                </div>
            </form>
        </div>
    </div>

    <script>
        (function() {
            // 1. SINCRONIZAÇÃO DE TEMA E COR DA BARRA
            function syncThemeColor() {
                const html = document.documentElement;
                const currentTheme = html.getAttribute('data-theme');
                
                // Cores EXATAS do seu CSS
                const color = currentTheme === 'light' ? '#fafafa' : '#09090b';
                
                // Atualiza ou Cria a Meta Tag
                let meta = document.querySelector('meta[name="theme-color"]');
                if (!meta) {
                    meta = document.createElement('meta');
                    meta.name = "theme-color";
                    document.head.appendChild(meta);
                }
                meta.setAttribute('content', color);
            }

            // Executa imediatamente e vigia mudanças
            syncThemeColor();
            new MutationObserver(syncThemeColor).observe(document.documentElement, {
                attributes: true, attributeFilter: ['data-theme']
            });

            // 2. CONTROLE DO PRELOADER (Destravamento suave)
            window.addEventListener('load', () => {
                const preloader = document.getElementById('preloader');
                if (preloader) {
                    // Garante que o scroll volta
                    document.body.style.overflow = 'auto';
                    
                    // Inicia o fade-out
                    preloader.style.opacity = '0';
                    
                    // Remove do DOM após a animação
                    setTimeout(() => {
                        preloader.style.visibility = 'hidden';
                        preloader.style.display = 'none';
                    }, 500);
                }
            });
        })();
    </script>
</body>
</body>
</html>