<?php
require_once __DIR__ . '/BaseController.php';

class BlogController extends BaseController {

    public function handle($action) {
        switch ($action) {
            case 'posts':               $this->listPosts(); break;
            case 'save_post':           $this->savePost(); break;
            case 'delete_post':         $this->deletePost(); break;
            case 'get_post_comments':   $this->getComments(); break;
            case 'add_post_comment':    $this->addComment(); break;
        }
    }

    private function listPosts() {
        $search = $this->input['search'] ?? ''; 
        $dashboard = isset($this->input['dashboard']) && $this->input['dashboard'] === 'true'; 
        $status = $this->input['status'] ?? 'all';
        
        $where = " WHERE 1=1 "; 
        $params = [];
        
        if (!$dashboard) { 
            $where .= " AND status = 'published' "; 
        } else { 
            if ($status !== 'all' && $this->isAdmin()) { 
                $where .= " AND status = ? "; 
                $params[] = $status; 
            } elseif (!$this->isAdmin()) { 
                $where .= " AND status = 'published' "; 
            }
        }
        
        if (!empty($search)) { 
            $where .= " AND title LIKE ? "; 
            $params[] = "%$search%"; 
        }

        $sql = "SELECT p.*, u.first_name, u.last_name, u.username, u.avatar, u.bio, u.social_links as author_socials 
                FROM posts p LEFT JOIN users u ON p.author_id = u.id $where ORDER BY p.created_at DESC";

        $stmt = $this->conn->prepare($sql);
        $stmt->execute($params);
        $this->sendJson($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    private function savePost() {
        if (!$this->isAdmin()) $this->sendJson(['error'=>'Acesso negado'], 403);
        
        $data = $this->input;
        $slug = strtolower(trim(preg_replace('/[^A-Za-z0-9-]+/', '-', $data['title'])));
        $cover = !empty($data['cover_image']) ? $data['cover_image'] : null;

        if (!empty($data['id'])) {
            $stmt = $this->conn->prepare("UPDATE posts SET title=?, subtitle=?, category=?, content=?, status=?, slug=?, scheduled_at=?, cover_image=?, updated_at=NOW() WHERE id=?");
            $stmt->execute([$data['title'], $data['subtitle'], $data['category'], $data['content'], $data['status'], $slug, $data['scheduled_at'] ?: null, $cover, $data['id']]);
        } else {
            $stmt = $this->conn->prepare("INSERT INTO posts (title, subtitle, category, content, author, status, slug, created_at, scheduled_at, cover_image, author_id) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, ?)");
            $stmt->execute([$data['title'], $data['subtitle'], $data['category'], $data['content'], 'Admin', $data['status'], $slug, $data['scheduled_at'] ?: null, $cover, $this->getUserId()]);
        }
        $this->sendJson(['success'=>true]);
    }

    private function deletePost() {
        if (!$this->isAdmin()) $this->sendJson(['error'=>'Acesso negado'], 403);
        $this->conn->prepare("DELETE FROM posts WHERE id = ?")->execute([$this->input['id']]);
        $this->sendJson(['success'=>true]);
    }

    private function getComments() {
        $postId = intval($this->input['post_id'] ?? 0);
        $sql = "SELECT c.id, c.content, c.created_at, u.username, u.first_name, u.avatar FROM post_comments c JOIN users u ON c.user_id = u.id WHERE c.post_id = ? ORDER BY c.created_at DESC";
        $stmt = $this->conn->prepare($sql);
        $stmt->execute([$postId]);
        $this->sendJson($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    private function addComment() {
        $this->checkRateLimit('comment', 3, 60);
        if (!$this->isLoggedIn()) $this->sendJson(['error'=>'Login necessário'], 401);
        
        $content = strip_tags($this->input['content'] ?? '');
        $postId = intval($this->input['post_id']);
        
        if (!$postId || empty($content)) $this->sendJson(['error' => 'Comentário vazio']);

        $this->conn->prepare("INSERT INTO post_comments (post_id, user_id, content) VALUES (?, ?, ?)")
             ->execute([$postId, $this->getUserId(), $content]);
        
        // --- GATILHO DE NOTIFICAÇÃO (ADICIONAR AQUI) ---
        require_once __DIR__ . '/NotificationController.php';
        
        // 1. Busca quem é o dono do post
        $stmtPost = $this->conn->prepare("SELECT author_id, title, slug FROM posts WHERE id = ?");
        $stmtPost->execute([$postId]);
        $post = $stmtPost->fetch(PDO::FETCH_ASSOC);

        // 2. Só notifica se quem comentou NÃO FOR o próprio autor
        if ($post && $post['author_id'] != $this->getUserId()) {
            NotificationController::create(
                $this->conn,
                $post['author_id'],
                "Novo comentário no Blog 💬",
                "Alguém comentou no seu artigo: '{$post['title']}'",
                "info",
                "/blog/artigo/" . $post['slug']
            );
        }
        // ------------------------------------------------

        $this->sendJson(['success' => true]);
    }
}