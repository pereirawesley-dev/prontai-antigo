<?php
require_once __DIR__ . '/BaseController.php';

class NotificationController extends BaseController {

    public function handle($action) {
        if (!$this->isLoggedIn()) {
            // Se não estiver logado, retorna vazio mas sem erro (para não quebrar o frontend)
            $this->sendJson(['unread_count' => 0, 'notifications' => []]);
        }

        switch ($action) {
            case 'get_notifications':
                $this->getNotifications();
                break;
            case 'mark_read':
                $this->markAsRead();
                break;
            case 'mark_all_read':
                $this->markAllAsRead();
                break;
            case 'update_preferences':
                $this->updatePreferences();
                break;
            default:
                $this->sendJson(['error' => 'Ação inválida'], 400);
        }
    }

    // Busca as últimas notificações
    private function getNotifications() {
        $userId = $this->getUserId();
        
        // 1. Conta as não lidas
        $stmtCount = $this->conn->prepare("SELECT COUNT(*) FROM notifications WHERE user_id = ? AND is_read = 0");
        $stmtCount->execute([$userId]);
        $unreadCount = $stmtCount->fetchColumn();

        // 2. Pega as últimas 20 (lidas e não lidas misturadas, mas ordenadas por data)
        $stmt = $this->conn->prepare("SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 20");
        $stmt->execute([$userId]);
        $items = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $this->sendJson([
            'unread_count' => $unreadCount,
            'notifications' => $items
        ]);
    }

    // Marca uma específica como lida
    private function markAsRead() {
        $id = $this->input['id'] ?? 0;
        $userId = $this->getUserId();

        $stmt = $this->conn->prepare("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?");
        $stmt->execute([$id, $userId]);
        
        $this->sendJson(['success' => true]);
    }

    // "Limpar tudo" (Marca tudo como lido)
    private function markAllAsRead() {
        $userId = $this->getUserId();
        $stmt = $this->conn->prepare("UPDATE notifications SET is_read = 1 WHERE user_id = ?");
        $stmt->execute([$userId]);
        $this->sendJson(['success' => true]);
    }

    // Atualizar preferências (Meu Perfil)
    private function updatePreferences() {
        $userId = $this->getUserId();
        $notifyPrompts = isset($this->input['notify_prompts']) ? (int)$this->input['notify_prompts'] : 1;
        $notifyMarketing = isset($this->input['notify_marketing']) ? (int)$this->input['notify_marketing'] : 1;

        $stmt = $this->conn->prepare("UPDATE users SET notify_prompts = ?, notify_marketing = ? WHERE id = ?");
        $stmt->execute([$notifyPrompts, $notifyMarketing, $userId]);

        $this->sendJson(['success' => true]);
    }

    // --- FUNÇÃO INTERNA PARA CRIAR NOTIFICAÇÃO (Estática) ---
    // Pode ser chamada de outros Controllers assim: NotificationController::create(...)
    public static function create($conn, $userId, $title, $message, $type = 'info', $link = null) {
        try {
            // Verifica preferências antes de enviar (Opcional, dependendo da regra de negócio)
            // Para notificações transacionais (sistema), geralmente ignoramos a preferência.
            
            $stmt = $conn->prepare("INSERT INTO notifications (user_id, title, message, type, link, created_at) VALUES (?, ?, ?, ?, ?, NOW())");
            $stmt->execute([$userId, $title, $message, $type, $link]);
            return true;
        } catch (Exception $e) {
            return false; // Falha silenciosa para não quebrar o fluxo principal
        }
    }
}