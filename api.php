<?php
// api.php - API Blindada e Segura v2.0

// 1. Configurações de Erro (Desative display_errors em Produção!)
ini_set('display_errors', 0); // Alterado para 0 para não vazar caminhos em erro
ini_set('display_startup_errors', 0);
error_reporting(E_ALL);

// --- ZONA DE BLINDAGEM (SECURITY SHIELD) ---

// A. Defina seus domínios permitidos (Sem barra no final)
$allowed_origins = [
    'https://prontai.com',
    'https://www.prontai.com',
    'http://localhost:8000', // Para seus testes locais
    'http://localhost'
];

// B. Verifica a Origem (CORS Rígido)
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, $allowed_origins)) {
    header("Access-Control-Allow-Origin: $origin");
} else {
    // Se não tiver Origin (acesso direto) ou não for permitido, não envia o header de permissão.
    // Opcional: header("Access-Control-Allow-Origin: https://prontai.com"); // Fallback seguro
}

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-CSRF-Token');
header('Access-Control-Allow-Credentials: true'); // Permite Cookies de Sessão

// C. Tratamento de Preflight (OPTIONS)
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { 
    if(ob_get_length()) ob_clean(); 
    http_response_code(200); 
    exit; 
}

// D. BLOQUEIO DE ACESSO DIRETO (A Blindagem Real)
// Browsers modernos enviam 'Sec-Fetch-Dest'.
// 'document' = o usuário digitou a URL na barra ou clicou num link (PageSpeed faz isso).
// 'empty' ou 'cors' = requisição feita via fetch/ajax (O que queremos).

$dest = $_SERVER['HTTP_SEC_FETCH_DEST'] ?? '';
$action = $_GET['action'] ?? '';

// Regra: Se for uma navegação direta (document) E não for o callback do Google, BLOQUEIA.
if ($dest === 'document' && $action !== 'oauth_callback') {
    http_response_code(403);
    die(json_encode(['error' => 'Acesso direto não permitido. Utilize a interface oficial.']));
}

// --- FIM DA ZONA DE BLINDAGEM ---

try {
    // 3. Configuração e Conexão
    require_once 'config.php';
    
    // Inicia Sessão
    if (session_status() == PHP_SESSION_NONE) {
        // Configurações seguras de sessão
        ini_set('session.cookie_httponly', 1);
        ini_set('session.use_only_cookies', 1);
        if (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on') {
            ini_set('session.cookie_secure', 1);
        }
        session_start();
    }

    // Token CSRF
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }

    $conn = getDBConnection();
    if (!$conn) {
        throw new Exception("Erro de conexão com banco de dados.");
    }

    // 4. Roteamento
    $action = $_GET['action'] ?? '';
    $controller = null;

    switch ($action) {
        // --- AUTENTICAÇÃO ---
        case 'login':
        case 'register':
        case 'check_session':
        case 'logout':
        case 'get_profile':
        case 'update_profile':
        case 'upload_avatar':
        case 'get_csrf':
        case 'get_oauth_url':
        case 'oauth_callback':
        case 'complete_onboarding':
            require_once 'controllers/AuthController.php';
            $controller = new AuthController($conn);
            break;

        // --- PROMPTS ---
        case 'prompts':
        case 'get_prompt':
        case 'save_prompt':
        case 'delete_prompt':
        case 'prompt_status':
        case 'tags':
        case 'get_tags':
        case 'increment_usage':
        case 'generate_ai_desc':
        case 'get_comments': 
        case 'add_comment':
        case 'vote_prompt':
        case 'user_stats':
            require_once 'controllers/PromptController.php';
            $controller = new PromptController($conn);
            if ($action === 'vote_prompt') {
                $controller->vote();
                exit; // Encerra o script após votar
            }
            break;

        // --- BLOG ---
        case 'posts':
        case 'save_post':
        case 'delete_post':
        case 'get_post_comments':
        case 'add_post_comment':
            require_once 'controllers/BlogController.php';
            $controller = new BlogController($conn);
            break;

        // --- MÍDIA ---
        case 'get_media':
        case 'upload_media':
        case 'delete_media':
        case 'update_media_meta':
            require_once 'controllers/MediaController.php';
            $controller = new MediaController($conn);
            break;

        // --- COLEÇÕES ---
        case 'toggle_save':
        case 'get_saved_ids':
        case 'my_collections':
        case 'collection_items':
        case 'create_collection':
        case 'rename_collection':
        case 'delete_collection':
        case 'set_visibility':
        case 'get_public_collection':
        case 'toggle_collection_item': // <--- ADICIONE ESTA LINHA AQUI
            require_once 'controllers/CollectionController.php';
            $controller = new CollectionController($conn);
            break;

        // --- ADMIN & DASHBOARD ---
        case 'stats':
        case 'dashboard':
        case 'admin_list_users':
        case 'admin_update_role':
        case 'trigger_newsletter':
            require_once 'controllers/AdminController.php';
            $controller = new AdminController($conn); // Correção: use $controller
            
            // Se for dashboard ou stats, chama a função específica e encerra
            if ($action === 'stats' || $action === 'dashboard') {
                $controller->getStats();
                exit; 
            }
            
            // Se for admin_list_users ou outros, ele vai seguir
            // e cair no $controller->handle($action) lá no final do arquivo.
            break;
        
        // --- NOTIFICAÇÕES ---
        case 'get_notifications':
        case 'mark_read':
        case 'mark_all_read':
        case 'update_preferences':
            require_once 'controllers/NotificationController.php';
            $controller = new NotificationController($conn);
            break;

        // --- UTILITÁRIOS ---
        case 'shorten_url':
            require_once 'controllers/ShortenerController.php';
            $controller = new ShortenerController($conn);
            break;

        // --- PAGAMENTO VIA ABACATEPAY ---
        case 'create_donation':
        case 'webhook_abacate':
            require_once 'controllers/PaymentController.php';
            $controller = new PaymentController($conn);
            break;
        // ---------------------------------------------

        default:
            http_response_code(400);
            echo json_encode(['error' => "Ação desconhecida: $action"]);
            exit;
    }

    // 5. Executa a ação
    if ($controller) {
        $controller->handle($action);
    }

} catch (Throwable $e) {
    if (ob_get_length()) ob_clean();
    http_response_code(500);
    // Em produção, não mostre $e->getMessage() para o usuário, logue no servidor.
    // Mas para debug agora, vamos mostrar:
    echo json_encode(['error' => 'Erro Interno: ' . $e->getMessage()]);
}
?>