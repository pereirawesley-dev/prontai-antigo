<?php
// Define a raiz do site para evitar problemas com ../
$root = dirname(__DIR__); 

// Tenta carregar o BaseController (assume que está na mesma pasta deste arquivo)
if (file_exists(__DIR__ . '/BaseController.php')) {
    require_once __DIR__ . '/BaseController.php';
} else {
    die(json_encode(['error' => 'Erro Crítico: BaseController.php não encontrado em controllers/']));
}

// Tenta carregar o Repository (assume que está na RAÍZ do site)
if (file_exists($root . '/CollectionRepository.php')) {
    require_once $root . '/CollectionRepository.php';
} else {
    // Tenta procurar caso você tenha movido para dentro de controllers sem querer
    if (file_exists(__DIR__ . '/CollectionRepository.php')) {
        require_once __DIR__ . '/CollectionRepository.php';
    } else {
        die(json_encode(['error' => 'Erro Crítico: CollectionRepository.php não encontrado na raiz.']));
    }
}

class CollectionController extends BaseController {
    private $repo;

    public function __construct($conn) {
        parent::__construct($conn);
        $this->repo = new CollectionRepository($conn);
    }

    public function handle($action) {
        // 1. Segurança: Bloqueia acesso sem login, EXCETO para ver coleção pública
        if ($action !== 'get_public_collection' && !$this->isLoggedIn()) {
            $this->sendJson(['error' => 'Login necessário'], 401);
        }

        switch ($action) {
            case 'toggle_save':         $this->toggleSave(); break;
            case 'get_saved_ids':       $this->getSavedIds(); break;
            case 'my_collections':      $this->listCollections(); break;
            case 'collection_items':    $this->listItems(); break;
            case 'create_collection':   $this->create(); break;
            case 'rename_collection':   $this->rename(); break;
            case 'delete_collection':   $this->delete(); break;
            case 'set_visibility':      $this->setVisibility(); break;
            case 'get_public_collection': $this->getPublicCollection(); break;
            case 'toggle_collection_item': $this->toggleCollectionItem(); break;
        }
    }

    // --- Métodos Existentes ---

    private function toggleSave() {
        // Suporta tanto JSON body quanto $_POST normal se necessário, 
        // mas aqui focamos na entrada padrão do input
        $promptId = $this->input['prompt_id'] ?? null;
        if(!$promptId) return $this->sendJson(['error' => 'ID faltando'], 400);
        
        $res = $this->repo->toggleSaveDefault($this->getUserId(), $promptId);
        $this->sendJson($res);
    }

    private function getSavedIds() {
        $this->sendJson($this->repo->getAllSavedPromptIds($this->getUserId()));
    }

    private function listCollections() {
        $this->sendJson($this->repo->getUserCollections($this->getUserId()));
    }

    private function listItems() {
        $id = $this->input['id'] ?? null;
        if(!$id) return $this->sendJson(['data' => []]);
        
        $items = $this->repo->getCollectionItems($this->getUserId(), $id);
        $this->sendJson(['data' => $items]);
    }

    private function create() {
        $name = $this->input['name'] ?? '';
        if(empty($name)) return $this->sendJson(['error' => 'Nome vazio'], 400);
        
        $this->sendJson($this->repo->createCollection($this->getUserId(), $name));
    }

    private function rename() {
        $id = $this->input['id'] ?? null;
        $name = $this->input['name'] ?? '';
        
        if(!$id || empty($name)) return $this->sendJson(['error' => 'Dados inválidos'], 400);
        $this->sendJson($this->repo->renameCollection($this->getUserId(), $id, $name));
    }

    private function delete() {
        $id = $this->input['id'] ?? null;
        if(!$id) return $this->sendJson(['error' => 'ID inválido'], 400);
        
        $this->sendJson($this->repo->deleteCollection($this->getUserId(), $id));
    }

    private function setVisibility() {
        // Recebe JSON: { "id": 123, "is_public": 1 }
        $id = $this->input['id'] ?? null;
        // is_public pode vir como boolean ou int, forçamos int
        $isPublic = isset($this->input['is_public']) ? (int)$this->input['is_public'] : 0;

        if (!$id) return $this->sendJson(['error' => 'ID inválido'], 400);

        $res = $this->repo->updateVisibility($this->getUserId(), $id, $isPublic);
        $this->sendJson($res);
    }

    private function getPublicCollection() {
        // Esta ação é pública, pegamos o ID via GET geralmente
        $id = $_GET['id'] ?? 0;
        
        $data = $this->repo->getPublicCollection($id);
        
        if ($data) {
            $this->sendJson(['success' => true, 'data' => $data]);
        } else {
            // Retorna sucesso=false mas HTTP 200 para o front tratar a mensagem
            $this->sendJson(['success' => false, 'error' => 'Coleção privada ou inexistente.']);
        }
    }

    private function toggleCollectionItem() {
        $colId = $this->input['collection_id'] ?? null;
        $promptId = $this->input['prompt_id'] ?? null;

        if (!$colId || !$promptId) {
            $this->sendJson(['error' => 'IDs inválidos'], 400);
        }

        $res = $this->repo->toggleItemInCollection($this->getUserId(), $colId, $promptId);
        $this->sendJson($res);
    }
}