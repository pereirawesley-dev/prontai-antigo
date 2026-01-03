<?php
// PromptRepository.php (Com Debug Ativado)

class PromptRepository {
    private $conn;

    public function __construct(PDO $conn) {
        $this->conn = $conn;
    }

    public function findPrompts(array $filters) {
        $limit = isset($filters['limit']) ? (int)$filters['limit'] : 12;
        $offset = isset($filters['offset']) ? (int)$filters['offset'] : 0;
        $userId = $filters['user_id'] ?? 0;
        $isAdmin = $filters['is_admin'] ?? false;
        $seed = $filters['seed'] ?? rand();
        
        // Filtros de Texto
        $search = trim($filters['search'] ?? '');
        $tag = trim($filters['tag'] ?? '');
        $model = trim($filters['model'] ?? ''); 
        
        // --- NOVO: Captura ordenação ---
        $sort = $filters['sort'] ?? 'newest';

        $dashboard = $filters['dashboard'] ?? false;
        $statusFilter = $filters['status'] ?? 'all';

        $params = [];
        $where = " WHERE 1=1 ";
        
        // Lógica de Status/Dashboard
        $scope = $filters['scope'] ?? ''; // Pega o parametro

        if (!$dashboard) {
            // Visão Pública (Home)
            $where .= " AND p.status = 'approved' ";
        } else {
            // Visão Dashboard (Painel)
            
            // Se o usuário pedir 'meus prompts' (scope=me) OU se ele não for admin (usuário comum)
            // nós forçamos o filtro pelo ID dele.
            if ($scope === 'me' || !$isAdmin) {
                $where .= " AND p.creator_id = ? ";
                $params[] = $userId; // userId vem da Sessão, impossível burlar via URL
            } 
            // Se for Admin E não pediu 'scope=me', mostra a visão de moderação (tudo)
            else {
                if ($statusFilter !== 'all' && in_array($statusFilter, ['pending', 'approved', 'rejected'])) {
                    $where .= " AND p.status = ? ";
                    $params[] = $statusFilter;
                }
            }
        }

        // 1. Filtro de Modelo
        if (!empty($model)) {
            $where .= " AND JSON_CONTAINS(p.compatible_models, ?) ";
            $params[] = json_encode($model);
        }

        // 2. Busca Texto
        if (!empty($search)) {
            $where .= " AND (p.title LIKE ? OR p.content LIKE ?) ";
            $params[] = "%$search%";
            $params[] = "%$search%";
        }

        // 3. Filtro de Tag
        if (!empty($tag)) {
            $where .= " AND p.tag = ? ";
            $params[] = $tag;
        }

        // --- LÓGICA DE ORDENAÇÃO (ATUALIZADA) ---
        // Aqui usamos 'score' conforme sua tabela
        switch ($sort) {
            case 'popular':
                // Mais usados
                $order = " ORDER BY p.usage_count DESC, p.created_at DESC ";
                break;
            case 'top_rated': // Alterado para bater com 'score'
                // Melhores avaliados (Score)
                $order = " ORDER BY p.score DESC, p.created_at DESC ";
                break;
            case 'alpha':
                // Ordem Alfabética
                $order = " ORDER BY p.title ASC ";
                break;
            case 'newest':
            default:
                // Se não for dashboard e não tiver busca/tag/sort específico, mantemos o aleatório
                // Caso contrário, ordena por data.
                if (!$dashboard && empty($search) && empty($tag) && $sort === 'newest') {
                     // Se quiser manter o aleatório na home quando for 'newest':
                     // $order = " ORDER BY RAND($seed) ";
                     // Se preferir sempre data real:
                     $order = " ORDER BY p.created_at DESC ";
                } else {
                     $order = " ORDER BY p.created_at DESC ";
                }
                break;
        }
        
        try {
            $stmt = $this->conn->prepare("SELECT COUNT(p.id) FROM prompts p" . $where);
            $stmt->execute($params);
            $totalCount = $stmt->fetchColumn();
        } catch (Exception $e) { $totalCount = 0; }

        $sql = "SELECT p.*, u.username as creator_name, p.is_admin 
                FROM prompts p 
                LEFT JOIN users u ON p.creator_id = u.id " 
                . $where . $order . " LIMIT ? OFFSET ?";
        
        try {
            $stmt = $this->conn->prepare($sql);
            foreach ($params as $k => $v) {
                $type = is_int($v) ? PDO::PARAM_INT : PDO::PARAM_STR;
                $stmt->bindValue($k + 1, $v, $type);
            }
            $stmt->bindValue(count($params) + 1, $limit, PDO::PARAM_INT);
            $stmt->bindValue(count($params) + 2, $offset, PDO::PARAM_INT);
            $stmt->execute();
            $prompts = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            $prompts = [];
        }

        return ['data' => $prompts, 'count' => (int) $totalCount, 'limit' => $limit, 'offset' => $offset];
    }

