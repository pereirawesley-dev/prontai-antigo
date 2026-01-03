<?php
require_once __DIR__ . '/BaseController.php';
require_once __DIR__ . '/../PromptRepository.php';

class PromptController extends BaseController {
    private $repo;

    public function __construct($conn) {
        parent::__construct($conn);
        $this->repo = new PromptRepository($conn);
    }

    public function handle($action) {
        switch ($action) {
            case 'prompts':         $this->listPrompts(); break;
            case 'get_prompt':      $this->getPrompt(); break;
            case 'save_prompt':     $this->savePrompt(); break;
            case 'delete_prompt':   $this->deletePrompt(); break;
            case 'prompt_status':   $this->updateStatus(); break;
            case 'tags':            
            case 'get_tags':        $this->getTags(); break;
            case 'increment_usage': $this->incrementUsage(); break;
            // IA
            case 'generate_ai_desc': $this->generateAiDesc(); break;
            case 'bulk_ai_stats':    $this->bulkAiStats(); break;
            case 'bulk_ai_process':  $this->bulkAiProcess(); break;
            // Comentários
            case 'get_comments':    $this->getComments(); break;
            case 'add_comment':     $this->addComment(); break;
        }
    }

    public function vote() {
        // 1. Verifica Login
        if (!isset($_SESSION['user_id'])) {
            $this->sendJson(['error' => 'Você precisa estar logado para votar.'], 401);
        }
        
        $userId = $_SESSION['user_id'];
        $promptId = filter_var($this->input['prompt_id'] ?? 0, FILTER_VALIDATE_INT);
        $val = filter_var($this->input['value'] ?? 0, FILTER_VALIDATE_INT); // 1 ou -1

        // Validação básica
        if (!$promptId || !in_array($val, [1, -1])) {
            $this->sendJson(['error' => 'Dados de votação inválidos.'], 400);
        }

        try {
            // 2. Verifica se já votou (Usando a coluna 'vote_type' da sua tabela)
            $stmt = $this->conn->prepare("SELECT id, vote_type FROM prompt_votes WHERE user_id = ? AND prompt_id = ?");
            $stmt->execute([$userId, $promptId]);
            $existing = $stmt->fetch(PDO::FETCH_ASSOC);

            $finalUserVote = 0; // 0 = neutro (sem voto)

            if ($existing) {
                // CENÁRIO A: Já existe um voto
                if ((int)$existing['vote_type'] === $val) {
                    // Clicou no mesmo (ex: Like no que já era Like) -> REMOVE (Toggle Off)
                    $this->conn->prepare("DELETE FROM prompt_votes WHERE id = ?")->execute([$existing['id']]);
                    $finalUserVote = 0;
                } else {
                    // Clicou no oposto (ex: Era Like, clicou Dislike) -> ATUALIZA
                    $this->conn->prepare("UPDATE prompt_votes SET vote_type = ? WHERE id = ?")->execute([$val, $existing['id']]);
                    $finalUserVote = $val;
                }
            } else {
                // CENÁRIO B: Novo voto -> INSERE
                $this->conn->prepare("INSERT INTO prompt_votes (user_id, prompt_id, vote_type) VALUES (?, ?, ?)")
                     ->execute([$userId, $promptId, $val]);
                $finalUserVote = $val;
            }

            // 3. Recalcula o Score Total do Prompt (Soma da coluna vote_type)
            $stmtSum = $this->conn->prepare("SELECT SUM(vote_type) as total_score FROM prompt_votes WHERE prompt_id = ?");
            $stmtSum->execute([$promptId]);
            $rowSum = $stmtSum->fetch(PDO::FETCH_ASSOC);
            $newScore = (int)($rowSum['total_score'] ?? 0);

            // 4. Retorna para o Frontend
            $this->sendJson([
                'success' => true,
                'new_score' => $newScore,
                'user_vote' => $finalUserVote
            ]);

        } catch (Exception $e) {
            error_log("Erro no Voto: " . $e->getMessage());
            $this->sendJson(['error' => 'Erro interno ao processar voto.'], 500);
        }
    }

