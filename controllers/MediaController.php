<?php
require_once __DIR__ . '/BaseController.php';

class MediaController extends BaseController {

    public function handle($action) {
        if (!$this->isLoggedIn()) $this->sendJson(['error' => 'Acesso negado'], 401);

        switch ($action) {
            case 'get_media':           $this->listMedia(); break;
            case 'upload_media':        $this->uploadMedia(); break;
            case 'update_media_meta':   $this->updateMeta(); break;
            case 'delete_media':        $this->deleteMedia(); break;
        }
    }

    private function listMedia() {
        $limit = isset($this->input['limit']) ? (int)$this->input['limit'] : 50;
        $offset = isset($this->input['offset']) ? (int)$this->input['offset'] : 0;
        $userId = $this->getUserId();
        
        $sql = $this->isAdmin() 
            ? "SELECT * FROM uploads ORDER BY created_at DESC LIMIT ? OFFSET ?" 
            : "SELECT * FROM uploads WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?";
            
        $stmt = $this->conn->prepare($sql);
        
        if ($this->isAdmin()) {
            $stmt->bindValue(1, $limit, PDO::PARAM_INT);
            $stmt->bindValue(2, $offset, PDO::PARAM_INT);
        } else {
            $stmt->bindValue(1, $userId, PDO::PARAM_INT);
            $stmt->bindValue(2, $limit, PDO::PARAM_INT);
            $stmt->bindValue(3, $offset, PDO::PARAM_INT);
        }
        
        $stmt->execute();
        $this->sendJson(['data' => $stmt->fetchAll(PDO::FETCH_ASSOC)]);
    }

    private function uploadMedia() {
        if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
            $this->sendJson(['error' => 'Erro no arquivo'], 400);
        }

        $file = $_FILES['file'];
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'])) {
            $this->sendJson(['error' => 'Formato não permitido'], 400);
        }

        $context = preg_replace('/[^a-zA-Z0-9_-]/', '', $_POST['context'] ?? 'geral');
        $subFolder = $context . '/';
        $targetDir = __DIR__ . '/../uploads/' . $subFolder;
        
        if (!is_dir($targetDir)) mkdir($targetDir, 0755, true);

        $newFileName = uniqid('upl_') . '.' . $ext;
        $targetPath = $targetDir . $newFileName;
        $publicUrl = BASE_URL . 'uploads/' . $subFolder . $newFileName;

        if (move_uploaded_file($file['tmp_name'], $targetPath)) {
            $thumbUrl = $publicUrl;
            
            // Geração de Thumbnail
            if (in_array($ext, ['jpg', 'jpeg', 'png', 'webp']) && extension_loaded('gd')) {
                $thumbName = 'thumb_' . $newFileName;
                $this->generateThumbnail($targetPath, $targetDir . $thumbName, 300);
                $thumbUrl = BASE_URL . 'uploads/' . $subFolder . $thumbName;
            }
            
            try {
                $stmt = $this->conn->prepare("INSERT INTO uploads (user_id, file_name, file_path, file_type, file_size, thumbnail_url, context, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())");

                $stmt->execute([
                    $this->getUserId(), 
                    $newFileName, 
                    $publicUrl, 
                    $file['type'], 
                    $file['size'], 
                    $thumbUrl,
                    $_POST['context'] ?? 'geral'
                ]);
                $this->sendJson(['success' => true, 'url' => $publicUrl, 'thumbnail' => $thumbUrl]);
            } catch (PDOException $e) {
                @unlink($targetPath);
                $this->sendJson(['error' => 'Erro Banco: ' . $e->getMessage()], 500);
            }
        } else {
            $this->sendJson(['error' => 'Falha ao mover arquivo'], 500);
        }
    }

    private function updateMeta() {
        $id = $this->input['id'] ?? 0;
        $checkSql = $this->isAdmin() ? "SELECT id FROM uploads WHERE id = ?" : "SELECT id FROM uploads WHERE id = ? AND user_id = ?";
        $stmt = $this->conn->prepare($checkSql);
        $this->isAdmin() ? $stmt->execute([$id]) : $stmt->execute([$id, $this->getUserId()]);
        
        if (!$stmt->fetch()) $this->sendJson(['error' => 'Não encontrado'], 403);

        $this->conn->prepare("UPDATE uploads SET alt_text = ?, caption = ? WHERE id = ?")
             ->execute([$this->input['alt_text'], $this->input['caption'], $id]);
        $this->sendJson(['success' => true]);
    }

    private function deleteMedia() {
        $id = $this->input['id'] ?? 0;
        $sql = $this->isAdmin() ? "SELECT file_path FROM uploads WHERE id = ?" : "SELECT file_path FROM uploads WHERE id = ? AND user_id = ?";
        $stmt = $this->conn->prepare($sql);
        $this->isAdmin() ? $stmt->execute([$id]) : $stmt->execute([$id, $this->getUserId()]);
        $file = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($file) {
            $path = str_replace(BASE_URL, '', $file['file_path']);
            $fullPath = __DIR__ . '/../' . ltrim($path, '/');
            if (file_exists($fullPath)) unlink($fullPath);
            
            // Tenta deletar thumbnail também se possível (lógica simplificada aqui)
            
            $this->conn->prepare("DELETE FROM uploads WHERE id = ?")->execute([$id]);
            $this->sendJson(['success' => true]);
        }
        $this->sendJson(['error' => 'Erro ao excluir'], 400);
    }

    private function generateThumbnail($src, $dest, $width) {
        $info = getimagesize($src);
        $mime = $info['mime'];
        switch ($mime) {
            case 'image/jpeg': $img = imagecreatefromjpeg($src); break;
            case 'image/png':  $img = imagecreatefrompng($src); break;
            case 'image/webp': $img = imagecreatefromwebp($src); break;
            default: return;
        }
        $w = imagesx($img); $h = imagesy($img);
        $newH = floor($h * ($width / $w));
        $thumb = imagecreatetruecolor($width, $newH);
        
        if ($mime == 'image/png' || $mime == 'image/webp') {
            imagealphablending($thumb, false);
            imagesavealpha($thumb, true);
        }
        imagecopyresampled($thumb, $img, 0, 0, 0, 0, $width, $newH, $w, $h);
        imagewebp($thumb, $dest, 80);
        imagedestroy($img); imagedestroy($thumb);
    }
}