    public function savePrompt(array $data, $userId, $isAdmin = false) {
        $st = $isAdmin ? 'approved' : 'pending';
        if ($isAdmin && !empty($data['status'])) {
            $st = $data['status'];
        }

        $auth = $data['author'] ?? 'Anônimo';
        $adm = $isAdmin ? 1 : 0;
        
        // Blindagem de dados
        $title = isset($data['title']) ? trim($data['title']) : '';
        $content = isset($data['content']) ? trim($data['content']) : '';
        $tag = isset($data['tag']) ? $data['tag'] : 'Geral';
        $desc = $data['description'] ?? '';
        $exOut = $data['example_output'] ?? '';

        if (empty($title) || empty($content)) {
            return ['error' => 'Dados incompletos: Título e Conteúdo são obrigatórios.', 'code' => 400];
        }
        
        try {
            if (!empty($data['id'])) {
                // --- UPDATE (Corrigido: Removido updated_at) ---
                $promptId = $data['id'];
                
                $stmt = $this->conn->prepare("SELECT creator_id FROM prompts WHERE id = ?");
                $stmt->execute([$promptId]);
                $creatorId = $stmt->fetchColumn();

                if (!$isAdmin && $creatorId != $userId) {
                    return ['error' => 'Sem permissão.', 'code' => 403];
                }

                // REMOVIDO: updated_at=NOW() para evitar erro 1054
                $sql = "UPDATE prompts SET title=?, tag=?, content=?, description=?, example_output=?, status=? WHERE id=?";
                $this->conn->prepare($sql)->execute([$title, $tag, $content, $desc, $exOut, $st, $promptId]);
                
                return ['success' => true, 'id' => $promptId];
            } else {
                // --- INSERT ---
                // Nota: Removida a tentativa de inserir created_at manual se o banco já tiver default CURRENT_TIMESTAMP, 
                // mas mantendo NOW() para created_at pois geralmente é seguro.
                $sql = "INSERT INTO prompts (title, tag, content, description, example_output, author, status, is_admin, created_at, usage_count, views_count, creator_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW(), 0, 0, ?)";
                $this->conn->prepare($sql)->execute([$title, $tag, $content, $desc, $exOut, $auth, $st, $adm, $userId]);
                
                return ['success' => true, 'id' => $this->conn->lastInsertId()];
            }
        } catch (Exception $e) {
            error_log("Repo Error Save: " . $e->getMessage());
            return ['error' => 'Erro DB Save: ' . $e->getMessage(), 'code' => 500];
        }
    }

