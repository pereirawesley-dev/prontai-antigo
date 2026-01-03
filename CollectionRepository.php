<?php
class CollectionRepository {
    private $conn;

    public function __construct(PDO $conn) {
        $this->conn = $conn;
    }

    // Cria uma nova coleção (pasta)
    public function createCollection($userId, $name) {
        try {
            // Limite de segurança: máx 20 coleções por usuário
            $count = $this->conn->prepare("SELECT COUNT(*) FROM collections WHERE user_id = ?");
            $count->execute([$userId]);
            if ($count->fetchColumn() >= 20) return ['error' => 'Limite de coleções atingido.'];

            $stmt = $this->conn->prepare("INSERT INTO collections (user_id, name) VALUES (?, ?)");
            $stmt->execute([$userId, trim($name)]);
            return ['success' => true, 'id' => $this->conn->lastInsertId(), 'name' => $name];
        } catch (PDOException $e) {
            return ['error' => 'Erro ao criar coleção. Verifique o banco de dados.'];
        }
    }

    // Busca todas as coleções do usuário com contagem de itens
    public function getUserCollections($userId) {
        try {
            $sql = "SELECT c.*, COUNT(ci.id) as item_count 
                    FROM collections c 
                    LEFT JOIN collection_items ci ON c.id = ci.collection_id 
                    WHERE c.user_id = ? 
                    GROUP BY c.id 
                    ORDER BY c.is_default DESC, c.created_at DESC";
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return [];
        }
    }

