<?php
require_once __DIR__ . '/BaseController.php';
// Tenta carregar o EmailService se o arquivo existir, para não quebrar se faltar
if (file_exists(__DIR__ . '/../services/EmailService.php')) {
    require_once __DIR__ . '/../services/EmailService.php';
}

class AdminController extends BaseController {

    public function handle($action) {
        // Proteção: Ações administrativas exigem admin, exceto 'stats' que tem verificação interna
        if (strpos($action, 'admin_') === 0 || $action === 'trigger_newsletter') {
            if (!$this->isAdmin()) {
                $this->sendJson(['error' => 'Acesso negado'], 403);
            }
        }

        switch ($action) {
            case 'stats':               $this->getStats(); break;
            case 'admin_list_users':    $this->listUsers(); break;
            case 'admin_update_role':   $this->updateRole(); break;
            case 'dashboard':           $this->userDashboard(); break;
            case 'trigger_newsletter':  $this->triggerNewsletter(); break;
            case 'prompts':             $this->listPrompts(); break;
            default:
                $this->sendJson(['error' => 'Ação desconhecida no AdminController'], 400);
        }
    }

    // --- 1. DASHBOARD DO USUÁRIO (RICA E SEGURA) ---
    private function userDashboard() {
        if (!$this->isLoggedIn()) {
            $this->sendJson(['error' => 'Login necessário'], 401);
            return;
        }
        
        $uid = $this->getUserId();
        
        // 1. Busca Dados do Usuário
        $stmtUser = $this->conn->prepare("SELECT id, username, first_name, email, avatar, role FROM users WHERE id = ?");
        $stmtUser->execute([$uid]);
        $user = $stmtUser->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
             $this->sendJson(['error' => 'Usuário não encontrado'], 404);
             return;
        }
        