    // --- DELETE PROMPT ---
    public function deletePrompts(array $ids, $userId, $isAdmin = false) {
        if (empty($ids)) return ['error' => 'IDs vazios.', 'code' => 400];
        
        // 1. Sanitização
        $ids = array_map('intval', $ids);
        
        try {
            // 2. Verifica permissão e filtra apenas IDs válidos
            // (Isso evita tentar apagar IDs que não existem ou não são seus)
            $inQuery = str_repeat('?,', count($ids) - 1) . '?';
            $paramsCheck = $ids;
            
            $sqlCheck = "SELECT id FROM prompts WHERE id IN ($inQuery)";
            
            if (!$isAdmin) {
                $sqlCheck .= " AND creator_id = ?";
                $paramsCheck[] = $userId;
            }
            
            $stmtCheck = $this->conn->prepare($sqlCheck);
            $stmtCheck->execute($paramsCheck);
            $validIds = $stmtCheck->fetchAll(PDO::FETCH_COLUMN);

            if (empty($validIds)) {
                return ['error' => 'Nenhum prompt encontrado ou sem permissão para exclusão.', 'code' => 403];
            }

            // 3. INICIA TRANSAÇÃO (Tudo ou Nada)
            $this->conn->beginTransaction();

            $inDelete = str_repeat('?,', count($validIds) - 1) . '?';

            // A. Remove Referências em Coleções (Essencial para evitar Constraint Error)
            $this->conn->prepare("DELETE FROM collection_items WHERE prompt_id IN ($inDelete)")->execute($validIds);

            // B. Remove Referências em Reviews/Votos (Se as tabelas existirem)
            // Usamos try-catch silencioso para não quebrar se a tabela ainda não existir
            try { 
                $this->conn->prepare("DELETE FROM prompt_reviews WHERE prompt_id IN ($inDelete)")->execute($validIds); 
            } catch(Exception $e){}
            
            try { 
                $this->conn->prepare("DELETE FROM prompt_votes WHERE prompt_id IN ($inDelete)")->execute($validIds); 
            } catch(Exception $e){}

            // C. Deleta o Prompt
            $stmtDelete = $this->conn->prepare("DELETE FROM prompts WHERE id IN ($inDelete)");
            $stmtDelete->execute($validIds);
            $count = $stmtDelete->rowCount();

            // 4. CONFIRMA TRANSAÇÃO
            $this->conn->commit();
            
            if ($count > 0) {
                return ['success' => true, 'msg' => 'Deletado com sucesso', 'count' => $count];
            } else {
                return ['error' => 'Erro ao deletar (SQL executou mas nada mudou).', 'code' => 500];
            }

        } catch (Exception $e) { 
            // Se algo der errado, desfaz tudo
            if ($this->conn->inTransaction()) {
                $this->conn->rollBack();
            }
            return ['error' => 'Erro DB Delete: ' . $e->getMessage(), 'code' => 500]; 
        }
    }

    public function updateStatus(array $ids, $newStatus) {
        if (empty($ids)) return ['error' => 'IDs vazios.', 'code' => 400];
        $in  = str_repeat('?,', count($ids) - 1) . '?';
        $params = array_merge([$newStatus], $ids);
        try {
            $this->conn->prepare("UPDATE prompts SET status=? WHERE id IN ($in)")->execute($params);
            return ['success' => true];
        } catch (Exception $e) { return ['error' => 'Erro Update: ' . $e->getMessage(), 'code' => 500]; }
    }

    // ... (As demais funções: incrementUsage, getTags, generateAIAnalysis, etc. mantêm-se iguais) ...
    // Inclua o restante das funções aqui se você as apagou, ou apenas substitua os métodos acima.
    
    public function incrementUsage($promptId) {
        try {
            $this->conn->prepare("UPDATE prompts SET usage_count = usage_count + 1 WHERE id = ?")->execute([$promptId]);
            return ['success' => true];
        } catch (Exception $e) { return ['success'=>false]; }
    }

    public function getTags() {
        try {
            $stmt = $this->conn->query("SELECT DISTINCT tag FROM prompts WHERE status='approved' AND tag IS NOT NULL AND tag != '' ORDER BY tag ASC");
            return $stmt->fetchAll(PDO::FETCH_COLUMN);
        } catch (Exception $e) { return []; }
    }

    // --- COMENTÁRIOS E REVIEWS ---

