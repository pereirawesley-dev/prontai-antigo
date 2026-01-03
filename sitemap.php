<?php
// sitemap.php - Mapa do Site Otimizado v2.0

require_once 'config.php';

// Garante que o navegador/robô entenda que é XML
header("Content-Type: application/xml; charset=utf-8");

// Função auxiliar para escapar URLs (Segurança XML crítica)
function escXml($string) {
    return htmlspecialchars($string, ENT_XML1, 'UTF-8');
}

// Cabeçalho do XML
echo '<?xml version="1.0" encoding="UTF-8"?>';
echo '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">';

try {
    $conn = getDBConnection();

    if ($conn) {
        // ==========================================
        // 1. PÁGINAS ESTÁTICAS E INSTITUCIONAIS
        // ==========================================
        $staticPages = [
            '' => 1.0,            // Home
            'blog' => 0.9,        // Blog Home
            'faq' => 0.6,         // FAQ
            'termos' => 0.3,      // Legal
            'privacidade' => 0.3, // Legal
            'diretrizes' => 0.3   // Legal
        ];

        foreach ($staticPages as $path => $priority) {
            echo '<url>';
            // ltrim garante que não duplique barras se BASE_URL já tiver
            $fullUrl = BASE_URL . ltrim($path, '/');
            echo '<loc>' . escXml($fullUrl) . '</loc>';
            echo '<changefreq>monthly</changefreq>';
            echo '<priority>' . $priority . '</priority>';
            echo '</url>';
        }

        // ==========================================
        // 2. ARTIGOS DO BLOG (Slugs)
        // ==========================================
        $stmtBlog = $conn->query("SELECT slug, updated_at, created_at FROM posts WHERE status = 'published' ORDER BY created_at DESC");
        while($row = $stmtBlog->fetch(PDO::FETCH_ASSOC)) {
            $dateRaw = $row['updated_at'] ?: ($row['created_at'] ?: date('Y-m-d'));
            $lastMod = date('Y-m-d', strtotime($dateRaw));
            
            echo '<url>';
            echo '<loc>' . escXml(BASE_URL . 'blog/artigo/' . $row['slug']) . '</loc>';
            echo '<lastmod>' . $lastMod . '</lastmod>';
            echo '<changefreq>weekly</changefreq>';
            echo '<priority>0.8</priority>';
            echo '</url>';
        }

        // ==========================================
        // 3. PROMPTS (IDs)
        // ==========================================
        // Nota: Mantive seu filtro 'is_admin = 1'. 
        // Se quiser indexar prompts da comunidade, remova essa parte do WHERE.
        $stmtPrompt = $conn->query("SELECT id, updated_at, created_at FROM prompts WHERE status = 'approved' AND is_admin = 1 ORDER BY created_at DESC");
        while($row = $stmtPrompt->fetch(PDO::FETCH_ASSOC)) {
            $dateRaw = $row['updated_at'] ?: ($row['created_at'] ?: date('Y-m-d'));
            $lastMod = date('Y-m-d', strtotime($dateRaw));

            echo '<url>';
            echo '<loc>' . escXml(BASE_URL . 'prompt/' . $row['id']) . '</loc>';
            echo '<lastmod>' . $lastMod . '</lastmod>';
            echo '<changefreq>monthly</changefreq>';
            echo '<priority>0.7</priority>';
            echo '</url>';
        }

        // ==========================================
        // 4. COLEÇÕES PÚBLICAS (Novo)
        // ==========================================
        // Indexa apenas coleções marcadas como públicas
        $stmtCol = $conn->query("SELECT id, updated_at, created_at FROM collections WHERE is_public = 1 ORDER BY created_at DESC");
        while($row = $stmtCol->fetch(PDO::FETCH_ASSOC)) {
            $dateRaw = $row['updated_at'] ?: ($row['created_at'] ?: date('Y-m-d'));
            $lastMod = date('Y-m-d', strtotime($dateRaw));

            echo '<url>';
            echo '<loc>' . escXml(BASE_URL . 'colecao/' . $row['id']) . '</loc>';
            echo '<lastmod>' . $lastMod . '</lastmod>';
            echo '<changefreq>weekly</changefreq>';
            echo '<priority>0.6</priority>';
            echo '</url>';
        }
    }

} catch (Throwable $e) {
    // Em produção, logs de erro silenciosos são melhores que quebrar o XML
    error_log("Erro Sitemap: " . $e->getMessage());
}

echo '</urlset>';
exit;
?>