    // Salvar/Remover (Toggle) na coleção Padrão (Geral)
    public function toggleSaveDefault($userId, $promptId) {
        try {
            // 1. Acha a coleção default
            $stmt = $this->conn->prepare("SELECT id FROM collections WHERE user_id = ? AND is_default = 1 LIMIT 1");
            $stmt->execute([$userId]);
            $defaultCol = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$defaultCol) {
                $this->conn->prepare("INSERT INTO collections (user_id, name, is_default) VALUES (?, 'Geral', 1)")->execute([$userId]);
                $colId = $this->conn->lastInsertId();
            } else {
                $colId = $defaultCol['id'];
            }

            // 2. Verifica se já está salvo
            $check = $this->conn->prepare("SELECT id FROM collection_items WHERE collection_id = ? AND prompt_id = ?");
            $check->execute([$colId, $promptId]);
            
            if ($check->rowCount() > 0) {
                $this->conn->prepare("DELETE FROM collection_items WHERE collection_id = ? AND prompt_id = ?")->execute([$colId, $promptId]);
                // CORREÇÃO: Adicionado 'success' => true
                return ['success' => true, 'status' => 'removed'];
            } else {
                $this->conn->prepare("INSERT INTO collection_items (collection_id, prompt_id) VALUES (?, ?)")->execute([$colId, $promptId]);
                // CORREÇÃO: Adicionado 'success' => true
                return ['success' => true, 'status' => 'saved'];
            }
        } catch (PDOException $e) {
            return ['error' => 'Erro no banco de dados.'];
        }
    }

    // Pega os IDs de todos os prompts salvos pelo usuário (para pintar o ícone)
    public function getAllSavedPromptIds($userId) {
        try {
            $stmt = $this->conn->prepare("SELECT DISTINCT prompt_id FROM collection_items ci JOIN collections c ON ci.collection_id = c.id WHERE c.user_id = ?");
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_COLUMN);
        } catch (PDOException $e) {
            return [];
        }
    }

    // Pega os itens de uma coleção específica
    public function getCollectionItems($userId, $collectionId) {
        try {
            // Verifica se a coleção pertence ao usuário
            $verify = $this->conn->prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?");
            $verify->execute([$collectionId, $userId]);
            if (!$verify->fetch()) return [];

            $sql = "SELECT p.*, ci.created_at as saved_at 
                    FROM collection_items ci 
                    JOIN prompts p ON ci.prompt_id = p.id 
                    WHERE ci.collection_id = ? 
                    ORDER BY ci.created_at DESC";
            $stmt = $this->conn->prepare($sql);
            $stmt->execute([$collectionId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            return [];
        }
    }

    // --- GERENCIAMENTO (Agora dentro da classe!) ---

    public function renameCollection($userId, $colId, $newName) {
        try {
            $check = $this->conn->prepare("SELECT is_default FROM collections WHERE id = ? AND user_id = ?");
            $check->execute([$colId, $userId]);
            $col = $check->fetch(PDO::FETCH_ASSOC);

            if (!$col) return ['error' => 'Coleção não encontrada.'];
            
            $stmt = $this->conn->prepare("UPDATE collections SET name = ? WHERE id = ?");
            $stmt->execute([trim($newName), $colId]);
            return ['success' => true];
        } catch (PDOException $e) { return ['error' => 'Erro ao renomear.']; }
    }

    public function deleteCollection($userId, $colId) {
        try {
            $check = $this->conn->prepare("SELECT is_default FROM collections WHERE id = ? AND user_id = ?");
            $check->execute([$colId, $userId]);
            $col = $check->fetch(PDO::FETCH_ASSOC);

            if (!$col) return ['error' => 'Coleção não encontrada.'];
            if ($col['is_default'] == 1) return ['error' => 'A pasta Geral não pode ser excluída.'];

            $this->conn->prepare("DELETE FROM collection_items WHERE collection_id = ?")->execute([$colId]);
            $this->conn->prepare("DELETE FROM collections WHERE id = ?")->execute([$colId]);
            
            return ['success' => true];
        } catch (PDOException $e) { return ['error' => 'Erro ao excluir.']; }
    }

    // --- Alterar Visibilidade (Public/Private) ---
    public function updateVisibility($userId, $colId, $isPublic) {
        try {
            // Verifica dono
            $check = $this->conn->prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?");
            $check->execute([$colId, $userId]);
            if (!$check->fetch()) return ['error' => 'Coleção não encontrada.'];

            $val = $isPublic ? 1 : 0;
            $stmt = $this->conn->prepare("UPDATE collections SET is_public = ? WHERE id = ?");
            $stmt->execute([$val, $colId]);
            
            return ['success' => true, 'is_public' => $val];
        } catch (PDOException $e) { return ['error' => 'Erro ao atualizar.']; }
    }

    // --- Buscar Coleção Pública (Para Visitantes) ---
    public function getPublicCollection($colId) {
        try {
            // Busca coleção APENAS se is_public = 1
            $stmt = $this->conn->prepare("
                SELECT c.id, c.name, c.created_at, u.username as author 
                FROM collections c
                JOIN users u ON c.user_id = u.id
                WHERE c.id = ? AND c.is_public = 1
            ");
            $stmt->execute([$colId]);
            $collection = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$collection) return null;

            // Busca os itens da coleção
            $stmtItems = $this->conn->prepare("
                SELECT p.* FROM collection_items ci 
                JOIN prompts p ON ci.prompt_id = p.id 
                WHERE ci.collection_id = ? AND p.status = 'approved'
                ORDER BY ci.created_at DESC
            ");
            $stmtItems->execute([$colId]);
            $items = $stmtItems->fetchAll(PDO::FETCH_ASSOC);

            return ['collection' => $collection, 'items' => $items];
        } catch (PDOException $e) { return null; }
    }

    // Salva (ou remove) um item em uma coleção ESPECÍFICA
    public function toggleItemInCollection($userId, $collectionId, $promptId) {
        try {
            // 1. Verifica se a coleção pertence ao usuário
            $checkCol = $this->conn->prepare("SELECT id FROM collections WHERE id = ? AND user_id = ?");
            $checkCol->execute([$collectionId, $userId]);
            if (!$checkCol->fetch()) return ['error' => 'Coleção inválida.'];

            // 2. Verifica se já está salvo nela
            $checkItem = $this->conn->prepare("SELECT id FROM collection_items WHERE collection_id = ? AND prompt_id = ?");
            $checkItem->execute([$collectionId, $promptId]);

            if ($checkItem->rowCount() > 0) {
                // Se já existe, REMOVE (Toggle Off)
                $this->conn->prepare("DELETE FROM collection_items WHERE collection_id = ? AND prompt_id = ?")->execute([$collectionId, $promptId]);
                return ['success' => true, 'action' => 'removed'];
            } else {
                // Se não existe, ADICIONA (Toggle On)
                $this->conn->prepare("INSERT INTO collection_items (collection_id, prompt_id) VALUES (?, ?)")->execute([$collectionId, $promptId]);
                return ['success' => true, 'action' => 'saved'];
            }
        } catch (PDOException $e) {
            return ['error' => 'Erro ao salvar item.'];
        }
    }
}