    public function getComments($promptId) {
        try {
            // Busca comentários e junta com dados do usuário (nome/avatar)
            $sql = "SELECT r.*, u.username, u.avatar, u.first_name 
                    FROM prompt_reviews r 
                    JOIN users u ON r.user_id = u.id 
                    WHERE r.prompt_id = ? 
                    ORDER BY r.created_at DESC";
            
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([$promptId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    public function addComment($promptId, $userId, $content, $rating) {
        try {
            // 1. Insere o review
            $sql = "INSERT INTO prompt_reviews (prompt_id, user_id, content, rating, created_at) 
                    VALUES (?, ?, ?, ?, NOW())";
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([$promptId, $userId, $content, $rating]);
            
            // 2. Opcional: Recalcular a média (Score) do prompt
            if ($rating > 0) {
                $this->updatePromptScore($promptId);
            }

            return ['success' => true];
        } catch (Exception $e) {
            return ['error' => 'Erro ao salvar comentário: ' . $e->getMessage()];
        }
    }

    private function updatePromptScore($promptId) {
        // Calcula média de estrelas e salva na coluna 'score' do prompt
        try {
            $sql = "UPDATE prompts p 
                    SET score = (SELECT COALESCE(AVG(rating), 0) FROM prompt_reviews WHERE prompt_id = p.id) 
                    WHERE id = ?";
            $this->conn->prepare($sql)->execute([$promptId]);
        } catch(Exception $e) {}
    }
    
    public function generateAIAnalysis($promptContent) {
        $apiKey = defined('GEMINI_API_KEY') ? GEMINI_API_KEY : null;
        if (empty($apiKey)) return ['success' => false, 'sonnerMessage' => 'API Key não configurada.'];

        $url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' . $apiKey;
        
        // NOVO SYSTEM PROMPT: Pede também os modelos compatíveis
        $sysPrompt = "Analise o prompt abaixo. Retorne APENAS um JSON válido (sem markdown) com esta estrutura:
        {
            'description': 'resumo curto e atrativo em pt-br (max 150 caracteres)', 
            'example_output': 'um exemplo curto do que a IA geraria',
            'compatible_models': ['Lista', 'De', 'Modelos']
        }
        
        Para 'compatible_models', escolha entre: ['GPT-4', 'Claude 3', 'Gemini Pro', 'Midjourney', 'DALL-E 3', 'Llama 3', 'Stable Diffusion', 'Copilot'].
        Se o prompt pedir imagem, priorize Midjourney/DALL-E. Se for código ou texto complexo, priorize GPT-4/Claude 3.";
        
        $payload = [
            'contents' => [['role' => 'user', 'parts' => [['text' => $sysPrompt . "\n\nPROMPT DO USUÁRIO:\n" . $promptContent]]]],
            'generationConfig' => ['temperature' => 0.4, 'responseMimeType' => 'application/json']
        ];

        $ch = curl_init($url);
        curl_setopt($ch, CURLOPT_CUSTOMREQUEST, "POST");
        curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($payload));
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_HTTPHEADER, ['Content-Type: application/json']);
        $response = curl_exec($ch);
        curl_close($ch);
        
        $data = json_decode($response, true);
        
        // Tratamento de erro robusto
        if (isset($data['candidates'][0]['content']['parts'][0]['text'])) {
            $rawText = $data['candidates'][0]['content']['parts'][0]['text'];
            // Remove marcadores de código se o Gemini teimar em enviar
            $cleanJson = str_replace(['```json', '```'], '', $rawText);
            
            $json = json_decode($cleanJson, true);
            if ($json) return ['success' => true, 'data' => $json, 'sonnerMessage' => 'Análise concluída com sucesso!'];
        }
        
        return ['success' => false, 'sonnerMessage' => 'Falha na interpretação da IA.'];
    }
    
    public function countPromptsNeedsAI() {
        try { return $this->conn->query("SELECT COUNT(*) FROM prompts WHERE (description IS NULL OR description = '')")->fetchColumn(); } catch(E $e) { return 0; }
    }
    
    public function getPromptsNeedsAI($limit) {
        try {
            $stmt = $this->conn->prepare("SELECT id, content FROM prompts WHERE (description IS NULL OR description = '') LIMIT ?");
            $stmt->bindValue(1, (int)$limit, PDO::PARAM_INT);
            $stmt->execute();
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch(E $e) { return []; }
    }
    
    public function updateAiFields($id, $d, $e) {
        $this->conn->prepare("UPDATE prompts SET description=?, example_output=? WHERE id=?")->execute([$d, $e, $id]);
    }
}