    private function listPrompts() {
        $filters = [
            'limit' => $this->input['limit'] ?? 12, 
            'offset' => $this->input['offset'] ?? 0, 
            'search' => $this->input['search'] ?? '',
            'scope'  => $this->input['scope'] ?? '',
            'tag' => html_entity_decode($this->input['tag'] ?? ''),
            'model' => $this->input['model'] ?? '',
            'dashboard' => isset($this->input['dashboard']) && $this->input['dashboard'] === 'true', 
            'status' => $this->input['status'] ?? 'all', 
            'user_id' => $this->getUserId(), 
            'is_admin' => $this->isAdmin(),
            'seed' => isset($this->input['seed']) ? intval($this->input['seed']) : rand(1,10000),
            'sort' => $this->input['sort'] ?? 'newest'
        ];
        echo json_encode($this->repo->findPrompts($filters));
        exit;
    }

    private function getPrompt() {
        $id = $this->input['id'] ?? 0;
        
        try {
            // 1. Busca dados do prompt + criador + SCORE TOTAL (Adicionado: Subquery de SUM)
            $sql = "SELECT p.*, 
                    u.username as creator_name, 
                    u.avatar as creator_avatar,
                    (SELECT COALESCE(SUM(vote_type), 0) FROM prompt_votes WHERE prompt_id = p.id) as score
                    FROM prompts p 
                    LEFT JOIN users u ON p.creator_id = u.id 
                    WHERE p.id = ?";
            
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([$id]);
            $prompt = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($prompt) {
                // 2. Verifica Interação do Usuário (Se está logado)
                $interaction = ['is_saved' => false, 'user_vote' => 0];
                
                if ($this->isLoggedIn()) {
                    try {
                        $userId = $this->getUserId();
                        
                        // A. Verifica Salvo (Coleções) - Mantive sua lógica original
                        $chk = $this->conn->prepare("
                            SELECT 1 FROM collection_items ci 
                            JOIN collections c ON ci.collection_id = c.id 
                            WHERE c.user_id = ? AND ci.prompt_id = ? LIMIT 1
                        ");
                        $chk->execute([$userId, $id]);
                        $interaction['is_saved'] = (bool)$chk->fetchColumn();

                        // B. Verifica Voto (Adicionado: Tabela prompt_votes)
                        $chkVote = $this->conn->prepare("SELECT vote_type FROM prompt_votes WHERE prompt_id = ? AND user_id = ?");
                        $chkVote->execute([$id, $userId]);
                        $v = $chkVote->fetch(PDO::FETCH_ASSOC);
                        if ($v) {
                            $interaction['user_vote'] = (int)$v['vote_type'];
                        }

                    } catch (Exception $e) { /* Ignora erros não críticos */ }
                }
                
                $prompt['user_interaction'] = $interaction;

                // 3. Prompts Relacionados (Mesma Tag)
                $related = [];
                if (!empty($prompt['tag'])) {
                    $stmtRel = $this->conn->prepare("
                        SELECT id, title, usage_count, description 
                        FROM prompts 
                        WHERE tag = ? AND id != ? AND status = 'approved' 
                        ORDER BY usage_count DESC 
                        LIMIT 5
                    ");
                    $stmtRel->execute([$prompt['tag'], $id]);
                    $related = $stmtRel->fetchAll(PDO::FETCH_ASSOC);
                }
                $prompt['related_prompts'] = $related;

                // Envia a resposta final
                $this->sendJson($prompt);

            } else {
                $this->sendJson(['error' => 'Prompt não encontrado.'], 404);
            }
        } catch (Exception $e) {
            $this->sendJson(['error' => 'Erro fatal ao buscar prompt', 'debug' => $e->getMessage()], 500);
        }
    }

    private function savePrompt() {
        $this->checkRateLimit('save_prompt', 5, 60);
        if (!$this->isLoggedIn()) $this->sendJson(['error'=>'Login necessário'], 401);
        
        $data = $this->input;
        if (!$this->isAdmin()) $data['status'] = 'pending'; 
        
        try {
            $res = $this->repo->savePrompt($data, $this->getUserId(), $this->isAdmin());
            if (isset($res['code'])) http_response_code($res['code']);
            $this->sendJson($res);
        } catch (Exception $e) {
            $this->sendJson(['error' => 'Erro interno', 'debug' => $e->getMessage()], 500);
        }
    }

    private function deletePrompt() {
        if (!$this->isLoggedIn()) $this->sendJson(['error'=>'Login necessário'], 401);
        $ids = isset($this->input['ids']) ? $this->input['ids'] : [$this->input['id']];
        
        try {
            $res = $this->repo->deletePrompts($ids, $this->getUserId(), $this->isAdmin());
            if (isset($res['code'])) http_response_code($res['code']);
            $this->sendJson($res);
        } catch (Exception $e) {
            $this->sendJson(['error' => 'Erro interno'], 500);
        }
    }

    private function updateStatus() {
        if (!$this->isAdmin()) $this->sendJson(['error'=>'Acesso negado'], 403);
        
        $ids = is_array($this->input['ids']) ? $this->input['ids'] : [$this->input['id']];
        $newStatus = $this->input['status'];

        // --- GATILHO DE NOTIFICAÇÃO (INÍCIO) ---
        require_once __DIR__ . '/NotificationController.php';
        
        // Busca informações dos prompts para notificar os donos
        foreach ($ids as $pId) {
            $stmt = $this->conn->prepare("SELECT creator_id, title FROM prompts WHERE id = ?");
            $stmt->execute([$pId]);
            $prompt = $stmt->fetch(PDO::FETCH_ASSOC);

            if ($prompt && $prompt['creator_id']) {
                $title = ""; $msg = ""; $type = "info";

                if ($newStatus === 'approved') {
                    $title = "Prompt Aprovado! 🚀";
                    $msg = "Seu prompt '{$prompt['title']}' foi aprovado e já está visível para a comunidade.";
                    $type = "success";
                } elseif ($newStatus === 'rejected') {
                    $title = "Atenção sobre seu Prompt";
                    $msg = "O prompt '{$prompt['title']}' precisa de ajustes. Verifique as diretrizes.";
                    $type = "warning";
                }

                if ($title) {
                    NotificationController::create(
                        $this->conn, $prompt['creator_id'], $title, $msg, $type, "/prompt/$pId"
                    );
                }
            }
        }
        // --- GATILHO DE NOTIFICAÇÃO (FIM) ---

        $res = $this->repo->updateStatus($ids, $newStatus);
        $this->sendJson($res);
    }

    private function getTags() {
        $this->sendJson($this->repo->getTags());
    }

    private function incrementUsage() {
        $this->sendJson($this->repo->incrementUsage($this->input['id']));
    }

    // --- IA ---
    private function generateAiDesc() {
        if (!$this->isAdmin()) $this->sendJson(['success'=>false, 'sonnerMessage'=>'Apenas admins.'], 403);
        $res = $this->repo->generateAIAnalysis($this->input['content'] ?? '');
        ob_clean(); 
        $this->sendJson($res);
    }

    private function bulkAiStats() {
        if (!$this->isAdmin()) return;
        $this->sendJson(['remaining' => $this->repo->countPromptsNeedsAI()]);
    }

    private function bulkAiProcess() {
        if (!$this->isAdmin()) return;
        $prompts = $this->repo->getPromptsNeedsAI(5);
        $processed = 0;
        foreach ($prompts as $p) {
            $ai = $this->repo->generateAIAnalysis($p['content']);
            if ($ai['success']) {
                $this->repo->updateAiFields($p['id'], $ai['data']['description'], $ai['data']['example_output']);
                $processed++;
            }
        }
        $this->sendJson(['success'=>true, 'processed'=>$processed, 'remaining'=>$this->repo->countPromptsNeedsAI()]);
    }

    // --- Comentários ---
    private function getComments() {
        $promptId = $this->input['id'] ?? 0;
        $this->sendJson($this->repo->getComments($promptId));
    }

    private function addComment() {
        if (!$this->isLoggedIn()) $this->sendJson(['error' => 'Login necessário'], 401);
        
        $promptId = $this->input['prompt_id'] ?? 0;
        $content  = trim($this->input['content'] ?? '');
        $rating   = (int)($this->input['rating'] ?? 0);

        if (!$promptId || empty($content)) {
            $this->sendJson(['error' => 'Comentário vazio.'], 400);
            return;
        }

        $res = $this->repo->addComment($promptId, $this->getUserId(), $content, $rating);
        $this->sendJson($res);
    }
}