        // 2. Estatísticas (Usando 'creator_id' e 'score' conforme sua tabela)
        $sqlStats = "SELECT 
                    COUNT(*) as total,
                    COALESCE(SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END), 0) as approved,
                    COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) as pending,
                    COALESCE(SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END), 0) as rejected,
                    COALESCE(SUM(usage_count), 0) as total_usage,
                    COALESCE(SUM(score), 0) as total_score
                 FROM prompts 
                 WHERE creator_id = ?";
        
        $stmtStats = $this->conn->prepare($sqlStats);
        $stmtStats->execute([$uid]);
        $stats = $stmtStats->fetch(PDO::FETCH_ASSOC);

        // 3. Prompts Recentes (Usando 'creator_id' e 'score')
        $stmtRecent = $this->conn->prepare("
            SELECT id, title, status, created_at, usage_count, score 
            FROM prompts 
            WHERE creator_id = ? 
            ORDER BY created_at DESC 
            LIMIT 5
        ");
        $stmtRecent->execute([$uid]);
        $recent = $stmtRecent->fetchAll(PDO::FETCH_ASSOC);
        
        $this->sendJson([
            'user' => $user,
            'stats' => $stats,
            'recent_prompts' => $recent
        ]);
    }

    // --- 2. LISTAGEM DE PROMPTS (Meus Prompts & Admin Geral) ---
    private function listPrompts() {
        if (!$this->isLoggedIn()) {
            $this->sendJson(['error' => 'Login necessário'], 401);
            return;
        }

        $userId = $this->getUserId();
        $isAdmin = $this->isAdmin();
        
        // Filtros recebidos do JS
        $search = $this->input['search'] ?? '';
        $tag = $this->input['tag'] ?? '';
        $status = $this->input['status'] ?? 'all';
        $limit = isset($this->input['limit']) ? (int)$this->input['limit'] : 20;
        $offset = isset($this->input['offset']) ? (int)$this->input['offset'] : 0;

        // Construção da Query
        // Se for Admin acessando a rota geral, vê tudo. Se for usuário, vê só os dele.
        // Dica: O JS do admin manda muitos filtros (status, tag). O do usuário manda só search.
        // Podemos usar isso ou apenas checar a permissão.
        
        $where = [];
        $params = [];

        // Lógica de Segurança: Se NÃO for admin, força filtro pelo próprio ID
        // OU se quisermos garantir que 'Meus Prompts' sempre mostre apenas os do usuário, 
        // podemos adicionar um parametro &scope=me no JS futuramente, mas por enquanto:
        if (!$isAdmin) {
            $where[] = "creator_id = ?";
            $params[] = $userId;
        }

        // Filtro de Texto
        if (!empty($search)) {
            $where[] = "(title LIKE ? OR content LIKE ?)";
            $params[] = "%$search%";
            $params[] = "%$search%";
        }

        // Filtro de Tag
        if (!empty($tag)) {
            $where[] = "tag = ?";
            $params[] = $tag;
        }

        // Filtro de Status (Apenas Admin costuma usar, mas validamos)
        if ($status !== 'all') {
            $where[] = "status = ?";
            $params[] = $status;
        }

        // Monta SQL
        $sql = "SELECT id, title, content, status, tag, created_at, usage_count, score 
                FROM prompts";
        
        if (!empty($where)) {
            $sql .= " WHERE " . implode(' AND ', $where);
        }

        $sql .= " ORDER BY created_at DESC LIMIT $limit OFFSET $offset";

        // Executa
        $stmt = $this->conn->prepare($sql);
        $stmt->execute($params);
        $prompts = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Retorna no formato que o JS espera { data: [] }
        $this->sendJson(['data' => $prompts]);
    }

    // --- 2. ESTATÍSTICAS ADMIN (COM FILTROS DE DATA) ---
    public function getStats() {
        if (!$this->isAdmin()) {
            $this->sendJson(['error' => 'Acesso negado'], 403);
        }

        // MUDANÇA 2: Captura do $_GET (pois o JS manda via URL) além do $this->input
        $startDateInput = $_GET['start_date'] ?? ($this->input['start_date'] ?? null);
        $endDateInput   = $_GET['end_date'] ?? ($this->input['end_date'] ?? null);

        // Define padrão 30 dias se não vier nada
        $start = $startDateInput ?: date('Y-m-d', strtotime('-30 days'));
        $end   = $endDateInput ?: date('Y-m-d');
        
        // Formata para SQL (início do dia até final do dia)
        $startQuery = $start . ' 00:00:00';
        $endQuery   = $end . ' 23:59:59';

        try {
            // 2. CARDS (Totais Gerais - Independentes da data)
            $totalPrompts = $this->conn->query("SELECT COUNT(*) FROM prompts WHERE status != 'rejected'")->fetchColumn();
            $totalUsers   = $this->conn->query("SELECT COUNT(*) FROM users")->fetchColumn();
            // Verifica null no sum para evitar erro
            $totalUsage   = $this->conn->query("SELECT SUM(usage_count) FROM prompts")->fetchColumn() ?: 0;
            $pending      = $this->conn->query("SELECT COUNT(*) FROM prompts WHERE status = 'pending'")->fetchColumn();

            // 3. GRÁFICOS (Filtrados por Data)
            
            // A. Usuários por dia
            $sqlUsers = "SELECT DATE(created_at) as date, COUNT(*) as count 
                         FROM users 
                         WHERE created_at BETWEEN ? AND ? 
                         GROUP BY DATE(created_at) ORDER BY date ASC";
            $stmtUsers = $this->conn->prepare($sqlUsers);
            $stmtUsers->execute([$startQuery, $endQuery]);
            $usersGraph = $stmtUsers->fetchAll(PDO::FETCH_KEY_PAIR);

            // B. Prompts por dia
            $sqlPrompts = "SELECT DATE(created_at) as date, COUNT(*) as count 
                           FROM prompts 
                           WHERE created_at BETWEEN ? AND ? 
                           GROUP BY DATE(created_at) ORDER BY date ASC";
            $stmtPrompts = $this->conn->prepare($sqlPrompts);
            $stmtPrompts->execute([$startQuery, $endQuery]);
            $promptsGraph = $stmtPrompts->fetchAll(PDO::FETCH_KEY_PAIR);

            // 4. Preenche dias vazios (Loop do Período)
            $period = new DatePeriod(
                new DateTime($start),
                new DateInterval('P1D'),
                (new DateTime($end))->modify('+1 day')
            );

            $labels = []; 
            $dataUsers = []; 
            $dataPrompts = [];

            foreach ($period as $dt) {
                $currDate = $dt->format("Y-m-d");
                $labels[] = $dt->format("d/m"); // Formato visual (25/12)
                $dataUsers[] = $usersGraph[$currDate] ?? 0;
                $dataPrompts[] = $promptsGraph[$currDate] ?? 0;
            }

            // 5. Usuários Recentes (Últimos 5)
            $recentUsers = $this->conn->query("SELECT id, username, email, avatar, created_at, role FROM users ORDER BY created_at DESC LIMIT 5")->fetchAll(PDO::FETCH_ASSOC);

            // 6. Atividade Recente (Últimos Prompts)
            // Nota: Adicionei user_id no select caso author seja nulo para garantir
            $recentPrompts = $this->conn->query("SELECT id, title, status, created_at, usage_count, author FROM prompts ORDER BY created_at DESC LIMIT 5")->fetchAll(PDO::FETCH_ASSOC);

            $this->sendJson([
                'success' => true, // Importante para o JS verificar
                'cards' => [
                    'total_prompts' => $totalPrompts,
                    'total_users' => $totalUsers,
                    'total_usage' => $totalUsage,
                    'pending_count' => $pending
                ],
                'charts' => [
                    'labels' => $labels, // Labels compartilhadas
                    'users' => [
                         'labels' => $labels, 
                         'data' => $dataUsers
                    ],
                    'prompts' => [
                         'labels' => $labels, 
                         'data' => $dataPrompts
                    ]
                ],
                'range' => [
                    'start' => $start,
                    'end' => $end
                ],
                'recent_users' => $recentUsers,
                'recent_prompts' => $recentPrompts
            ]);

        } catch (Exception $e) {
            // Loga o erro real no servidor e retorna JSON amigável
            error_log("Erro Dashboard: " . $e->getMessage());
            $this->sendJson(['error' => 'Erro interno ao processar estatísticas'], 500);
        }
    }

    // --- 3. GERENCIAR USUÁRIOS ---
    private function listUsers() {
        if (!$this->isAdmin()) return;

        $search = $this->input['search'] ?? '';
        $sql = "SELECT id, first_name, last_name, username, email, role, created_at, avatar FROM users";
        
        if (!empty($search)) {
            $sql .= " WHERE username LIKE ? OR email LIKE ? OR first_name LIKE ?";
            $stmt = $this->conn->prepare($sql . " ORDER BY created_at DESC LIMIT 50");
            $stmt->execute(["%$search%", "%$search%", "%$search%"]);
        } else {
            $stmt = $this->conn->query($sql . " ORDER BY created_at DESC LIMIT 50");
        }
        
        $this->sendJson($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    private function updateRole() {
        if (!$this->isAdmin()) return;
        
        $targetId = $this->input['user_id'];
        $newRole = $this->input['role'];
        
        if ($targetId == $this->getUserId()) {
            $this->sendJson(['error' => 'Você não pode alterar seu próprio cargo.'], 400);
        }

        $this->conn->prepare("UPDATE users SET role=? WHERE id=?")->execute([$newRole, $targetId]);

        // Notifica o usuário
        require_once __DIR__ . '/NotificationController.php';
        NotificationController::create(
            $this->conn,
            $targetId,
            "Permissões Atualizadas 🛡️",
            "Seu nível de acesso foi alterado para: " . strtoupper($newRole),
            "warning"
        );

        $this->sendJson(['success' => true]);
    }

    // --- 4. NEWSLETTER (Mailer Real) ---
    public function triggerNewsletter() {
        if (!$this->isAdmin()) return;

        // Verifica se a classe existe antes de tentar instanciar
        if (!class_exists('EmailService')) {
             $this->sendJson(['error' => 'Serviço de Email não configurado (EmailService não encontrado).'], 500);
        }

        // Busca Top 5 Prompts
        $sql = "SELECT id, title, description, usage_count, author 
                FROM prompts 
                WHERE status = 'approved' 
                ORDER BY usage_count DESC 
                LIMIT 5";
        $prompts = $this->conn->query($sql)->fetchAll(PDO::FETCH_ASSOC);

        if (empty($prompts)) {
            $this->sendJson(['error' => 'Sem prompts para enviar.'], 404);
        }

        // Monta HTML
        $html = "<div style='font-family:sans-serif;max-width:600px;margin:0 auto;'>
            <div style='background:#09090b;color:#fff;padding:20px;text-align:center;border-radius:8px 8px 0 0;'>
                <h1>Pront<span style='color:#3b82f6;'>ai</span> Weekly 🚀</h1>
            </div>
            <div style='padding:20px;border:1px solid #eee;border-top:none;'>
                <p>Confira os destaques da semana:</p>";
        
        foreach ($prompts as $p) {
            // Ajuste a URL conforme seu ambiente
            $link = BASE_URL . "prompt/" . $p['id'];
            $html .= "<div style='margin-bottom:15px;border-bottom:1px solid #eee;padding-bottom:10px;'>
                <h3 style='margin:0 0 5px 0;'><a href='$link' style='color:#3b82f6;text-decoration:none;'>{$p['title']}</a></h3>
                <p style='margin:0 0 5px 0;color:#555;'>{$p['description']}</p>
                <small style='color:#888;'>🔥 {$p['usage_count']} usos</small>
            </div>";
        }
        
        $html .= "<p style='font-size:12px;color:#999;text-align:center;margin-top:20px;'>Enviado via Prontai Dashboard</p></div></div>";

        // Busca Destinatários
        $recipients = $this->conn->query("SELECT email FROM users WHERE notify_marketing = 1")->fetchAll(PDO::FETCH_COLUMN);

        if (empty($recipients)) {
            $this->sendJson(['error' => 'Ninguém inscrito na newsletter.'], 404);
        }

        // Envia
        try {
            $mailer = new EmailService();
            $result = $mailer->sendNewsletter($recipients, "🔥 Top Prompts da Semana", $html);
            $this->sendJson($result);
        } catch (Exception $e) {
            $this->sendJson(['error' => 'Erro no envio: ' . $e->getMessage()], 500);
        }
    }

}
?>